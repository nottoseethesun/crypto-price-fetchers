/**
 * GeckoTerminal as a price source of crypto-price-filler: a token that
 * trades in pools, priced from the candle that holds a row's time.
 * @module geckoterminal
 *
 * What: `getPriceFromGeckoTerminal` gives the high, low or close, in USD,
 * of the candle that holds the row's time: the minute's candle, or the
 * hour's when nothing traded in that minute. By the clock of the client's
 * settings, it gives null while the minute is not over, and asks for no
 * hour's candle while the hour is not over, since such a candle's prices
 * can still change. A pool whose request for a candle fails, with a 401
 * or any other error, is passed over for the next pool; only when the
 * last pool has no candle either does the source give null, and the
 * provider chain asks the next source.
 *
 * How: the pools are,
 * of the first `GECKOTERMINAL_TOP_POOLS_CONSIDERED` pools GeckoTerminal
 * ranks for the token (`config-example.json`), those that hold the token
 * on one of their sides, deepest first (`poolsByLiquidity`), whatever they
 * traded over the last day, which tells nothing of a past time. They and
 * the token's side of each are looked up once a run and kept in the run's
 * cache (`utils/cache.js`), under a key that leads with the chain. Each
 * pool in turn is asked for the candle of the time: the minute's, or, when
 * nothing traded in it in that minute, the hour's, asked only once the
 * hour is over; a pool with neither, or whose request for a candle fails,
 * with a 401 or any other error, passes the time to the next. A period's
 * candle is asked as the newest candle of the token's side that opened
 * before the period's last second, and taken only if it opened when the
 * period began.
 * Every request goes through the shared GeckoTerminal client
 * (`dex-prices/geckoterminal.js`, at the repo's top), which keeps the
 * process within its api's budget of requests. With the run's CoinGecko
 * key a paid plan's, as the key store opened it, the client asks
 * CoinGecko's Pro api, with the key; with no CoinGecko key, or a Demo
 * key, GeckoTerminal's own api, without one.
 * Any other error, such as one in listing the pools, is logged when
 * verbose and answered with null.
 *
 * `getPriceFromNearestCandles` gives the close of a time no candle of its
 * own holds, for a row no source priced: the mean of the closes of a
 * pool's minute candles nearest the time, the one before it and the one
 * after it, each opened no more than
 * `GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES` from the time's minute
 * (`config-example.json`). Both come from one pool, so the two closes are
 * prices of one market: the first pool, in the order above, that has both
 * gives the price. A pool whose request fails, with a 401 or any other
 * error, is passed over for the next; each pool passed over is said when
 * verbose, with how far its nearest candles were, and the price with the
 * two candles' times and closes.
 *
 * Fit: `sources/price.js` asks it for a token that names its contract and
 * GeckoTerminal's id for its chain in `supported-tokens.json`: right after
 * Moralis (`sources/moralis.js`), or, with a paid plan's CoinGecko key
 * (`usesPaidCoinGeckoKey`), ranked as CoinGecko, right before it. It asks
 * for the nearest candles last, for the close only, once every source
 * gave no price, under the name `NEAREST_CANDLES_SOURCE`.
 *
 * @author Christopher M. Balz with Claude
 */

import {
  candleAt,
  candlePage,
  candlePrice,
  geckoTerminalSettings,
  nearestCandles,
  periodEndSeconds,
  poolsByLiquidity,
  tokenPools,
} from "../../../dex-prices/geckoterminal.js";
import { getApiKey, getApiKeyType } from "../../../api-key-store/index.js";
import { canonicalAddress } from "../../../lib/address-styles.js";
import { loadConfig } from "../config.js";
import { getCache, setCache } from "../utils/cache.js";
import { logv } from "../utils/log.js";

/**
 * The name of the price from the nearest candles, as the run's cache and
 * the Summ price filler's report give it, beside the sources' names.
 */
export const NEAREST_CANDLES_SOURCE = "GeckoTerminal nearest candles";

/** The timeframes whose candles price a time, in the order asked. */
const TIMEFRAMES = Object.freeze(["minute", "hour"]);

/**
 * Whether the source asks CoinGecko's Pro api, with the run's CoinGecko
 * key: when the key store opened a paid plan's key. Without one, it asks
 * GeckoTerminal's own api, without a key. The order of the filler's
 * sources reads it too, since with the key the source is ranked as
 * CoinGecko (`sources/price.js`).
 *
 * @returns {boolean} Whether the run's CoinGecko key is a paid plan's
 */
export function usesPaidCoinGeckoKey() {
  return (
    getApiKey("coingecko") !== null && getApiKeyType("coingecko") === "paid"
  );
}

/**
 * The settings that choose the api the client asks (`usesPaidCoinGeckoKey`).
 *
 * @returns {{paidKey?: string}} The paid plan's key, when the run has one
 */
function apiChoice() {
  return usesPaidCoinGeckoKey() ? { paidKey: getApiKey("coingecko") } : {};
}

/**
 * The pools to read a token's price at a past time from, deepest first,
 * each with the token's side of it (`poolsByLiquidity`), from the run's
 * cache or, the first time, from GeckoTerminal.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {Object} settings - How to ask GeckoTerminal (`geckoTerminalSettings`)
 * @returns {Promise<Array<{address: string, side: string}>>} The pools' addresses and the token's side of each; none when no pool qualifies
 */
async function poolsFor(token, settings) {
  const cacheKey = `${token.network}_geckoterminal_pools_${canonicalAddress(token.contract)}`;
  const cached = getCache(cacheKey);
  if (cached !== undefined) return cached;
  const pools = await tokenPools(
    { network: token.network, token: token.contract },
    settings,
  );
  const tried = poolsByLiquidity(
    pools,
    loadConfig().GECKOTERMINAL_TOP_POOLS_CONSIDERED,
  ).map((pool) => ({ address: pool.address, side: pool.side }));
  setCache(cacheKey, tried);
  return tried;
}

/**
 * The timeframes whose period that holds a time is over, so that its
 * candle is final, in the order to ask them; each that is not over is
 * logged when verbose. An hour ends no sooner than the minutes in it, so
 * none is over while the minute is not.
 *
 * @param {number} seconds - The time, in unix seconds
 * @param {Object} settings - How to ask GeckoTerminal, whose clock gives the present (`geckoTerminalSettings`)
 * @param {boolean} verbose - Whether to log
 * @returns {Array<string>} The timeframes, of 'minute' and 'hour'
 */
function timeframesOver(seconds, settings, verbose) {
  const over = [];
  for (const timeframe of TIMEFRAMES) {
    if (settings.now() >= periodEndSeconds(seconds, timeframe) * 1000) {
      over.push(timeframe);
    } else {
      logv(verbose, 1, `GeckoTerminal: the ${timeframe} is not over`);
    }
  }
  return over;
}

/**
 * The candle that holds a time, from one pool: of the timeframes given, in
 * their order, the first whose candle the pool has.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {{address: string, side: string}} pool - The pool, and the token's side of it (`poolsFor`)
 * @param {number} seconds - The time, in unix seconds
 * @param {Array<string>} timeframes - The timeframes to ask, in order (`timeframesOver`)
 * @param {Object} settings - How to ask GeckoTerminal (`geckoTerminalSettings`)
 * @returns {Promise<{candle: number[]}|{failure: string}|null>} The candle; `failure`, what went wrong, when a request failed, with a 401 or any other error, so that the pool is passed over; or null when the pool has no candle then
 */
async function candleFromPool(token, pool, seconds, timeframes, settings) {
  for (const timeframe of timeframes) {
    let page;
    try {
      page = await candlePage(
        {
          network: token.network,
          pool: pool.address,
          timeframe,
          token: pool.side,
          beforeSeconds: periodEndSeconds(seconds, timeframe) - 1,
          limit: 1,
        },
        settings,
      );
    } catch (error) {
      return { failure: error.message };
    }
    if (page.outOfReach)
      return { failure: `${settings.name} refused it (401)` };
    const candle = candleAt(page.candles, seconds, timeframe);
    if (candle !== null) return { candle };
  }
  return null;
}

/**
 * The candle that holds a time, from the first of the pools, asked in
 * their order, that has one (`candleFromPool`). A pool whose request
 * fails, with a 401 or any other error, is passed over for the next, and
 * said when verbose; the search ends only after the last pool.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {Array<{address: string, side: string}>} pools - The pools to ask, in order (`poolsFor`)
 * @param {number} seconds - The time, in unix seconds
 * @param {Array<string>} timeframes - The timeframes to ask, in order (`timeframesOver`)
 * @param {Object} settings - How to ask GeckoTerminal (`geckoTerminalSettings`)
 * @param {boolean} verbose - Whether to log
 * @returns {Promise<{candle: number[]}|{failed: number}>} The candle; or, when no pool gave one, how many of the pools' requests failed
 */
async function candleFromPools(
  token,
  pools,
  seconds,
  timeframes,
  settings,
  verbose,
) {
  let failed = 0;
  for (const [index, pool] of pools.entries()) {
    const found = await candleFromPool(
      token,
      pool,
      seconds,
      timeframes,
      settings,
    );
    if (found === null) continue;
    if ("candle" in found) return found;
    failed += 1;
    const next = index < pools.length - 1 ? "; asking the next pool" : "";
    logv(
      verbose,
      1,
      `GeckoTerminal: pool ${pool.address}'s candle request failed: ${found.failure}${next}`,
    );
  }
  return { failed };
}

/**
 * Prices a token at a time from the GeckoTerminal candle that holds it.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {number} utcMs - The time, in UTC milliseconds
 * @param {string} [target='close'] - 'high', 'low' or 'close'
 * @param {boolean} [verbose=false] - Whether to log
 * @returns {Promise<number|null>} The price in USD, or null when GeckoTerminal cannot give it
 */
export async function getPriceFromGeckoTerminal(
  token,
  utcMs,
  target = "close",
  verbose = false,
) {
  const settings = geckoTerminalSettings(apiChoice());
  const seconds = Math.floor(utcMs / 1000);
  try {
    const timeframes = timeframesOver(seconds, settings, verbose);
    if (timeframes.length === 0) return null;
    const pools = await poolsFor(token, settings);
    if (pools.length === 0) {
      logv(
        verbose,
        1,
        `GeckoTerminal has no pool that holds ${token.contract}`,
      );
      return null;
    }
    const found = await candleFromPools(
      token,
      pools,
      seconds,
      timeframes,
      settings,
      verbose,
    );
    if ("candle" in found) return candlePrice(found.candle, target);
    const failures =
      found.failed > 0
        ? `, ${found.failed} of whose candle requests failed`
        : "";
    logv(
      verbose,
      1,
      `GeckoTerminal has no candle for ${token.contract} then, in any of its ${pools.length} pools${failures}`,
    );
    return null;
  } catch (err) {
    logv(verbose, 1, `GeckoTerminal failed: ${err.message}`);
    return null;
  }
}

/**
 * When a candle opened, in UTC, for a log line, such as
 * '2026-10-06 01:57'.
 *
 * @param {number[]} candle - The candle, as `candlePage` gives it
 * @returns {string} Its opening time
 */
function openedAt(candle) {
  return new Date(candle[0] * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}

/**
 * The mean of the closes of one pool's candles nearest a time
 * (`nearestCandles`), or why the pool gives none, in a log line.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {{address: string, side: string}} pool - The pool, and the token's side of it (`poolsFor`)
 * @param {number} seconds - The time, in unix seconds
 * @param {number} maxMinutes - The most minutes either candle may open from the time's minute
 * @param {Object} settings - How to ask GeckoTerminal (`geckoTerminalSettings`)
 * @returns {Promise<{price: (number|null), line: string}>} The mean, or null when the pool gives none, and the line that says so
 */
async function nearestFromPool(token, pool, seconds, maxMinutes, settings) {
  const named = `GeckoTerminal nearest candles: pool ${pool.address}`;
  let found;
  try {
    found = await nearestCandles(
      { network: token.network, pool: pool.address, token: pool.side },
      seconds,
      maxMinutes * 60,
      settings,
    );
  } catch (error) {
    return { price: null, line: `${named}'s request failed: ${error.message}` };
  }
  if (found.outOfReach)
    return { price: null, line: `${named}: ${settings.name} refused it (401)` };
  const minute = seconds - (seconds % 60);
  const { before, after } = found;
  if (before === null)
    return { price: null, line: `${named} has no candle before the time` };
  const minutesBefore = (minute - before[0]) / 60;
  if (minutesBefore > maxMinutes)
    return {
      price: null,
      line: `${named}'s nearest candle before the time opened ${minutesBefore} minutes before its minute, more than the ${maxMinutes} allowed`,
    };
  if (after === null)
    return {
      price: null,
      line: `${named}'s nearest candle before the time opened ${minutesBefore} minutes before its minute, but none within ${maxMinutes} minutes after it`,
    };
  const closes = [candlePrice(before, "close"), candlePrice(after, "close")];
  const price = (closes[0] + closes[1]) / 2;
  return {
    price,
    line: `${named} gives ${price}, the mean of the close ${closes[0]} of the candle that opened at ${openedAt(before)} UTC, ${minutesBefore} minutes before the time's minute, and the close ${closes[1]} of the one that opened at ${openedAt(after)} UTC, ${(after[0] - minute) / 60} minutes after it`,
  };
}

/**
 * Prices a token at a time no candle of its own holds: the mean of the
 * closes of the candles nearest the time, before it and after it, of the
 * first pool that has both within the setting
 * (`GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES`).
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {number} utcMs - The time, in UTC milliseconds
 * @param {boolean} [verbose=false] - Whether to log
 * @returns {Promise<number|null>} The price in USD, or null when no pool has both candles
 */
export async function getPriceFromNearestCandles(
  token,
  utcMs,
  verbose = false,
) {
  const settings = geckoTerminalSettings(apiChoice());
  const seconds = Math.floor(utcMs / 1000);
  const maxMinutes = loadConfig().GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES;
  try {
    const pools = await poolsFor(token, settings);
    for (const pool of pools) {
      const { price, line } = await nearestFromPool(
        token,
        pool,
        seconds,
        maxMinutes,
        settings,
      );
      logv(verbose, 1, line);
      if (price !== null) return price;
    }
    logv(
      verbose,
      1,
      `GeckoTerminal nearest candles: none of the ${pools.length} pools that hold ${token.contract} has a candle within ${maxMinutes} minutes before the time and one after it`,
    );
    return null;
  } catch (err) {
    logv(verbose, 1, `GeckoTerminal nearest candles failed: ${err.message}`);
    return null;
  }
}
