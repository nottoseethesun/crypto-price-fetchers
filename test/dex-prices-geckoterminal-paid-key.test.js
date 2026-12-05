/**
 * Tests for `dex-prices/geckoterminal.js` given a key of one of
 * CoinGecko's paid plans: its requests go to CoinGecko's Pro api, with the
 * key in a header, under a budget of their own, with no 180-day edge.
 * `dex-prices-geckoterminal.test.js` and
 * `dex-prices-geckoterminal-candles.test.js` cover the client without a
 * key, as GeckoTerminal's own api is asked.
 * @module test/dex-prices-geckoterminal-paid-key.test
 *
 * Every request goes to a stand-in fetch (`helpers/stand-in-web.js`), with
 * a made-up key that no service takes; nothing outside the computer is
 * asked.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COINGECKO_ONCHAIN_API_URL,
  COINGECKO_PRO_API_URL,
  COINGECKO_PRO_KEY_HEADER,
  GECKO_TERMINAL_API_URL,
  PUBLIC_HISTORY_SECONDS,
  TIMEFRAME_SECONDS,
  candlePage,
  fetchCandles,
  geckoTerminalSettings,
  tokenInfo,
  tokenPools,
} from "../dex-prices/geckoterminal.js";
import { COINGECKO_KEY_TYPES } from "../api-key-store/services.js";
import { paramsOf } from "./helpers/gecko-terminal-stand-in.js";
import { standInFetch } from "./helpers/stand-in-web.js";

/** A made-up key, which no service takes. */
const MADE_UP_KEY = "made-up-paid-key-for-a-test";

/** A day, in seconds. */
const DAY = TIMEFRAME_SECONDS.day;

/** A pool's address: made up. */
const POOL = "0x2222222222222222222222222222222222222222";

/** HEX's contract on PulseChain. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/**
 * Settings with the made-up paid key, a stand-in fetch that answers as
 * the test says, a budget record of their own and waits recorded.
 *
 * @param {function(Object): *} answer - The stand-in's answer to a request
 * @param {Object} [more] - Settings more, such as a clock
 * @returns {{settings: Object, fetch: Function, waits: number[]}} The settings, the fetch, and the waits
 */
function paidStandIn(answer, more = {}) {
  const fetch = standInFetch(answer);
  const waits = [];
  const settings = geckoTerminalSettings({
    paidKey: MADE_UP_KEY,
    fetch,
    requestLog: [],
    sleep: async (ms) => {
      waits.push(ms);
    },
    ...more,
  });
  return { settings, fetch, waits };
}

/**
 * A stand-in's answer to every request: a token, its pools or candles.
 *
 * @param {Object} request - The request
 * @returns {*} The answer
 */
function answerAll(request) {
  if (request.url.includes("/ohlcv/"))
    return {
      data: { attributes: { ohlcv_list: [[60, 1, 2, 0.5, 1.5, 9]] } },
      meta: { base: { address: HEX }, quote: { address: POOL } },
    };
  if (request.url.endsWith("/pools?page=1")) return { data: [] };
  return { data: { attributes: { name: "HEX", symbol: "HEX" } } };
}

describe("geckoTerminalSettings with a paid plan's key", () => {
  it("asks CoinGecko's Pro api at GeckoTerminal's paths, with the key in its header and never in a url", async () => {
    const { settings, fetch } = paidStandIn(answerAll);

    await tokenInfo({ network: "pulsechain", token: HEX }, settings);
    await tokenPools({ network: "pulsechain", token: HEX }, settings);
    await candlePage(
      { network: "pulsechain", pool: POOL, timeframe: "minute", limit: 1 },
      settings,
    );

    assert.deepEqual(
      fetch.requests.map((request) => new URL(request.url).pathname),
      [
        `/api/v3/onchain/networks/pulsechain/tokens/${HEX.toLowerCase()}`,
        `/api/v3/onchain/networks/pulsechain/tokens/${HEX.toLowerCase()}/pools`,
        `/api/v3/onchain/networks/pulsechain/pools/${POOL}/ohlcv/minute`,
      ],
    );
    for (const request of fetch.requests) {
      assert.ok(request.url.startsWith(`${COINGECKO_ONCHAIN_API_URL}/`));
      assert.equal(request.headers[COINGECKO_PRO_KEY_HEADER], MADE_UP_KEY);
      assert.equal(request.url.includes(MADE_UP_KEY), false);
    }
  });

  it("asks GeckoTerminal's own api without a key header when given none, or null", async () => {
    for (const given of [{}, { paidKey: null }]) {
      const fetch = standInFetch(answerAll);
      const settings = geckoTerminalSettings({
        ...given,
        fetch,
        requestLog: [],
      });

      await tokenInfo({ network: "pulsechain", token: HEX }, settings);

      assert.ok(fetch.requests[0].url.startsWith(`${GECKO_TERMINAL_API_URL}/`));
      assert.equal(
        fetch.requests[0].headers[COINGECKO_PRO_KEY_HEADER],
        undefined,
      );
    }
  });

  it("refuses a key that is not text, or is empty", () => {
    for (const paidKey of ["", 42, {}])
      assert.throws(() => geckoTerminalSettings({ paidKey }), {
        name: "TypeError",
        message:
          /A paid plan's key is text that is not empty, or null for none/,
      });
  });

  it("keeps the key out of the settings' JSON, and out of the error of an answer it refuses", async () => {
    const { settings } = paidStandIn(() => ({ status: 500, text: "{}" }));

    assert.equal(JSON.stringify(settings).includes(MADE_UP_KEY), false);
    await assert.rejects(
      tokenInfo({ network: "pulsechain", token: HEX }, settings),
      (error) =>
        /^CoinGecko's Pro api answered 500 for /.test(error.message) &&
        !error.message.includes(MADE_UP_KEY),
    );
  });

  it("reads a 401 for candles as a page out of reach, as for GeckoTerminal's own api", async () => {
    const { settings } = paidStandIn(() => ({ status: 401, text: "{}" }));
    const page = await candlePage(
      { network: "pulsechain", pool: POOL, timeframe: "hour" },
      settings,
    );

    assert.equal(page.outOfReach, true);
    assert.deepEqual(page.candles, []);
  });

  it("counts its requests in a budget of their own, of 250 in any minute", async () => {
    let clock = 1_000_000;
    const waits = [];
    const { settings } = paidStandIn(answerAll, {
      now: () => clock,
      sleep: async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    });

    assert.notEqual(
      geckoTerminalSettings({ paidKey: MADE_UP_KEY }).requestLog,
      geckoTerminalSettings().requestLog,
    );
    for (let sent = 0; sent < 250; sent += 1) {
      await tokenInfo({ network: "pulsechain", token: HEX }, settings);
      clock += 10;
    }
    assert.deepEqual(waits, []);
    const before = clock;
    await tokenInfo({ network: "pulsechain", token: HEX }, settings);
    assert.deepEqual(waits, [1_000_000 + 60_000 - before]);
  });

  it("is the api the key store checks a paid plan's key at, in the same header", () => {
    assert.equal(COINGECKO_KEY_TYPES.paid.base, COINGECKO_PRO_API_URL);
    assert.equal(COINGECKO_KEY_TYPES.paid.header, COINGECKO_PRO_KEY_HEADER);
    assert.equal(COINGECKO_ONCHAIN_API_URL, `${COINGECKO_PRO_API_URL}/onchain`);
  });
});

describe("fetchCandles with settings that name no history", () => {
  it("keeps GeckoTerminal's 180 days, as a caller's own settings may leave the field out", async () => {
    const now = Math.floor(Date.now() / 1000);
    const fetch = standInFetch(() => ({
      data: { attributes: { ohlcv_list: [] } },
      meta: {},
    }));
    const { historySeconds, ...handMade } = geckoTerminalSettings({
      fetch,
      requestLog: [],
    });

    assert.equal(historySeconds, PUBLIC_HISTORY_SECONDS);
    await fetchCandles(
      { network: "pulsechain", pool: POOL, timeframe: "hour" },
      now - 400 * DAY,
      now - 300 * DAY,
      handMade,
    );
    const before = Number(paramsOf(fetch.requests[0]).get("before_timestamp"));
    assert.ok(before >= now - PUBLIC_HISTORY_SECONDS);
  });
});

describe("fetchCandles with a paid plan's key", () => {
  it("pages on past a short page and past 180 days with no candle, down to the earliest time asked", async () => {
    const now = Math.floor(Date.now() / 1000);
    const latest = now - (now % DAY) - DAY;
    const earliest = latest - 600 * DAY;
    const opens = [earliest, earliest + 10 * DAY, latest - 5 * DAY];
    const { settings, fetch } = paidStandIn((request) => {
      const params = paramsOf(request);
      const before = Number(params.get("before_timestamp"));
      const limit = Number(params.get("limit"));
      const page = opens
        .filter((open) => open < before && open >= before - 180 * DAY)
        .slice(-limit)
        .reverse()
        .map((open) => [open, 1, 2, 0.5, 1.5, 9]);
      return { data: { attributes: { ohlcv_list: page } }, meta: {} };
    });

    const { candles } = await fetchCandles(
      { network: "pulsechain", pool: POOL, timeframe: "day" },
      earliest,
      latest,
      settings,
    );

    assert.deepEqual(
      candles.map(([open]) => open),
      opens,
    );
    assert.ok(fetch.requests.length < 10);
  });

  it("pages back past 180 days to the earliest time asked, a page of day candles asking for 180 of them", async () => {
    const now = Math.floor(Date.now() / 1000);
    const latest = now - (now % DAY) - DAY;
    const earliest = latest - 400 * DAY;
    const candles = Array.from({ length: 401 }, (_, at) => {
      const open = earliest + at * DAY;
      return [open, 1, 2, 0.5, 1.5, 9];
    });
    const { settings, fetch } = paidStandIn((request) => {
      const params = paramsOf(request);
      const before = Number(params.get("before_timestamp"));
      const limit = Number(params.get("limit"));
      const page = candles
        .filter(([open]) => open < before)
        .slice(-limit)
        .reverse();
      return { data: { attributes: { ohlcv_list: page } }, meta: {} };
    });

    const { candles: got } = await fetchCandles(
      { network: "pulsechain", pool: POOL, timeframe: "day" },
      earliest,
      latest,
      settings,
    );

    assert.equal(got.length, 401);
    const limits = fetch.requests.map((request) =>
      Number(paramsOf(request).get("limit")),
    );
    assert.ok(limits.every((limit) => limit === 180));
    const oldestBefore = Math.min(
      ...fetch.requests.map((request) =>
        Number(paramsOf(request).get("before_timestamp")),
      ),
    );
    assert.ok(oldestBefore < now - PUBLIC_HISTORY_SECONDS);
  });
});
