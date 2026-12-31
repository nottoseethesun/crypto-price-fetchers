/**
 * @file price.js
 * @description Main price fetching logic for crypto-price-filler.
 * Each token is asked of five sources until one gives a price above zero: Moralis
 * (with a saved key) and GeckoTerminal, for a token that trades in pools
 * and names its contract in supported-tokens.json, or names in `pools_from`
 * the token whose pools price it, as PLS names WPLS; and MEXC, CoinGecko and
 * CoinPaprika, the Sheets script getPriceOfAnyCryptoAtAnyTime's
 * own price sources, run through the repo's runner (`exchange.js`). The
 * order is the one the script's rule gives (`sourcesInPriority`): the
 * sources that take a key, Moralis, CoinGecko and CoinPaprika, in the
 * run's order of priority (`npm run api-keys -- rank`); GeckoTerminal
 * right after Moralis, or, with a paid plan's CoinGecko key, ranked as
 * CoinGecko, right before it; and MEXC right before the first source
 * ranked as CoinGecko or CoinPaprika (`fillerSources`).
 * When no source gives a price, and the price asked for is the close, the
 * mean of the closes of the nearest candles before and after the time is
 * asked last (`getPriceFromNearestCandles`), for a token that trades in
 * pools, under the name `NEAREST_CANDLES_SOURCE`.
 * Handles caching and verbose logging. `getCryptoPrice` gives the price,
 * and `getCryptoPriceAndSource` the price with the name of the source that
 * gave it, which the Summ price filler reports (`summ-price-filler/`).
 *
 * @module price
 * @author Christopher M. Balz with Grok and Claude.ai
 */

import { getApiKeyPriority } from "../../../api-key-store/index.js";
import { getPriceFromMoralis } from "./moralis.js";
import {
  NEAREST_CANDLES_SOURCE,
  getPriceFromGeckoTerminal,
  getPriceFromNearestCandles,
  usesPaidCoinGeckoKey,
} from "./geckoterminal.js";
import { exchangeSources } from "./exchange.js";
import { getCache, setCache } from "../utils/cache.js";
import { parseInputToUtcMs } from "../utils/date.js";
import { logv } from "../utils/log.js";
import { readSupportedTokens } from "../supported-tokens.js";

/**
 * The filler's sources, for the Sheets script's rule for the order to ask
 * sources in (`sourcesInPriority`): Moralis, CoinGecko and CoinPaprika,
 * which each take a key; MEXC, which takes none, right before the first
 * source ranked as CoinGecko or CoinPaprika; and GeckoTerminal, which
 * reads pools. Without
 * a paid plan's CoinGecko key, GeckoTerminal asks its own api without a
 * key, and goes right after Moralis, which reads pools too. With one, it
 * asks CoinGecko's Pro api with that key, so it is ranked as CoinGecko,
 * and, written before it, is asked right before it. Those that take a key
 * are asked in the run's order of priority; with none, as before a run
 * opens its keys, in the order written here.
 *
 * @param {boolean} paidCoinGeckoKey - Whether GeckoTerminal's source asks CoinGecko's Pro api with the run's key (`usesPaidCoinGeckoKey`)
 * @returns {Array<{name: string, service?: string, before?: Array<string>, after?: string}>} The sources, as the rule takes them
 */
function fillerSources(paidCoinGeckoKey) {
  return [
    { name: "Moralis", service: "moralis" },
    paidCoinGeckoKey
      ? { name: "GeckoTerminal", service: "coingecko" }
      : { name: "GeckoTerminal", after: "moralis" },
    { name: "MEXC", before: ["coingecko", "coinpaprika"] },
    { name: "CoinGecko", service: "coingecko" },
    { name: "CoinPaprika", service: "coinpaprika" },
  ];
}

/**
 * The order to ask the filler's sources in (`fillerSources`), as the
 * Sheets script orders sources (`sourcesInPriority`), from the run's order
 * of priority (`getApiKeyPriority`) and the type of its CoinGecko key.
 *
 * @param {boolean} verbose - Enable verbose logging, for the script's sources as they open
 * @returns {Promise<Array<string>>} The sources' names, in the order to ask them
 * @throws {Error} When the script's sources cannot be opened
 */
export async function sourceOrder(verbose) {
  const sources = await exchangeSources(verbose);
  return sources.sourcesInPriority(
    fillerSources(usesPaidCoinGeckoKey()),
    getApiKeyPriority() ?? [],
  );
}

/**
 * Reads the pool facts of a token's entry: its contract, and the ids
 * GeckoTerminal and Moralis give its chain.
 * @param {Object} tokenConfig - The token's entry in supported-tokens.json
 * @returns {import('./moralis.js').PoolToken|null} The facts, or null for a token that names no contract
 */
function poolTokenOf(tokenConfig) {
  if (typeof tokenConfig.contract !== "string") return null;
  return {
    contract: tokenConfig.contract,
    network: tokenConfig.geckoterminal_network ?? null,
    moralisChain: tokenConfig.moralis_chain ?? null,
  };
}

/**
 * Loads token configuration from supported-tokens.json: the token's own
 * ids at MEXC, CoinGecko and CoinPaprika, and the pool facts of the token
 * whose pools price it, its own, or, for a token whose entry names
 * `pools_from`, such as PLS, those of the token it names, such as WPLS.
 * @param {string} token - Token symbol
 * @returns {Object} Token configuration with coingeckoId, coinpaprikaId, mexcSymbol, and poolToken for a token that trades in pools
 */
export function loadTokenConfig(token) {
  const supportedTokens = readSupportedTokens();
  const tokenConfig = supportedTokens.tokens?.[token.toLowerCase()] ?? {};
  const pools =
    typeof tokenConfig.pools_from === "string"
      ? supportedTokens.tokens[tokenConfig.pools_from]
      : tokenConfig;

  return {
    coingeckoId: tokenConfig.coingecko_id ?? null,
    coinpaprikaId: tokenConfig.coinpaprika_id ?? null,
    mexcSymbol: tokenConfig.mexc_symbol ?? null,
    poolToken: poolTokenOf(pools),
  };
}

/**
 * Generates a cache key for the price lookup.
 * @param {string} token - Token symbol
 * @param {number} utcMs - UTC timestamp in milliseconds
 * @param {string} target - Price target (high/low/close)
 * @returns {string} Cache key
 */
function generateCacheKey(token, utcMs, target) {
  const dateKey = new Date(utcMs)
    .toISOString()
    .slice(0, 19)
    .replace(/[-:T]/g, "");
  return `price_${token.toLowerCase()}_${dateKey}_UTC_${target}`;
}

/**
 * Checks cache for a price.
 * @param {string} cacheKey - Cache key to look up
 * @param {Object|null} testCache - Optional test cache
 * @param {boolean} verbose - Enable verbose logging
 * @returns {number|null|undefined} Cached price, or undefined if not found
 */
function checkCache(cacheKey, testCache, verbose) {
  if (testCache) {
    if (testCache.has(cacheKey)) {
      const cached = testCache.get(cacheKey);
      logv(verbose, 1, `Cache HIT for key "${cacheKey}"`);
      return cached;
    }
  } else if (getCache(cacheKey)) {
    const cached = getCache(cacheKey);
    logv(verbose, 1, `Cache HIT for key "${cacheKey}"`);
    return cached;
  }
  return undefined;
}

/**
 * Stores a price in cache.
 * @param {string} cacheKey - Cache key
 * @param {number|null} price - Price to cache
 * @param {Object|null} testCache - Optional test cache
 */
function storeInCache(cacheKey, price, testCache) {
  if (testCache) {
    testCache.set(cacheKey, price);
  } else {
    setCache(cacheKey, price);
  }
}

/**
 * The key under which the run's cache keeps the name of the source that
 * gave a price, beside the price's own key.
 * @param {string} cacheKey - The price's key
 * @returns {string} The source's key
 */
function sourceKeyOf(cacheKey) {
  return `${cacheKey}_source`;
}

/**
 * Attempts to fetch price from Moralis, for a token that trades in pools
 * and names Moralis's id for its chain.
 * @param {import('./moralis.js').PoolToken|null} poolToken - The token's pool facts, or null
 * @param {number} utcMs - UTC timestamp
 * @param {string} target - Price target
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<number|null>} Price or null
 */
async function tryMoralis(poolToken, utcMs, target, verbose) {
  if (poolToken === null || poolToken.moralisChain === null) {
    logv(verbose, 1, "Moralis skipped: no contract or Moralis chain set");
    return null;
  }
  const price = await getPriceFromMoralis(poolToken, utcMs, target, verbose);
  if (price !== null) logv(verbose, 1, `Moralis success - price: ${price}`);
  return price;
}

/**
 * Attempts to fetch price from GeckoTerminal, for a token that trades in
 * pools and names GeckoTerminal's id for its chain.
 * @param {import('./moralis.js').PoolToken|null} poolToken - The token's pool facts, or null
 * @param {number} utcMs - UTC timestamp
 * @param {string} target - Price target
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<number|null>} Price or null
 */
async function tryGeckoTerminal(poolToken, utcMs, target, verbose) {
  if (poolToken === null || poolToken.network === null) {
    logv(verbose, 1, "GeckoTerminal skipped: no contract or network set");
    return null;
  }
  const price = await getPriceFromGeckoTerminal(
    poolToken,
    utcMs,
    target,
    verbose,
  );
  if (price !== null) {
    logv(verbose, 1, `GeckoTerminal success - price: ${price}`);
  }
  return price;
}

/**
 * Asks for the mean of the closes of the nearest candles before and after
 * a time, for a token that trades in pools and names GeckoTerminal's id
 * for its chain (`getPriceFromNearestCandles`).
 * @param {import('./moralis.js').PoolToken|null} poolToken - The token's pool facts, or null
 * @param {number} utcMs - UTC timestamp
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<number|null>} Price or null
 */
async function tryNearestCandles(poolToken, utcMs, verbose) {
  if (poolToken === null || poolToken.network === null) {
    logv(
      verbose,
      1,
      "GeckoTerminal nearest candles skipped: no contract or network set",
    );
    return null;
  }
  return getPriceFromNearestCandles(poolToken, utcMs, verbose);
}

/**
 * Asks one of the Sheets script's price sources (`exchange.js`) for a
 * price, skipping it when the token's entry names no id for it.
 * @param {string} name - The source's name in log lines, such as 'MEXC'
 * @param {string} sourceFunction - The script's function, such as 'getPriceFromMEXC'
 * @param {string|null} id - The token's id at the source (its MEXC symbol, CoinGecko id or CoinPaprika id), or null to skip it
 * @param {number} utcMs - UTC timestamp
 * @param {string} target - Price target
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<number|null>} Price or null
 */
async function tryExchangeSource(
  name,
  sourceFunction,
  id,
  utcMs,
  target,
  verbose,
) {
  if (id === null) {
    logv(verbose, 1, `${name} skipped since set to null`);
    return null;
  }
  try {
    const sources = await exchangeSources(verbose);
    const price = await sources[sourceFunction](id, utcMs, target);
    if (typeof price !== "number" || !Number.isFinite(price)) {
      logv(verbose, 1, `${name} has no ${target} price`);
      return null;
    }
    logv(verbose, 1, `${name} success - price: ${price}`);
    return price;
  } catch (err) {
    logv(verbose, 1, `${name} failed: ${err.message}`);
    return null;
  }
}

/**
 * Whether a source's answer is a price: a number above zero. An answer of
 * 0, such as the low of a candle with a low of 0, is none.
 * @param {*} answer - The source's answer
 * @returns {boolean} Whether it is a price
 */
function isPriceAboveZero(answer) {
  return typeof answer === "number" && Number.isFinite(answer) && answer > 0;
}

/**
 * Asks the sources in order until one gives a price above zero, passing
 * over an answer that is none, such as 0, for the next source's.
 * @param {string[]} order - The sources' names, in the order to ask them
 * @param {Object<string, function(): Promise<?number>>} askSource - Asks each source, by its name
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<{price: ?number, source: ?string}>} The price and the source that gave it, each null when none gave one
 */
async function firstPriceAboveZero(order, askSource, verbose) {
  for (const name of order) {
    const answer = await askSource[name]();
    if (isPriceAboveZero(answer)) return { price: answer, source: name };
    if (answer !== null)
      logv(verbose, 1, `${name} gave ${answer}, which is no price above zero`);
  }
  return { price: null, source: null };
}

/**
 * The first price the sources give, in order (`firstPriceAboveZero`); or,
 * when none gives one and the target is the close, the mean of the
 * nearest candles (`tryNearestCandles`), under `NEAREST_CANDLES_SOURCE`.
 * @param {string[]} order - The sources' names, in the order to ask them
 * @param {Object<string, function(): Promise<?number>>} askSource - Asks each source, by its name
 * @param {import('./moralis.js').PoolToken|null} poolToken - The token's pool facts, or null
 * @param {number} utcMs - UTC timestamp
 * @param {string} target - Price target
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<{price: ?number, source: ?string}>} The price and its source, each null when none gave one
 */
async function priceFromSourcesOrNearest(
  order,
  askSource,
  poolToken,
  utcMs,
  target,
  verbose,
) {
  const found = await firstPriceAboveZero(order, askSource, verbose);
  if (found.price !== null || target !== "close") return found;
  const nearest = await tryNearestCandles(poolToken, utcMs, verbose);
  return isPriceAboveZero(nearest)
    ? { price: nearest, source: NEAREST_CANDLES_SOURCE }
    : found;
}

/**
 * A price, and the source that gave it.
 * @typedef {Object} PriceAndSource
 * @property {number|null} price - The price in USD, or null when no source gave one
 * @property {string|null} source - The source's name, such as 'GeckoTerminal', as `fillerSources` names it, or `NEAREST_CANDLES_SOURCE` for the mean of the nearest candles; null when no source gave the price, or for a price from a test's own cache
 */

/**
 * Fetches historical crypto price for a given token, date/time, and target
 * (high/low/close), and says which source gave it.
 *
 * A price kept in the cache comes first. Then the sources, in the order
 * `sourceOrder` gives:
 * - Moralis, for a token with a contract and a Moralis chain, when a
 *   Moralis key is saved; it answers the close only
 * - GeckoTerminal, for a token with a contract and a GeckoTerminal
 *   network
 * - MEXC, under the token's mexc_symbol
 * - CoinGecko, under its coingecko_id
 * - CoinPaprika, under its coinpaprika_id
 *
 * When none gives a price, and the target is the close, the mean of the
 * closes of the nearest candles before and after the time comes last, for
 * a token with a contract and a GeckoTerminal network, under the name
 * `NEAREST_CANDLES_SOURCE`; an average of two closes is no high or low.
 *
 * MEXC, CoinGecko and CoinPaprika are the Sheets script's price sources (`exchange.js`);
 * each is skipped when the token's entry names no id for it. When the
 * script's sources cannot be opened, so the order cannot be had, the price
 * is null, and nothing is cached. An answer that is not a number above
 * zero, such as a candle's low of 0, is no price, and the next source is
 * asked. The run's cache keeps the source's name
 * beside each price, so a price from the cache names the source that gave
 * it.
 *
 * @param {string} token - Token symbol (e.g. 'xtm', 'grc')
 * @param {string} dateStr - Date/time string in 'yyyy-MM-dd HH:mm:ss' format
 * @param {string} tz - Time zone the date is in, named in full (e.g. 'America/Chicago') or 'UTC'
 * @param {string} [target='high'] - Price target: 'high', 'low', 'close'
 * @param {boolean} [verbose=false] - Enable verbose logging
 * @param {Object} [testCache=null] - Optional test cache object (for unit tests)
 * @returns {Promise<PriceAndSource>} The price in USD and its source, each null when no source gave a price
 * @throws {Error} When the time zone is not a full name or UTC (see utils/date.js)
 */
export async function getCryptoPriceAndSource(
  token,
  dateStr,
  tz,
  target = "high",
  verbose = false,
  testCache = null,
) {
  const { coingeckoId, coinpaprikaId, mexcSymbol, poolToken } =
    loadTokenConfig(token);

  // Log resolved IDs
  const coingeckoStatus = coingeckoId ?? "skipped since set to null";
  const coinpaprikaStatus = coinpaprikaId ?? "skipped since set to null";
  const mexcStatus = mexcSymbol ?? "skipped since set to null";
  logv(
    verbose,
    1,
    `Resolved IDs - CoinGecko: ${coingeckoStatus}, CoinPaprika: ${coinpaprikaStatus}, MEXC: ${mexcStatus}`,
  );

  // Parse date, at the offset the time zone had then
  const utcMs = parseInputToUtcMs(dateStr, tz);

  if (utcMs === null) {
    logv(verbose, 1, `Invalid date/time: "${dateStr}"`);
    return { price: null, source: null };
  }

  if (utcMs > Date.now()) {
    logv(
      verbose,
      1,
      `Skipping future date: ${dateStr} (${new Date(utcMs).toISOString()})`,
    );
    return { price: null, source: null };
  }

  // Check cache
  const cacheKey = generateCacheKey(token, utcMs, target);
  const cachedPrice = checkCache(cacheKey, testCache, verbose);
  if (cachedPrice !== undefined) {
    const source = testCache ? null : (getCache(sourceKeyOf(cacheKey)) ?? null);
    return { price: cachedPrice, source };
  }

  logv(verbose, 1, `Cache MISS for "${cacheKey}" - fetching price`);

  let order;
  try {
    order = await sourceOrder(verbose);
  } catch (err) {
    logv(verbose, 1, `The sources' order could not be had: ${err.message}`);
    return { price: null, source: null };
  }
  logv(verbose, 1, `Sources, in order: ${order.join(", ")}`);
  const askSource = {
    Moralis: () => tryMoralis(poolToken, utcMs, target, verbose),
    GeckoTerminal: () => tryGeckoTerminal(poolToken, utcMs, target, verbose),
    MEXC: () =>
      tryExchangeSource(
        "MEXC",
        "getPriceFromMEXC",
        mexcSymbol,
        utcMs,
        target,
        verbose,
      ),
    CoinGecko: () =>
      tryExchangeSource(
        "CoinGecko",
        "getPriceFromCoinGecko",
        coingeckoId,
        utcMs,
        target,
        verbose,
      ),
    CoinPaprika: () =>
      tryExchangeSource(
        "CoinPaprika",
        "getPriceFromCoinPaprika",
        coinpaprikaId,
        utcMs,
        target,
        verbose,
      ),
  };
  const { price, source } = await priceFromSourcesOrNearest(
    order,
    askSource,
    poolToken,
    utcMs,
    target,
    verbose,
  );

  // Cache and return
  storeInCache(cacheKey, price, testCache);
  if (!testCache) setCache(sourceKeyOf(cacheKey), source);
  logv(verbose, 1, `[getCryptoPrice] Final price: ${price ?? "null"}`);

  return { price, source };
}

/**
 * Fetches historical crypto price for a given token, date/time, and target
 * (high/low/close): the price `getCryptoPriceAndSource` gives, alone.
 *
 * @param {string} token - Token symbol (e.g. 'xtm', 'grc')
 * @param {string} dateStr - Date/time string in 'yyyy-MM-dd HH:mm:ss' format
 * @param {string} tz - Time zone the date is in, named in full (e.g. 'America/Chicago') or 'UTC'
 * @param {string} [target='high'] - Price target: 'high', 'low', 'close'
 * @param {boolean} [verbose=false] - Enable verbose logging
 * @param {Object} [testCache=null] - Optional test cache object (for unit tests)
 * @returns {Promise<number|null>} Price in USD, or null if unavailable
 * @throws {Error} When the time zone is not a full name or UTC (see utils/date.js)
 */
export async function getCryptoPrice(
  token,
  dateStr,
  tz,
  target = "high",
  verbose = false,
  testCache = null,
) {
  const { price } = await getCryptoPriceAndSource(
    token,
    dateStr,
    tz,
    target,
    verbose,
    testCache,
  );
  return price;
}
