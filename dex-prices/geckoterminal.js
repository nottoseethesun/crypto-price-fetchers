/**
 * GeckoTerminal's api, for the prices of tokens that trade in pools: a
 * token's facts and pools, the pool to read its price from, and a pool's
 * candles. It is asked without a key, or, with a key of one of
 * CoinGecko's paid plans, through CoinGecko's Pro api.
 * @module dex-prices/geckoterminal
 *
 * What: GeckoTerminal is asked about the pools of decentralized exchanges, and
 * for a pool's prices as candles. A candle covers one minute, hour or
 * day, and holds the time it opened and the open, high, low and close
 * prices of that period, with the volume traded. `tokenInfo` gives a
 * token's name and symbol, and the CoinGecko coin id GeckoTerminal gives for it.
 * `tokenPools` lists the pools that trade a token, in GeckoTerminal's
 * order. `bestPool` picks the one to read its price from now: the deepest
 * that traded in the last day. `poolsByLiquidity` gives the ones to read
 * its price at a past time from, deepest first, without reading the last
 * day's trading, which tells nothing of a past time, for a caller that
 * tries each in turn for the candle of that time.
 * `candlePage` gives up to a thousand of a pool's candles that opened
 * before a time, and `fetchCandles` every candle between two times.
 * `candleAt` and `priceAt` find a time's candle and price in a list of
 * candles, and `periodEndSeconds` says when the period that holds a time
 * ends, before which its candle can still change.
 *
 * How: a pool's candles price one of its two tokens, which the query's
 * `token` names: 'base' or 'quote', as GeckoTerminal sides the pool, or a
 * token's address. The prices are in USD, unless the query asks for
 * `currency` 'token', which prices the token in the pool's other token.
 * `candlePage` reads a 401 as a page out of reach, with no candles.
 *
 * `geckoTerminalSettings` chooses the api a caller's requests go to:
 *
 * 1. Without a key, GeckoTerminal's own api, `GECKO_TERMINAL_API_URL`.
 *    `fetchCandles` asks no page whose before-time is more than 180 days
 *    old. A page reaches up to a thousand candles back from its
 *    before-time, so the oldest candles `fetchCandles` reaches are those
 *    of the page asked at the edge of the 180 days, and it asks its last
 *    page there. Every such request of the process shares one budget of
 *    twenty in any sixty seconds.
 * 2. With a key of one of CoinGecko's paid plans, given as `paidKey`,
 *    CoinGecko's Pro api, `COINGECKO_ONCHAIN_API_URL`, at the same paths,
 *    with the key in the `x-cg-pro-api-key` header. `fetchCandles` then
 *    pages back with no edge, as far as the earliest time asks, and a page
 *    covers at most 180 days: a page of day candles asks for 180 of them.
 *    A page that comes back short is no end at this api, since days with
 *    no trade can leave a page's 180 days short of its limit, and a page
 *    with no candle steps back the 180 days, so a stretch with no trade
 *    does not end the pages before the earliest time.
 *    Every such request of the process shares a budget of its own, of 250
 *    in any sixty seconds, a rate the code takes to be within what any
 *    paid plan allows, since the key's plan is not known here, with room
 *    left for the any-time script's requests for coins' prices, which are
 *    sent with the same key.
 *
 * The key goes only in a header, never in a url, so no url a log line or
 * an error quotes holds it, and the settings keep it in a function that
 * makes the header, which `JSON.stringify` leaves out. A request waits
 * before each try until its budget has room, and a 429 is sent again
 * after the waits of `fetchWithRetries` (`web-request.js`).
 *
 * Fit: crypto-price-filler prices a token at a time from the candle that
 * holds the time (`sources/geckoterminal.js`), with the run's CoinGecko
 * key when it is a paid plan's. The package exports it as
 * `crypto-price-fetchers/dex-prices/geckoterminal` for the projects that
 * install this repo; one that gives no key asks GeckoTerminal's own api. The key store checks a paid plan's CoinGecko key at
 * `COINGECKO_PRO_API_URL`, in `COINGECKO_PRO_KEY_HEADER`
 * (`api-key-store/services.js`).
 */

import { fetchWithRetries, requestSettings } from "./web-request.js";

/** GeckoTerminal's api. */
export const GECKO_TERMINAL_API_URL = "https://api.geckoterminal.com/api/v2";

/** CoinGecko's Pro api, which takes a key of one of CoinGecko's paid plans. */
export const COINGECKO_PRO_API_URL = "https://pro-api.coingecko.com/api/v3";

/** The header a request to CoinGecko's Pro api carries a paid plan's key in. */
export const COINGECKO_PRO_KEY_HEADER = "x-cg-pro-api-key";

/**
 * GeckoTerminal's data at CoinGecko's Pro api, asked with a paid plan's
 * key: the paths after it are those of GeckoTerminal's own api.
 */
export const COINGECKO_ONCHAIN_API_URL = `${COINGECKO_PRO_API_URL}/onchain`;

/** The most candles one request asks for, unless its query sets a limit. */
export const CANDLES_PER_REQUEST = 1000;

/** How far back `fetchCandles` asks GeckoTerminal's own api, in seconds: 180 days. */
export const PUBLIC_HISTORY_SECONDS = 180 * 24 * 60 * 60;

/** The longest span of time one page from CoinGecko's Pro api covers, in seconds: 180 days. */
export const PRO_PAGE_SPAN_SECONDS = 180 * 24 * 60 * 60;

/** The length of each timeframe's candle, in seconds, by its name. */
export const TIMEFRAME_SECONDS = Object.freeze({
  minute: 60,
  hour: 60 * 60,
  day: 24 * 60 * 60,
});

/**
 * How far inside the 180 days the last page is asked, in seconds: a day,
 * so the before-time stays inside the limit while the request travels.
 */
const EDGE_MARGIN_SECONDS = 24 * 60 * 60;

/** The most requests the process sends GeckoTerminal's own api in one window. */
const REQUESTS_PER_WINDOW = 20;

/** The most requests the process sends CoinGecko's Pro api in one window. */
const PRO_REQUESTS_PER_WINDOW = 250;

/** The window of the budget, in milliseconds. */
const WINDOW_MS = 60 * 1000;

/**
 * The times this process sent GeckoTerminal's own api its recent
 * requests, in milliseconds, oldest first: the budget every caller
 * without a key shares.
 */
const recentRequests = [];

/**
 * The times this process sent CoinGecko's Pro api its recent requests, in
 * milliseconds, oldest first: the budget every caller with a paid plan's
 * key shares.
 */
const recentProRequests = [];

/** The positions of the prices in a candle, by their names. */
const PRICE_INDEX = Object.freeze({ open: 1, high: 2, low: 3, close: 4 });

/**
 * How GeckoTerminal is asked: the request settings (`web-request.js`),
 * with the api's address, a clock, the record of recent requests the
 * budget counts and the budget's size, how far back `fetchCandles` asks
 * (`historySeconds`, null for no edge), the longest span of time one page
 * covers (`pageSpanSeconds`, null for no limit), and the headers a request
 * carries beside Accept, which hold a paid plan's key (`keyHeaders`).
 *
 * @typedef {import('./web-request.js').RequestSettings & {apiUrl: string, now: function(): number, requestLog: number[], requestsPerWindow: number, historySeconds: (number|null), pageSpanSeconds: (number|null), keyHeaders: function(): Object<string, string>}} GeckoTerminalSettings
 */

/**
 * Waits until the budget has room for one more request, then counts the
 * request in it.
 *
 * @param {GeckoTerminalSettings} settings - How GeckoTerminal is asked
 * @returns {Promise<void>} Settles once the request may be sent
 */
async function waitForBudget(settings) {
  for (;;) {
    const now = settings.now();
    const log = settings.requestLog;
    while (log.length > 0 && log[0] <= now - WINDOW_MS) log.shift();
    if (log.length < settings.requestsPerWindow) {
      log.push(now);
      return;
    }
    await settings.sleep(log[0] + WINDOW_MS - now);
  }
}

/**
 * The api a caller's requests go to, and its terms: GeckoTerminal's own,
 * without a key, or CoinGecko's Pro api, with a paid plan's key.
 *
 * @param {(string|undefined)} paidKey - A key of one of CoinGecko's paid plans, or undefined for none
 * @returns {Object} The api's address, its name, the record and size of its budget, how far back `fetchCandles` asks it, the longest span one page covers, and the headers that carry the key
 */
function apiTerms(paidKey) {
  if (paidKey === undefined)
    return {
      apiUrl: GECKO_TERMINAL_API_URL,
      name: "GeckoTerminal",
      requestLog: recentRequests,
      requestsPerWindow: REQUESTS_PER_WINDOW,
      historySeconds: PUBLIC_HISTORY_SECONDS,
      pageSpanSeconds: null,
      keyHeaders: () => ({}),
    };
  return {
    apiUrl: COINGECKO_ONCHAIN_API_URL,
    name: "CoinGecko's Pro api",
    requestLog: recentProRequests,
    requestsPerWindow: PRO_REQUESTS_PER_WINDOW,
    historySeconds: null,
    pageSpanSeconds: PRO_PAGE_SPAN_SECONDS,
    keyHeaders: () => ({ [COINGECKO_PRO_KEY_HEADER]: paidKey }),
  };
}

/**
 * Completes a caller's settings for GeckoTerminal: the api its requests go
 * to, chosen by `paidKey` (`apiTerms`), with that api's name, for the
 * error of a request that runs out of time, the process's budget of
 * requests to it, and the request settings of `requestSettings`. A test
 * hands in an api's address, a clock and a record of its own.
 *
 * @param {Partial<GeckoTerminalSettings> & {paidKey?: (string|null)}} [settings={}] - The caller's settings, and, to ask CoinGecko's Pro api, `paidKey`, a key of one of CoinGecko's paid plans; null or absent for none
 * @returns {GeckoTerminalSettings} The completed settings
 * @throws {TypeError} When `paidKey` is neither text that is not empty, null nor absent
 */
export function geckoTerminalSettings(settings = {}) {
  const { paidKey = null, ...caller } = settings;
  if (paidKey !== null && (typeof paidKey !== "string" || paidKey === "")) {
    throw new TypeError(
      "A paid plan's key is text that is not empty, or null for none",
    );
  }
  const completed = {
    ...apiTerms(paidKey ?? undefined),
    now: () => Date.now(),
    ...requestSettings(caller),
  };
  return { ...completed, beforeTry: () => waitForBudget(completed) };
}

/**
 * Asks GeckoTerminal, and reads its answer.
 *
 * @param {string} url - The url
 * @param {GeckoTerminalSettings} settings - How to ask
 * @param {boolean} [forCandles=false] - Whether the request is for candles, of which a 401 is handed back, as one older than this client asks for, rather than thrown
 * @returns {Promise<{status: number, body: (Object|null)}>} The status, and the answer's body; null for the 401 of a request for candles
 * @throws {Error} When GeckoTerminal answers with any other error
 */
async function askGeckoTerminal(url, settings, forCandles = false) {
  const response = await fetchWithRetries(
    url,
    {
      headers: {
        Accept: "application/json",
        ...(settings.keyHeaders?.() ?? {}),
      },
    },
    settings,
  );
  if (forCandles && response.status === 401) return { status: 401, body: null };
  if (!response.ok) {
    throw new Error(`${settings.name} answered ${response.status} for ${url}`);
  }
  return { status: response.status, body: await response.json() };
}

/**
 * A token's facts, as GeckoTerminal gives them.
 *
 * @typedef {Object} TokenInfo
 * @property {(string|null)} name - Its name
 * @property {(string|null)} symbol - Its symbol
 * @property {(string|null)} coingeckoCoinId - The CoinGecko coin id GeckoTerminal gives for it, if any
 */

/**
 * Asks GeckoTerminal about a token.
 *
 * @param {{network: string, token: string}} query - GeckoTerminal's id for the network, such as 'pulsechain', and the token's address
 * @param {GeckoTerminalSettings} settings - How to ask (`geckoTerminalSettings`)
 * @returns {Promise<TokenInfo>} The token's facts
 * @throws {Error} When GeckoTerminal answers with an error
 */
export async function tokenInfo({ network, token }, settings) {
  const { body } = await askGeckoTerminal(
    `${settings.apiUrl}/networks/${network}/tokens/${token}`,
    settings,
  );
  const attributes = body?.data?.attributes ?? {};
  return {
    name: attributes.name ?? null,
    symbol: attributes.symbol ?? null,
    coingeckoCoinId: attributes.coingecko_coin_id ?? null,
  };
}

/**
 * Reads an address from a GeckoTerminal id, which leads with the network:
 * `pulsechain_0xAbC…` gives `0xabc…`.
 *
 * @param {(string|undefined)} id - GeckoTerminal's id for a token or pool
 * @returns {string} The address, in lower case
 */
function addressOf(id) {
  return String(id ?? "")
    .split("_")
    .pop()
    .toLowerCase();
}

/**
 * Which side of a pool a token is on, as GeckoTerminal sides the pool.
 *
 * @param {Object} pool - The pool, as GeckoTerminal lists it
 * @param {string} token - The token's address
 * @returns {(string|null)} 'base', 'quote', or null when the token is on neither side
 */
function sideOf(pool, token) {
  const wanted = token.toLowerCase();
  if (addressOf(pool?.relationships?.base_token?.data?.id) === wanted) {
    return "base";
  }
  if (addressOf(pool?.relationships?.quote_token?.data?.id) === wanted) {
    return "quote";
  }
  return null;
}

/**
 * A pool that trades a token.
 *
 * @typedef {Object} TokenPool
 * @property {string} address - The pool's address
 * @property {string} name - Its name, such as 'HEX / WPLS'
 * @property {number} liquidityUsd - The value it holds, in USD
 * @property {number} volume24hUsd - The value traded in it over the last day, in USD
 * @property {(string|null)} side - Which side of it the token is on: 'base', 'quote', or null for neither
 */

/**
 * Lists the pools that trade a token: the first page GeckoTerminal gives,
 * in its order.
 *
 * @param {{network: string, token: string}} query - GeckoTerminal's id for the network, and the token's address
 * @param {GeckoTerminalSettings} settings - How to ask (`geckoTerminalSettings`)
 * @returns {Promise<TokenPool[]>} The pools, in GeckoTerminal's order
 * @throws {Error} When GeckoTerminal answers with an error
 */
export async function tokenPools({ network, token }, settings) {
  const { body } = await askGeckoTerminal(
    `${settings.apiUrl}/networks/${network}/tokens/${token}/pools?page=1`,
    settings,
  );
  return (body?.data ?? []).map((pool) => ({
    address: pool?.attributes?.address ?? "",
    name: pool?.attributes?.name ?? "",
    liquidityUsd: Number(pool?.attributes?.reserve_in_usd ?? 0),
    volume24hUsd: Number(pool?.attributes?.volume_usd?.h24 ?? 0),
    side: sideOf(pool, token),
  }));
}

/**
 * Picks the pool to read a token's price from: the
 * deepest of the first pools GeckoTerminal lists, leaving out a pool that
 * traded nothing over the last day, and a
 * pool the token is on neither side of, whose candles cannot be asked
 * for it.
 *
 * @param {TokenPool[]} pools - The pools, as `tokenPools` lists them
 * @param {number} considered - How many of the first pools to consider
 * @returns {(TokenPool|null)} The pool, or null when none of them qualifies
 */
export function bestPool(pools, considered) {
  const candidates = pools
    .slice(0, considered)
    .filter(
      (pool) =>
        pool.address !== "" && pool.volume24hUsd > 0 && pool.side !== null,
    );
  if (candidates.length === 0) return null;
  return candidates.reduce((best, pool) =>
    pool.liquidityUsd > best.liquidityUsd ? pool : best,
  );
}

/**
 * The pools to read a token's price at a past time from, in the order to
 * try them: of the first pools GeckoTerminal lists, those the token is on
 * one side of, deepest first. Unlike `bestPool`, it does not read what a
 * pool traded in the last day, which tells nothing of a past time: a pool
 * idle today may have the candle of the time asked. A pool the token is on
 * neither side of is left out, since its candles cannot be asked for the
 * token.
 *
 * @param {TokenPool[]} pools - The pools, as `tokenPools` lists them
 * @param {number} considered - How many of the first pools to consider
 * @returns {TokenPool[]} The pools to try, deepest first; none when none qualifies
 */
export function poolsByLiquidity(pools, considered) {
  return pools
    .slice(0, considered)
    .filter((pool) => pool.address !== "" && pool.side !== null)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
}

/**
 * What a request for candles names.
 *
 * @typedef {Object} CandleQuery
 * @property {string} network - GeckoTerminal's id for the network, such as 'pulsechain'
 * @property {string} pool - The pool's address
 * @property {string} timeframe - 'minute', 'hour' or 'day'
 * @property {(string|null)} [token] - The pool's token to price: 'base', 'quote' or its address; not sent when absent or null
 * @property {string} [currency='usd'] - 'usd', or 'token' for the pool's other token
 * @property {(number|null)} [beforeSeconds] - Only candles that opened before this time, in unix seconds; not sent when absent or null
 * @property {number} [limit=CANDLES_PER_REQUEST] - The most candles to give
 */

/**
 * Builds the url of a request for candles.
 *
 * @param {CandleQuery} query - What to ask for
 * @param {string} apiUrl - GeckoTerminal's api
 * @returns {string} The url
 */
function candlesUrl(query, apiUrl) {
  const params = new URLSearchParams({
    aggregate: "1",
    limit: String(query.limit ?? CANDLES_PER_REQUEST),
    currency: query.currency ?? "usd",
  });
  if (query.beforeSeconds !== undefined && query.beforeSeconds !== null) {
    params.set("before_timestamp", String(query.beforeSeconds));
  }
  if (query.token !== undefined && query.token !== null) {
    params.set("token", query.token);
  }
  return (
    `${apiUrl}/networks/${query.network}/pools/${query.pool}` +
    `/ohlcv/${query.timeframe}?${params}`
  );
}

/**
 * Reads one of GeckoTerminal's candles as numbers: [open time in unix
 * seconds, open, high, low, close, volume], or null when it is not one.
 *
 * @param {Array<(number|string)>} row - The candle as GeckoTerminal gives it
 * @returns {(number[]|null)} The candle, or null
 */
function candleOf(row) {
  if (!Array.isArray(row) || row.length < 5) return null;
  const candle = row.map(Number);
  const pricesValid = candle.slice(0, 5).every(Number.isFinite);
  return pricesValid && candle[PRICE_INDEX.close] > 0 ? candle : null;
}

/**
 * A page of a pool's candles.
 *
 * @typedef {Object} CandlePage
 * @property {Array<number[]>} candles - The candles, as [open time in unix seconds, open, high, low, close, volume], in GeckoTerminal's order
 * @property {(string|null)} base - The address of the token GeckoTerminal calls the pool's base
 * @property {(string|null)} quote - The address of the pool's other token
 * @property {number} received - How many candles GeckoTerminal sent, unreadable ones among them
 * @property {boolean} outOfReach - Whether GeckoTerminal answered the request with 401
 */

/**
 * Asks GeckoTerminal for a page of a pool's candles.
 *
 * @param {CandleQuery} query - What to ask for
 * @param {GeckoTerminalSettings} settings - How to ask (`geckoTerminalSettings`)
 * @returns {Promise<CandlePage>} The page; no candles, and outOfReach, when GeckoTerminal answers 401
 * @throws {Error} When GeckoTerminal answers with another error, or gives no candle list
 */
export async function candlePage(query, settings) {
  const { status, body } = await askGeckoTerminal(
    candlesUrl(query, settings.apiUrl),
    settings,
    true,
  );
  if (status === 401) {
    return {
      candles: [],
      base: null,
      quote: null,
      received: 0,
      outOfReach: true,
    };
  }
  const list = body?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) {
    throw new Error(`GeckoTerminal gave no candle list for pool ${query.pool}`);
  }
  return {
    candles: list.map(candleOf).filter((candle) => candle !== null),
    base: body?.meta?.base?.address ?? null,
    quote: body?.meta?.quote?.address ?? null,
    received: list.length,
    outOfReach: false,
  };
}

/**
 * The before-time of the oldest page `fetchCandles` asks: a day inside
 * the api's history, the last 180 days of GeckoTerminal's own api, or no
 * edge for an api whose settings give `historySeconds` as null, as those
 * of CoinGecko's Pro api do. Settings that give none, as a caller's own
 * may, keep the 180 days.
 *
 * @param {GeckoTerminalSettings} settings - How GeckoTerminal is asked, for its clock and its history
 * @returns {number} The time, in unix seconds, or -Infinity for no edge
 */
function oldestBeforeSeconds(settings) {
  const history =
    settings.historySeconds === undefined
      ? PUBLIC_HISTORY_SECONDS
      : settings.historySeconds;
  if (history === null) return -Infinity;
  return Math.floor(settings.now() / 1000) - history + EDGE_MARGIN_SECONDS;
}

/**
 * The most candles one page of `fetchCandles` asks for: the query's limit,
 * or a thousand, cut, for an api whose pages cover a span of time no
 * longer than its settings give, to the candles of the timeframe that fit
 * in that span.
 *
 * @param {CandleQuery} query - What to ask for
 * @param {GeckoTerminalSettings} settings - How GeckoTerminal is asked, for its pages' span
 * @returns {number} The most candles a page asks for
 */
function pageLimit(query, settings) {
  const asked = query.limit ?? CANDLES_PER_REQUEST;
  const span = settings.pageSpanSeconds ?? null;
  if (span === null) return asked;
  return Math.min(asked, Math.floor(span / TIMEFRAME_SECONDS[query.timeframe]));
}

/**
 * The before-time of the next page of `fetchCandles`, or null when the
 * pages are done.
 *
 * - For an api whose pages cover no span of their own, GeckoTerminal's:
 *   the open time of the page's oldest candle, never older than the edge
 *   of the history; the pages are done once a page comes back short or
 *   with no candle, once it reaches the earliest time, or once the next
 *   before-time would be no older than the last.
 * - For an api whose pages cover a span, CoinGecko's Pro api: the open
 *   time of the page's oldest candle, or, for a page with no candle, the
 *   before-time a span back; a short page is no end, since days with no
 *   trade can leave a span short of the page's limit. The pages are done
 *   once the next before-time is at or before the earliest time, or no
 *   older than the last.
 *
 * @param {CandlePage} page - The page just given
 * @param {Object} paging - Where the pages stand
 * @param {number} paging.before - The page's before-time, in unix seconds
 * @param {number} paging.limit - The most candles a page asks for
 * @param {number} paging.edge - The oldest before-time the history allows, or -Infinity for no edge
 * @param {(number|null)} paging.span - The span one page covers, in seconds, or null for none
 * @param {number} paging.earliestSeconds - The earliest open time wanted, in unix seconds
 * @returns {(number|null)} The next before-time, in unix seconds, or null when the pages are done
 */
function nextBeforeSeconds(
  page,
  { before, limit, edge, span, earliestSeconds },
) {
  const opens = page.candles.map((candle) => candle[0]);
  if (span === null) {
    if (page.received < limit || opens.length === 0) return null;
    const oldest = Math.min(...opens);
    const next = Math.max(oldest, edge);
    return oldest <= earliestSeconds || next >= before ? null : next;
  }
  const next = opens.length === 0 ? before - span : Math.min(...opens);
  return next <= earliestSeconds || next >= before ? null : next;
}

/**
 * Asks GeckoTerminal for every candle of a pool that opened from one time
 * to another, page by page back from the later, as far back as the
 * edge of the api's history: the last 180 days of GeckoTerminal's own
 * api, and none for CoinGecko's Pro api.
 *
 * Each page's before-time is the open time of the oldest candle the page
 * before gave, so no candle is skipped, and never older than the edge of
 * the history (`nextBeforeSeconds`).
 *
 * @param {CandleQuery} query - What to ask for; its beforeSeconds is ignored
 * @param {number} earliestSeconds - The earliest open time wanted, in unix seconds
 * @param {number} latestSeconds - The latest open time wanted, in unix seconds
 * @param {GeckoTerminalSettings} settings - How to ask (`geckoTerminalSettings`)
 * @returns {Promise<{candles: Array<number[]>, base: (string|null), quote: (string|null)}>} The candles, oldest first, and the pool's tokens as the first page names them
 * @throws {Error} When GeckoTerminal answers with an error other than 401
 */
export async function fetchCandles(
  query,
  earliestSeconds,
  latestSeconds,
  settings,
) {
  const limit = pageLimit(query, settings);
  const edge = oldestBeforeSeconds(settings);
  const byOpen = new Map();
  let pool = { base: null, quote: null };
  let before = Math.max(
    latestSeconds + TIMEFRAME_SECONDS[query.timeframe],
    edge,
  );
  for (let first = true; ; first = false) {
    const page = await candlePage(
      { ...query, limit, beforeSeconds: before },
      settings,
    );
    if (first) pool = { base: page.base, quote: page.quote };
    for (const candle of page.candles) byOpen.set(candle[0], candle);
    const next = nextBeforeSeconds(page, {
      before,
      limit,
      edge,
      span: settings.pageSpanSeconds ?? null,
      earliestSeconds,
    });
    if (next === null) break;
    before = next;
  }
  const candles = [...byOpen.values()]
    .filter(([open]) => open >= earliestSeconds && open <= latestSeconds)
    .sort((a, b) => a[0] - b[0]);
  return { candles, ...pool };
}

/**
 * Finds the candle that holds a time: the one that opened at the start of
 * the time's minute, hour or day.
 *
 * @param {Array<number[]>} candles - Candles, as `candlePage` gives them, in any order
 * @param {number} seconds - The time, in unix seconds
 * @param {string} timeframe - The candles' timeframe: 'minute', 'hour' or 'day'
 * @returns {(number[]|null)} The candle, or null
 */
export function candleAt(candles, seconds, timeframe) {
  const step = TIMEFRAME_SECONDS[timeframe];
  const open = seconds - (seconds % step);
  return candles.find((candle) => candle[0] === open) ?? null;
}

/**
 * When the period of a timeframe that holds a time ends. A candle of a
 * period not yet over holds only the trades made so far, so its prices
 * can still change.
 *
 * @param {number} seconds - The time, in unix seconds
 * @param {string} timeframe - 'minute', 'hour' or 'day'
 * @returns {number} The period's end, in unix seconds
 */
export function periodEndSeconds(seconds, timeframe) {
  const step = TIMEFRAME_SECONDS[timeframe];
  return seconds - (seconds % step) + step;
}

/**
 * Reads one of a candle's prices by its name.
 *
 * @param {number[]} candle - A candle, as `candlePage` gives it
 * @param {string} name - 'open', 'high', 'low' or 'close'
 * @returns {number} The price
 */
export function candlePrice(candle, name) {
  return candle[PRICE_INDEX[name]];
}

/**
 * The price at a time from a list of candles: the close of the last candle
 * that opened at or before the time, if it opened less than `maxAgeSeconds`
 * before it.
 *
 * @param {Array<number[]>} candles - Candles, as `fetchCandles` gives them, oldest first
 * @param {number} seconds - The time, in unix seconds
 * @param {number} maxAgeSeconds - How long before the time the candle may have opened, in seconds
 * @returns {(number|null)} The price, or null when no candle qualifies
 */
export function priceAt(candles, seconds, maxAgeSeconds) {
  let low = 0;
  let high = candles.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (candles[middle][0] <= seconds) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  if (found === -1) return null;
  const candle = candles[found];
  const age = seconds - candle[0];
  return age < maxAgeSeconds ? candlePrice(candle, "close") : null;
}
