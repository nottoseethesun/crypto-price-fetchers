/**
 * Preload that lets a test run the Summ price filler's real command line,
 * `bin/end-user/summ-price-filler.js`, in a child process without asking
 * any service.
 * @module tests/helpers/summ-stand-in-web-preload
 *
 * A test starts `node --import <this file> bin/end-user/summ-price-filler.js ...`
 * with `STAND_IN_PRICES` in the child's environment: a JSON object of
 * each token's price, by its contract in lower case: one number for the
 * candle's open, high, low and close, or an object of its `high`, `low`
 * and `close`; or, for a token whose pool traded only at some minutes, an
 * object of its `minutes`: the opening time, in unix seconds, and the
 * close of each of its minute candles, oldest first. The global fetch is
 * replaced by a stand-in web:
 *
 * - GeckoTerminal, at either api, lists one pool for a token, whose
 *   address is the token's contract, with the token on its base side, and
 *   answers a request for that pool's candles with the candle of the
 *   period that holds the request's before-time, closing at the token's
 *   price, or with no candle for a token the table does not price. A
 *   token given by its `minutes` has those candles and no other, of any
 *   timeframe, paged as GeckoTerminal pages them: the newest `limit` that
 *   opened before the before-time, newest first.
 * - MEXC lists no pair, and every other service, CoinGecko's and
 *   CoinPaprika's among them, answers 404.
 *
 * Each url asked is recorded, and appended as a line of JSON, when the
 * thread exits, to the file named by `STAND_IN_ASKED`: the any-time
 * script's sources run in a worker thread, which loads this file too.
 */

import fs from "fs";

/** The urls this thread asked. */
const asked = [];

/** Each token's price, by its contract in lower case. */
const prices = JSON.parse(process.env.STAND_IN_PRICES ?? "{}");

/** The length of each timeframe's candle, in seconds, by its name. */
const STEP = Object.freeze({ minute: 60, hour: 3600, day: 86400 });

/**
 * A response as Node's fetch gives it.
 *
 * @param {number} status - The status
 * @param {*} body - The json body
 * @returns {Response} The response
 */
function respond(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * GeckoTerminal's list of a token's pools: one, the token's own.
 *
 * @param {string} network - The network's id
 * @param {string} contract - The token's contract
 * @returns {Object} The body
 */
function poolsOf(network, contract) {
  const token = { data: { id: `${network}_${contract}` } };
  const other = { data: { id: `${network}_otherside` } };
  return {
    data: [
      {
        attributes: {
          address: contract,
          name: "TOKEN / OTHER",
          reserve_in_usd: "1000000",
          volume_usd: { h24: "5000" },
        },
        relationships: { base_token: token, quote_token: other },
      },
    ],
  };
}

/**
 * GeckoTerminal's candles of a pool: the candle of the period that holds
 * the before-time, closing at the pool's token's price, or none.
 *
 * @param {URL} url - The request's url
 * @param {string} pool - The pool's address, the token's contract
 * @param {string} timeframe - 'minute', 'hour' or 'day'
 * @returns {Object} The body
 */
function candlesOf(url, pool, timeframe) {
  const price = prices[pool.toLowerCase()];
  const before = Number(url.searchParams.get("before_timestamp"));
  if (price?.minutes !== undefined) {
    const limit = Number(url.searchParams.get("limit"));
    const list =
      timeframe !== "minute"
        ? []
        : price.minutes
            .filter(([open]) => open < before)
            .slice(-limit)
            .reverse()
            .map(([open, close]) => [open, close, close, close, close, 10]);
    return {
      data: { attributes: { ohlcv_list: list } },
      meta: { base: { address: pool }, quote: { address: "otherside" } },
    };
  }
  const step = STEP[timeframe];
  const open = before - (before % step);
  const { high, low, close } =
    typeof price === "number"
      ? { high: price, low: price, close: price }
      : (price ?? {});
  const list = price === undefined ? [] : [[open, close, high, low, close, 10]];
  return {
    data: { attributes: { ohlcv_list: list } },
    meta: { base: { address: pool }, quote: { address: "otherside" } },
  };
}

/*-
 *  TEST-ONLY global swap: the command line and the sources it loads reach
 *  the network only through the global fetch, and offer no seam for it.
 *  This file runs only in a child process a test starts for one run of
 *  the command line, and in its worker thread, so the swap is never seen
 *  outside that process, and it ends with the process.
 */
globalThis.fetch = async (input) => {
  const href = String(input);
  asked.push(href);
  const url = new URL(href);
  const pools = url.pathname.match(
    /\/networks\/([^/]+)\/tokens\/([^/]+)\/pools$/,
  );
  if (pools !== null) return respond(200, poolsOf(pools[1], pools[2]));
  const candles = url.pathname.match(
    /\/networks\/[^/]+\/pools\/([^/]+)\/ohlcv\/([a-z]+)$/,
  );
  if (candles !== null)
    return respond(200, candlesOf(url, candles[1], candles[2]));
  if (href.includes("/exchangeInfo")) return respond(200, { symbols: [] });
  return respond(404, {});
};

process.on("exit", () => {
  const askedPath = process.env.STAND_IN_ASKED;
  if (askedPath !== undefined && askedPath !== "")
    fs.appendFileSync(askedPath, `${JSON.stringify(asked)}\n`);
});
