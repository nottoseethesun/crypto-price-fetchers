/**
 * GeckoTerminal as a price source of crypto-price-filler: a token that
 * trades in pools, priced from the candle that holds a row's time.
 * @module geckoterminal
 *
 * What: `getPriceFromGeckoTerminal` gives the high, low or close, in USD,
 * of the candle that holds the row's time: the minute's candle, or the
 * hour's when nothing traded in that minute. It gives null while the
 * minute, or the hour it would ask for, is not over by the clock of the
 * client's settings, since that candle's prices can still change. A time
 * whose request for a candle is refused with a 401 gets null, and the
 * provider chain asks the next source.
 *
 * How: the pool is,
 * of the first `GECKOTERMINAL_TOP_POOLS_CONSIDERED` pools GeckoTerminal
 * ranks for the token (`config-example.json`), the deepest that traded
 * over the last day and holds the token on one of its sides. The pool and
 * the token's side of it are looked up once a run and kept in the run's
 * cache (`utils/cache.js`), under a key that leads with the chain. A
 * period's candle is asked as the newest candle of that side that opened
 * before the period's last second, and taken only if it opened when the
 * period began.
 * Every request goes through the shared GeckoTerminal client
 * (`dex-prices/geckoterminal.js`, at the repo's top), which keeps the
 * process within its api's budget of requests. With the run's CoinGecko
 * key a paid plan's, as the key store opened it, the client asks
 * CoinGecko's Pro api, with the key; with no CoinGecko key, or a Demo
 * key, GeckoTerminal's own api, without one.
 * An error is logged when verbose and answered with null.
 *
 * Fit: `sources/price.js` asks it right after Moralis
 * (`sources/moralis.js`) for a token that names its contract and
 * GeckoTerminal's id for its chain in `supported-tokens.json`, and before
 * the exchange sources until the keys are ranked otherwise.
 *
 * @author Christopher M. Balz with Claude
 */

import {
  bestPool,
  candleAt,
  candlePage,
  candlePrice,
  geckoTerminalSettings,
  periodEndSeconds,
  tokenPools,
} from "../../../dex-prices/geckoterminal.js";
import { getApiKey, getApiKeyType } from "../../../api-key-store/index.js";
import { loadConfig } from "../config.js";
import { getCache, setCache } from "../utils/cache.js";
import { logv } from "../utils/log.js";

/** The timeframes whose candles price a time, in the order asked. */
const TIMEFRAMES = Object.freeze(["minute", "hour"]);

/**
 * The settings that choose the api the client asks: CoinGecko's Pro api,
 * with the run's CoinGecko key, when the key store opened a paid plan's
 * key; else GeckoTerminal's own api, without one.
 *
 * @returns {{paidKey?: string}} The paid plan's key, when the run has one
 */
function apiChoice() {
  const key = getApiKey("coingecko");
  return key !== null && getApiKeyType("coingecko") === "paid"
    ? { paidKey: key }
    : {};
}

/**
 * The pool to read a token's price from, and the token's side of it, from
 * the run's cache or, the first time, from GeckoTerminal.
 *
 * @param {import('./moralis.js').PoolToken} token - The token
 * @param {Object} settings - How to ask GeckoTerminal (`geckoTerminalSettings`)
 * @returns {Promise<{address: string, side: string}|null>} The pool's address and the token's side, or null when no pool qualifies
 */
async function poolFor(token, settings) {
  const cacheKey = `${token.network}_geckoterminal_pool_${token.contract.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached !== undefined) return cached;
  const pools = await tokenPools(
    { network: token.network, token: token.contract },
    settings,
  );
  const best = bestPool(pools, loadConfig().GECKOTERMINAL_TOP_POOLS_CONSIDERED);
  const pool =
    best === null ? null : { address: best.address, side: best.side };
  setCache(cacheKey, pool);
  return pool;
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
    const pool = await poolFor(token, settings);
    if (pool === null) {
      logv(
        verbose,
        1,
        `GeckoTerminal has no trading pool for ${token.contract}`,
      );
      return null;
    }
    for (const timeframe of TIMEFRAMES) {
      const end = periodEndSeconds(seconds, timeframe);
      if (settings.now() < end * 1000) {
        logv(verbose, 1, `GeckoTerminal: the ${timeframe} is not over`);
        return null;
      }
      const page = await candlePage(
        {
          network: token.network,
          pool: pool.address,
          timeframe,
          token: pool.side,
          beforeSeconds: end - 1,
          limit: 1,
        },
        settings,
      );
      if (page.outOfReach) {
        logv(verbose, 1, `${settings.name} refused the candle request (401)`);
        return null;
      }
      const candle = candleAt(page.candles, seconds, timeframe);
      if (candle !== null) return candlePrice(candle, target);
    }
    logv(verbose, 1, `GeckoTerminal has no candle for ${token.contract} then`);
    return null;
  } catch (err) {
    logv(verbose, 1, `GeckoTerminal failed: ${err.message}`);
    return null;
  }
}
