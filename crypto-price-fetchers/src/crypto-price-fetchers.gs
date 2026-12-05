/**
 * crypto-price-fetchers.gs – a token's current price and fully diluted value
 * (FDV) in USD, from DexTools, or from x1.ninja for X1
 *
 * PURPOSE
 *   Custom functions for Google Sheets, Google's spreadsheet app:
 *   `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV`, which ask DexTools,
 *   a service that prices tokens from the pools of decentralized exchanges,
 *   through its public api v2, or, for X1, x1.ninja, a service that does
 *   the same for X1 (see X1 ROUTING below); and `getSeaCreatureSize`.
 *   crypto-price-fetchers-current.gs, in the same project, adds
 *   `getTokenCurrentPrice` and `getTokenCurrentFDV`. The build step of the
 *   crypto-price-fetchers repo, `npm run build apps-script` (npm is the
 *   package manager of Node, the program that runs JavaScript outside a
 *   browser), puts this file in the one file to paste into a spreadsheet's
 *   project in Apps Script, Google's platform for scripts that run inside
 *   its apps, with the api keys set at that file's end; the repo's README says how to
 *   install it.
 *
 * <!-- HELP START -->
 * ## Current prices: dexToolsGetTokenPrice and dexToolsGetTokenFDV
 *
 * `dexToolsGetTokenPrice(chain, tokenAddress, [pool], [seconds])` gives a
 * token's price in USD now. `dexToolsGetTokenFDV(chain, tokenAddress,
 * [pool], [seconds])` gives its fully diluted value (FDV): its price times
 * its total supply. Both ask DexTools, or x1.ninja on X1.
 *
 * - `chain`: the chain as DexTools names it, in lowercase (see Chains).
 * - `tokenAddress`: the token's contract address.
 * - `pool`: optional; one pool (see The pool argument). X1 needs one.
 * - `seconds`: optional; how long the script keeps a number above 0, a
 *   whole number from 1 to 21600. Without it, 5 minutes (the CACHE_SECONDS
 *   setting). A cell that runs again within that time gives the same
 *   number.
 *
 * ### What the two functions give
 *
 * - A number, in USD.
 * - 0: the service has no data for the token or pool, or refused the
 *   request with a status below 500 other than 429. A 0 keeps the sheet's
 *   sums working, and you can type a number over it.
 * - `⌛ Busy: Clean up errors`, or `⌛ Busy: retrying by itself` while the
 *   menu's timer is on: other cells kept the script busy for longer than it
 *   waits, or the service refused the request as one too many (429).
 * - `⌛ Daily request quota used up: Clean up errors later`, or
 *   `⌛ Daily request quota used up: retrying by itself` while the timer is
 *   on: Apps Script refused a request with its error for the daily quota of
 *   requests ("Service invoked too many times for one day"). For an hour, no
 *   cell sends a request and the timer runs no cell, though a cell still
 *   gives a number the script keeps for it. After the hour, a cell asks
 *   again, and a new refusal starts another hour.
 * - `⚠️ API error – check logs`: the request got no answer, as when the
 *   network fails; the service failed, with a status of 500 or above; or its
 *   answer could not be read. The cell asks again the next time it runs.
 * - `Cache seconds must be a whole number from 1 to 21600, not …`: the
 *   fourth argument is another value, and nothing is asked.
 *
 * ### Chains
 *
 * The first argument names the chain as DexTools names it, in lowercase:
 *
 * - Ethereum: `ether`, not `ethereum`
 * - BNB Smart Chain: `bsc`
 * - Polygon: `polygon`
 * - PulseChain: `pulse`
 * - Solana: `solana`
 * - X1: `x1`, which goes to x1.ninja and needs a pool (example E)
 *
 * DexTools' documentation lists the rest:
 * [developer.dextools.io](https://developer.dextools.io/products/http-api/65a5092590427172cd54ada7/spec).
 *
 * ### The pool argument
 *
 * The third argument names one pool: its address, in quotes or in a cell,
 * or written `{{"<pool-address>", 0}}`, as earlier sheets write it. With a
 * pool, `dexToolsGetTokenPrice` gives that pool's price; without one, the
 * token's. `dexToolsGetTokenFDV` sends DexTools no pool, since the FDV is
 * the token's. On X1, both functions need a pool.
 *
 * ### Examples
 *
 * A. USDC's price on Ethereum, about 1.00:
 *
 * ```
 * =dexToolsGetTokenPrice("ether", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48")
 * ```
 *
 * B. A token's FDV on PulseChain:
 *
 * ```
 * =dexToolsGetTokenFDV("pulse", "0xF84b84dAAce6Ac00DbBAed26CA32Ff3570Aaf66C")
 * ```
 *
 * C. HEX's price on Ethereum, in one of its pools:
 *
 * ```
 * =dexToolsGetTokenPrice("ether", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", {{"0x69D91B94f0AaF8e8A2586909fA77A5c2c89818d5", 0}})
 * ```
 *
 * D. WBNB's price on BNB Smart Chain:
 *
 * ```
 * =dexToolsGetTokenPrice("bsc", "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c")
 * ```
 *
 * E. Wrapped XNT's price on X1, in its pool with USDC.X, a pool of XDEX,
 * X1's exchange. On X1, the pool is needed:
 *
 * ```
 * =dexToolsGetTokenPrice("x1", "So11111111111111111111111111111111111111112", {{"CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 0}})
 * ```
 *
 * F. A token's FDV on X1, in the same form as E:
 *
 * ```
 * =dexToolsGetTokenFDV("x1", "<x1-token-mint>", {{"<x1-pool-address>", 0}})
 * ```
 *
 * ### What to do about a 0 or a message
 *
 * - 0: check that the chain is named as DexTools names it, and that the
 *   address is the token's contract, not a wallet's.
 * - `⌛ Busy: Clean up errors`: choose Clean up errors, or Refresh, in the
 *   Crypto Price Fetchers menu; each runs the cell again.
 * - `⌛ Busy: retrying by itself`: nothing; the menu's timer runs the cell
 *   again within 5 minutes.
 * - `⌛ Daily request quota used up: …`: wait for the hour to end. While the
 *   timer is on, it then runs the cell again; else choose Clean up errors.
 * - `#ERROR!`: choose Clean up errors in the Crypto Price Fetchers menu.
 * - To see what the services answered, open Extensions > Apps Script,
 *   choose `testDexToolsVerbose` in the list of functions at the top, and
 *   click Run: the log shows each request and its answer.
 *
 * ## Current values from the ranked services: getTokenCurrentPrice and getTokenCurrentFDV
 *
 * `getTokenCurrentPrice(chain, token, [pool], [seconds])` gives a token's
 * price in USD now, and `getTokenCurrentFDV(chain, token, [pool],
 * [seconds])` its FDV. Each asks the price services one at a time, in the
 * order of priority for current values, and gives the first number above 0
 * a service gives. As shipped, the order is DexTools, DEX Screener,
 * CoinGecko, Moralis, then CoinPaprika. The repo's key manager changes it
 * (`npm run api-keys -- rank`), and a new build brings the new order to the
 * sheet. On X1, x1.ninja is asked first, when the cell names a pool.
 *
 * - `chain`: as for dexToolsGetTokenPrice, such as `ether`, `pulse`, `bsc`,
 *   `base` or `solana`; or `x1`.
 * - `token`: the token's address; or the symbol of a token in the repo's
 *   token list, such as `btc`, for a coin with no address. An EVM address,
 *   `0x` and 40 hex digits, is taken in any letter case; an SVM address as
 *   Solana and X1 write it. When a symbol's entry gives an address and a
 *   chain, the script uses those, and does not read `chain`.
 * - `pool`: optional, written as for dexToolsGetTokenPrice. DEX Screener
 *   reads it, and DexTools for a price. On X1, x1.ninja is asked for it
 *   first; with no pool there, only CoinGecko and CoinPaprika can price a
 *   token, by its ids in the token list.
 * - `seconds`: as for dexToolsGetTokenPrice.
 *
 * A service that cannot price what the cell names is skipped. DEX Screener,
 * Moralis, and CoinGecko by address, price an address only on `ether`,
 * `pulse`, `bsc`, `base`, `polygon`, `arbitrum`, `avalanche`, `optimism` and
 * `solana`. A symbol with no address is priced only by CoinGecko and
 * CoinPaprika, by its ids in the token list. Moralis is asked only when a
 * Moralis key is saved.
 *
 * ### What the ranked functions give
 *
 * - A number, in USD.
 * - 0: no service asked had data. DexTools and x1.ninja count a refusal
 *   with a status below 500 other than 429 as no data, as
 *   dexToolsGetTokenPrice does; the other services count a 400 or a 404.
 * - The daily quota's message, as for dexToolsGetTokenPrice. It stops the
 *   call.
 * - A busy message: no service gave a number, and one was kept busy by
 *   other cells or refused the request as one too many (429); or the call's
 *   15 seconds ran out before every service was asked.
 * - `⚠️ API error – check logs`: no service gave a number, and one failed
 *   otherwise.
 * - `Unknown token "…": …`: the token is neither an address nor a symbol in
 *   the token list, and nothing is asked.
 * - The message on cache seconds, as for dexToolsGetTokenPrice.
 *
 * HEX's price and FDV on PulseChain, Wrapped SOL's price on Solana, and
 * Bitcoin's price, by its symbol:
 *
 * ```
 * =getTokenCurrentPrice("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
 * =getTokenCurrentFDV("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
 * =getTokenCurrentPrice("solana", "So11111111111111111111111111111111111111112")
 * =getTokenCurrentPrice("bitcoin", "btc")
 * ```
 *
 * ## Sea creature size: getSeaCreatureSize
 *
 * `getSeaCreatureSize(fractionalOwnershipOfFullyDilutedTotal)` gives the
 * sea creature size of a holding. Its argument is the holding as a
 * fraction of the token's fully diluted total, such as 0.0005 for 0.05%.
 *
 * ```text
 * =getSeaCreatureSize(Y2)
 * ```
 *
 * - below 0.00000001: `🐚 Silent Shell`
 * - below 0.0000001: `🦐 Shy Shrimp`
 * - below 0.000001: `🦀 Cool Crab`
 * - below 0.00001: `🐢 Tinkering Turtle`
 * - below 0.0001: `🦑 Swifty Squid`
 * - below 0.001: `🐬 Dabbing Dolphin`
 * - below 0.01: `🦈 Super Shark`
 * - below 0.1: `🐋 Winning Whale`
 * - below 1: `🔱 Prosperous Poseidon`
 * - 1 or more: `🌊 Wide Ocean`
 *
 * An empty cell counts as 0. A cell that holds text gives a message.
 * <!-- HELP END -->
 *
 * API KEYS AND SETTINGS
 *   DEXTOOLS_CONFIG.API_KEY, DexTools' key, and X1_CONFIG.API_KEY,
 *   x1.ninja's, hold placeholders as committed, which the services refuse.
 *   The build step sets both at the end of the file it gives, from the keys
 *   saved in the repo (`npm run api-keys`), with the fields of
 *   DEXTOOLS_CONFIG that crypto-price-fetchers/config.json, in the repo,
 *   sets. The build sets its values after this file's top-level code has
 *   run, so a field that code reads keeps the value written here:
 *   SUBSCRIPTION_PLAN, API_HOST and API_VERSION, which make the urls,
 *   MIN_SECONDS_BETWEEN_CALLS, and X1_CONFIG's API_HOST and API_VERSION.
 *   config.json may set only the other two, CACHE_SECONDS, from 1 to 21600
 *   seconds, and LOCK_WAIT_MS, from 0 to 20000 milliseconds (RATE
 *   LIMITING), as the Node version's CONFIG_SCHEMAS says, and the build
 *   refuses a file that sets another field or another value. To change a
 *   field the top-level code reads, change it here and build again.
 *
 * SUBSCRIPTION PLAN
 *   DexTools' url names the plan of the key:
 *   https://public-api.dextools.io/{plan}/v2/... SUBSCRIPTION_PLAN must
 *   be the key's plan: "free", "trial", "standard", "advanced" or "pro".
 *   The plan shows in DexTools' developer portal,
 *   https://developer.dextools.io/, in the key's product and billing pages
 *   and in the base url of its examples, such as /standard/v2/.
 *
 * X1 ROUTING
 *   The two functions send an X1 request to x1.ninja instead of DexTools,
 *   and a formula on X1 differs from one on another chain only in the
 *   chain's name and the pool. Should DexTools list X1, the X1 branches of
 *   the two functions can go, and no formula changes.
 *
 *   Both functions ask x1.ninja's free tier for GET /v1/pools/{poolAddress},
 *   whose answer is `{ pool: { address, baseToken, quoteToken, priceUsd,
 *   fdv, marketCap, liquidity, … }, … }`: the price is `pool.priceUsd` and
 *   the FDV `pool.fdv`. The free tier has no way to find a pool from a
 *   token (/v1/search, which has, is on the paid Starter tier), so the
 *   formula names the pool. An x1.ninja key comes from
 *   https://x1.ninja/developers, by signing up with a wallet; the free tier
 *   allows 500,000 requests a month and 60 a minute.
 *
 * RATE LIMITING
 *   Each call of a custom function that asks a service takes the script lock
 *   (LockService), waits until MIN_SECONDS_BETWEEN_CALLS have passed since
 *   the last request, whose time the script properties keep, sends its
 *   request, records the time, and gives the lock back. A call that gets
 *   no lock within LOCK_WAIT_MS gives a busy message, one of
 *   DEXTOOLS_BUSY_MESSAGES, which the menu's Clean up errors looks for in the
 *   cells it runs again. LOCK_WAIT_MS, 20 seconds, keeps 10 seconds for the
 *   wait of MIN_SECONDS_BETWEEN_CALLS and the request;
 *   config.json may set it lower, never higher (API KEYS AND SETTINGS).
 *   getTokenCurrentPrice and getTokenCurrentFDV send each request to each
 *   service the same way, so the script sends one request at a time,
 *   whichever service it asks; a call of theirs waits for the lock, for
 *   all its requests together, no longer than LOCK_WAIT_MS
 *   (crypto-price-fetchers-current.gs).
 *   Only a number above 0 is cached, so a failed request is sent again the
 *   next time its cell runs.
 *
 * TESTING
 *   The repo's tests run this file unchanged under Node. In the Apps Script
 *   editor, choose testDexToolsFunctions in the list of functions and click
 *   Run: it asks for 7 prices and FDVs, the last two on X1 through
 *   x1.ninja, and logs PASS for each that gives a number above 0, and a
 *   summary. testDexToolsVerbose runs the same tests and logs each step.
 *   A test that gives 0, with nothing after "Data keys:" in the log,
 *   got an answer with no data.
 *
 * NODE
 *   bin/end-user/crypto-price-fetchers.js, in the repo, runs it
 *   unchanged under Node, for Node programs and the command line.
 *
 * PROJECT & LICENSE INFORMATION
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License:
 *   https://github.com/nottoseethesun/crypto-price-fetchers/blob/main/LICENSE
 *   Use at your own risk. This script asks outside services for financial
 *   data, and the author gives no warranty, expressed or implied.
 */

/* ─────────────────────────────────────────────────────────────────────────────
   CONFIGURATION – the build step sets the keys (see API KEYS AND SETTINGS)
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * @typedef {Object} DexToolsConfig
 * @property {string} API_KEY                   DexTools' key; the build step sets it
 * @property {string} SUBSCRIPTION_PLAN         The key's plan: "free"|"trial"|"standard"|"advanced"|"pro"
 * @property {number} MIN_SECONDS_BETWEEN_CALLS Least seconds between two requests to a service
 * @property {string} API_HOST                  DexTools' api host
 * @property {string} API_VERSION               DexTools' api version
 * @property {number} CACHE_SECONDS             How long a number above 0 is kept
 * @property {number} LOCK_WAIT_MS              Longest wait for the script lock, in milliseconds
 */
const DEXTOOLS_CONFIG = {
  API_KEY: "set_by_the_build_step",
  SUBSCRIPTION_PLAN: "standard", // Must be the key's plan
  MIN_SECONDS_BETWEEN_CALLS: 0.7, // 0.7 for standard and above; 1.5–3 for free; 1.0 or more when x1.ninja's free tier is asked too
  API_HOST: "https://public-api.dextools.io",
  API_VERSION: "v2",
  CACHE_SECONDS: 300, // 5 minutes
  LOCK_WAIT_MS: 20000, // 20 seconds: keeps 10 seconds for the request (RATE LIMITING)
};

/**
 * @typedef {Object} X1Config
 * @property {string} API_KEY      x1.ninja's key, a bearer token starting with `x1_`; the build step sets it
 * @property {string} API_HOST     x1.ninja's api host
 * @property {string} API_VERSION  x1.ninja's api version
 */
const X1_CONFIG = {
  API_KEY: "set_by_the_build_step", // x1.ninja's free tier: https://x1.ninja/developers
  API_HOST: "https://api.x1.ninja",
  API_VERSION: "v1",
};

// Declared in src/crypto-price-fetchers-menu.gs, which the built file holds
// before this part; a copy without the menu has none:
/* global cleanUpErrors */

// Declared by the build step's part of the address checks,
// lib/address-styles.js, which the runner hands the Node version too, and
// in crypto-price-fetchers-current.gs:
/* global ADDRESS_CHECKS, CURRENT_UNBUILT_MESSAGE */

/**
 * What a cell shows when the call got no script lock within LOCK_WAIT_MS,
 * or DexTools or x1.ninja refused its request as one too many (429):
 * with the menu, while its timer is off; while its timer is on; and
 * without the menu, as in the script's Node version. The menu's Clean up
 * errors runs again each cell that shows one of them.
 *
 * @type {{MENU: string, RETRYING: string, ALONE: string}}
 */
const DEXTOOLS_BUSY_MESSAGES = Object.freeze({
  MENU: "⌛ Busy: Clean up errors",
  RETRYING: "⌛ Busy: retrying by itself",
  ALONE: "⌛ Busy: ask again later",
});

/**
 * The script property the menu's Retry busy cells by itself keeps as "on"
 * while its timer is on (`RETRY_PROPERTY` in the menu's file).
 *
 * @type {string}
 */
const DEXTOOLS_RETRY_PROPERTY = "retryBusyCells";

/**
 * The busy message for a cell: with the menu, it names Clean up errors,
 * or, while the menu's timer is on, says the cell runs again by itself;
 * without the menu, it says to ask again.
 *
 * @return {string} The message
 */
function dexToolsBusyMessage() {
  return dexToolsMessageOf(DEXTOOLS_BUSY_MESSAGES);
}

/**
 * The message of a set for a cell: with the menu, the one that names Clean
 * up errors, or, while the menu's timer is on, the one that says the cell
 * runs again by itself; without the menu, the one that says to ask again.
 *
 * @param {{MENU: string, RETRYING: string, ALONE: string}} messages - The set
 * @return {string} The message
 */
function dexToolsMessageOf(messages) {
  if (typeof cleanUpErrors !== "function") return messages.ALONE;
  const timer = PropertiesService.getScriptProperties().getProperty(
    DEXTOOLS_RETRY_PROPERTY,
  );
  return timer === "on" ? messages.RETRYING : messages.MENU;
}

/**
 * The start of the error the script reads as Apps Script's refusal for
 * its daily quota of requests (`EXCHANGE_QUOTA_REFUSAL` in the any-time
 * script).
 *
 * @type {string}
 */
const DEXTOOLS_QUOTA_REFUSAL = "Service invoked too many times for one day";

/**
 * How long, in seconds, the script keeps a refusal for the daily quota and
 * sends no request (`EXCHANGE_QUOTA_PAUSE_SECONDS` in the any-time script).
 * Not a setting.
 *
 * @type {number}
 */
const DEXTOOLS_QUOTA_PAUSE_SECONDS = 3600;

/**
 * The key, in the script cache, of a refusal for the daily quota. The
 * any-time script keeps and reads the same key (`EXCHANGE_QUOTA_CACHE_KEY`),
 * so a refusal either script meets holds both, and the menu's timer reads
 * it.
 *
 * @type {string}
 */
const DEXTOOLS_QUOTA_CACHE_KEY = "urlfetchQuotaUsedUp";

/**
 * What a cell shows when Apps Script refused its request for the daily
 * quota, or the script keeps such a refusal: with the menu, while its
 * timer is off; while its timer is on; and without the menu. The menu's
 * Clean up errors runs again each cell that shows one of them, and its
 * timer does once the refusal is no longer kept.
 *
 * @type {{MENU: string, RETRYING: string, ALONE: string}}
 */
const DEXTOOLS_QUOTA_MESSAGES = Object.freeze({
  MENU: "⌛ Daily request quota used up: Clean up errors later",
  RETRYING: "⌛ Daily request quota used up: retrying by itself",
  ALONE: "⌛ Daily request quota used up: ask again later",
});

/**
 * The quota's message for a cell (`dexToolsMessageOf`).
 *
 * @return {string} The message
 */
function dexToolsQuotaMessage() {
  return dexToolsMessageOf(DEXTOOLS_QUOTA_MESSAGES);
}

/**
 * The longest the script keeps a value, in seconds.
 *
 * @type {number}
 */
const DEXTOOLS_MAX_CACHE_SECONDS = 21600;

/**
 * The seconds a cell keeps its answer: its own fourth argument, a whole
 * number from 1 to DEXTOOLS_MAX_CACHE_SECONDS, or DEXTOOLS_CONFIG's when it
 * gives none, as an empty cell gives "". Any other value gets the message
 * the cell shows instead, before any request is sent.
 *
 * @param {*} cacheSeconds - The cell's fourth argument
 * @return {number|string} The seconds, or the message
 */
function cacheSecondsOf(cacheSeconds) {
  if (
    cacheSeconds === undefined ||
    cacheSeconds === null ||
    cacheSeconds === ""
  )
    return DEXTOOLS_CONFIG.CACHE_SECONDS;
  if (
    Number.isInteger(cacheSeconds) &&
    cacheSeconds >= 1 &&
    cacheSeconds <= DEXTOOLS_MAX_CACHE_SECONDS
  )
    return cacheSeconds;
  const given =
    typeof cacheSeconds === "string"
      ? JSON.stringify(cacheSeconds)
      : cacheSeconds;
  return `Cache seconds must be a whole number from 1 to ${DEXTOOLS_MAX_CACHE_SECONDS}, not ${given}`;
}

/* ─────────────────────────────────────────────────────────────────────────────
   COMPUTED CONSTANTS & SERVICES
   ───────────────────────────────────────────────────────────────────────────── */

const MILLISECONDS_BETWEEN_CALLS =
  DEXTOOLS_CONFIG.MIN_SECONDS_BETWEEN_CALLS * 1000;
const BASE_URL = `${DEXTOOLS_CONFIG.API_HOST}/${DEXTOOLS_CONFIG.SUBSCRIPTION_PLAN}/${DEXTOOLS_CONFIG.API_VERSION}`;
const X1_BASE_URL = `${X1_CONFIG.API_HOST}/${X1_CONFIG.API_VERSION}`;

const props = PropertiesService.getScriptProperties();
const CACHE = CacheService.getScriptCache();

/* ─────────────────────────────────────────────────────────────────────────────
   PUBLIC API FUNCTIONS
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * The pool a cell names in the third argument of a DexTools function: its
 * address, as text or a cell that holds it, or `[[poolAddress, unused]]`, a
 * range of one row whose first cell holds it.
 *
 * @param {*} poolAddresses - The argument, or anything else when the cell names no pool
 * @returns {?string} The pool's address, or null when the cell names none
 */
function poolNamed(poolAddresses) {
  const firstRow = Array.isArray(poolAddresses) ? poolAddresses[0] : undefined;
  const pool = Array.isArray(firstRow) ? firstRow[0] : poolAddresses;
  return typeof pool === "string" && pool !== "" ? pool : null;
}

/**
 * Gets the current price of a token in USD.
 *
 * Routes by `blockchain`:
 *   - `"x1"`  → x1.ninja `/v1/pools/{poolAddress}` — returns the pool's
 *               current `priceUsd`. The pool address must be supplied
 *               via the third argument (`poolAddresses`), as in
 *               example E. The free tier does not include token→pool
 *               resolution.
 *   - other   → DexTools (token endpoint, or pool endpoint when poolAddresses given)
 *
 * Design note: The X1 branch is intentionally folded into this
 * function so end-user spreadsheet formulas stay uniform across chains
 * — only the chain slug changes. If DexTools later adds X1 natively,
 * the X1 branch here can be deleted in one step with no spreadsheet
 * impact. X1 ROUTING, in this file's header, says why.
 *
 * For X1, the call pattern is as in example E: pass the token mint as
 * `tokenAddress`, which shows in the cell what is priced, and the pool
 * address as the third argument, as text, a cell or `[[poolAddress, 0]]`. The fetcher
 * uses the pool address to query `/v1/pools/{poolAddress}`.
 *
 * The answer is kept under what was asked: the provider, the chain, the
 * pool, or the token when no pool is named, and the cell's cache seconds.
 * So cells that ask the same of the same source, for the same time, share
 * an answer, and a cell never gets one kept for longer than its seconds.
 *
 * @param {string} blockchain - Chain identifier (e.g. "pulse", "ether", "bsc", "x1")
 * @param {string} tokenAddress - Token contract address, or on X1 the token's mint, which shows in the cell what is priced; the script sends it to x1.ninja in place of a pool only when the cell names none
 * @param {string|Array<Array<string>>} [poolAddresses=[]] - Optional: a pool's address, as text or a cell, or [[poolAddress, unused]]
 *                                 Use when you want price from specific pool
 * @param {number} [cacheSeconds=DEXTOOLS_CONFIG.CACHE_SECONDS] - The seconds to keep the answer, a whole number from 1 to 21600; the config's when absent or empty
 * @return {number|string} The price in USD; 0 for no data, which keeps a sheet's sums working; or a message: busy, the daily quota's, the API error's, the one on cache seconds, or the one of a copy pasted without the build
 */
function dexToolsGetTokenPrice(
  blockchain,
  tokenAddress,
  poolAddresses = [],
  cacheSeconds,
) {
  const seconds = cacheSecondsOf(cacheSeconds);
  if (typeof seconds === "string") return seconds;
  if (typeof ADDRESS_CHECKS === "undefined") return CURRENT_UNBUILT_MESSAGE;
  const isX1 = String(blockchain ?? "").toLowerCase() === "x1";
  const pool = poolNamed(poolAddresses);
  const address = ADDRESS_CHECKS.canonicalAddress(pool ?? tokenAddress);
  const isPool = pool !== null;
  const provider = isX1 ? "x1" : "dt";
  const cacheKey = `${provider}_price_${blockchain}_${address}_${isPool ? "pool" : "token"}_${seconds}s`;

  const cached = CACHE.get(cacheKey);
  if (cached) return Number(cached);

  const price = withRateLimitProtection(() =>
    isX1
      ? fetchX1NinjaPrice(address)
      : fetchDexToolsPrice(blockchain, address, isPool),
  );

  if (typeof price === "number" && price > 0) {
    CACHE.put(cacheKey, price.toString(), seconds);
  }

  return price;
}

/**
 * Gets the Fully Diluted Value (FDV / fully diluted market cap) in USD.
 *
 * Routes by `blockchain`:
 *   - `"x1"`  → x1.ninja `/v1/pools/{poolAddress}` — returns the
 *               pool's `fdv`. The pool address must be supplied via
 *               the third argument (`poolAddresses`), as in example F.
 *               x1.ninja reports `fdv: 0` for pools whose base token
 *               is the chain-native (Wrapped XNT).
 *   - other   → DexTools `/token/.../info` (FDV is per-token, not per-pool)
 *
 * The answer is kept under what was asked: the provider, the chain, on X1
 * the pool, or the token when no pool is named, elsewhere the token,
 * whatever pool the cell names, and the cell's cache seconds.
 *
 * Design note: The X1 branch is folded into this function so
 * spreadsheet formulas stay uniform across chains — only the chain
 * slug changes. X1 ROUTING, in this file's header, says why.
 *
 * @param {string} blockchain - Chain identifier (e.g. "pulse", "ether", "x1")
 * @param {string} tokenAddress - Token contract address, or on X1 the token's mint, which shows in the cell what is priced; the script sends it to x1.ninja in place of a pool only when the cell names none
 * @param {string|Array<Array<string>>} [poolAddresses=[]] - Optional: a pool's address, as text or a cell, or [[poolAddress, unused]].
 *                                 Required for X1 (x1.ninja keys on
 *                                 pool address). Ignored by the
 *                                 DexTools path (FDV is per-token).
 * @param {number} [cacheSeconds=DEXTOOLS_CONFIG.CACHE_SECONDS] - The seconds to keep the answer, a whole number from 1 to 21600; the config's when absent or empty
 * @return {number|string} The FDV in USD; 0 for no data, which keeps a sheet's sums working; or a message: busy, the daily quota's, the API error's, the one on cache seconds, or the one of a copy pasted without the build
 */
function dexToolsGetTokenFDV(
  blockchain,
  tokenAddress,
  poolAddresses = [],
  cacheSeconds,
) {
  const seconds = cacheSecondsOf(cacheSeconds);
  if (typeof seconds === "string") return seconds;
  if (typeof ADDRESS_CHECKS === "undefined") return CURRENT_UNBUILT_MESSAGE;
  const isX1 = String(blockchain ?? "").toLowerCase() === "x1";
  // x1.ninja is asked for a pool's FDV; DexTools, for a token's, whatever pool
  // the cell names.
  const pool = isX1 ? poolNamed(poolAddresses) : null;
  const address = ADDRESS_CHECKS.canonicalAddress(pool ?? tokenAddress);
  const isPool = pool !== null;
  const provider = isX1 ? "x1" : "dt";
  const cacheKey = `${provider}_fdv_${blockchain}_${address}_${isPool ? "pool" : "token"}_${seconds}s`;

  const cached = CACHE.get(cacheKey);
  if (cached) return Number(cached);

  const fdv = withRateLimitProtection(() => {
    if (isX1) {
      return fetchX1NinjaFDV(address);
    }
    return dexToolsFdvOf(fetchDexToolsTokenInfo(blockchain, address));
  });

  if (typeof fdv === "number" && fdv > 0) {
    CACHE.put(cacheKey, fdv.toString(), seconds);
  }

  return fdv;
}

/**
 * The FDV a DexTools answer of a token's facts holds, from the first of
 * the fields it may be in, for dexToolsGetTokenFDV and
 * getTokenCurrentFDV alike; the busy message that stands in for the
 * facts when DexTools refused the request as one too many is passed on.
 *
 * @param {?Object|string} info - The facts, or the busy message (`fetchDexToolsTokenInfo`)
 * @return {number|string} The FDV, 0 when no field holds one, or the busy message
 */
function dexToolsFdvOf(info) {
  if (typeof info === "string") return info;
  return (
    info?.fdv ??
    info?.fullyDilutedValue ??
    info?.fdvUsd ??
    info?.metrics?.fdv ??
    0
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   SEA CREATURE SIZE
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * The sea creature sizes, smallest first: each one's name, and the share
 * of a token's fully diluted total a holding must be below to have it. A
 * share of 1 or more has `SEA_CREATURE_OCEAN`.
 *
 * @type {Array<{below: number, size: string}>}
 */
const SEA_CREATURE_SIZES = Object.freeze([
  { below: 0.00000001, size: "🐚 Silent Shell" },
  { below: 0.0000001, size: "🦐 Shy Shrimp" },
  { below: 0.000001, size: "🦀 Cool Crab" },
  { below: 0.00001, size: "🐢 Tinkering Turtle" },
  { below: 0.0001, size: "🦑 Swifty Squid" },
  { below: 0.001, size: "🐬 Dabbing Dolphin" },
  { below: 0.01, size: "🦈 Super Shark" },
  { below: 0.1, size: "🐋 Winning Whale" },
  { below: 1, size: "🔱 Prosperous Poseidon" },
]);

/** The sea creature size of a share of 1 or more. */
const SEA_CREATURE_OCEAN = "🌊 Wide Ocean";

/**
 * The sea creature size of a holding, from the share of a token's fully
 * diluted total that the holding is. An empty cell counts as 0.
 *
 * @param {number} fractionalOwnershipOfFullyDilutedTotal - The holding as a fraction of the token's fully diluted total, such as 0.0005 for 0.05%
 * @return {string} The size, such as "🐬 Dabbing Dolphin", or a message when the argument is not a number
 * @customfunction
 */
function getSeaCreatureSize(fractionalOwnershipOfFullyDilutedTotal) {
  const fraction =
    fractionalOwnershipOfFullyDilutedTotal === ""
      ? 0
      : fractionalOwnershipOfFullyDilutedTotal;
  if (typeof fraction !== "number" || Number.isNaN(fraction)) {
    return `The fractional ownership must be a number, not ${JSON.stringify(fraction)}`;
  }
  const found = SEA_CREATURE_SIZES.find((entry) => fraction < entry.below);
  return found === undefined ? SEA_CREATURE_OCEAN : found.size;
}

/* ─────────────────────────────────────────────────────────────────────────────
   INTERNAL – RATE LIMITING CORE (WITH GRACEFUL TIMEOUT HANDLING)
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Wraps any API-calling function with global rate limit protection,
 * waiting up to LOCK_WAIT_MS for the script lock
 * (`withRateLimitProtectionWithin`).
 *
 * @param {Function} callback - The function that makes the actual API request
 * @return {*} Result of callback, or descriptive string on timeout/failure
 */
function withRateLimitProtection(callback) {
  return withRateLimitProtectionWithin(DEXTOOLS_CONFIG.LOCK_WAIT_MS, callback);
}

/**
 * Wraps any API-calling function with global rate limit protection,
 * waiting for the script lock no longer than the time given.
 * Uses script-wide lock + persistent last-call timestamp.
 * Returns a clear string message on lock timeout. While the script keeps
 * Apps Script's refusal for its daily quota, it sends no request and
 * returns the quota's message; a refusal for the quota it is handed is
 * kept for `DEXTOOLS_QUOTA_PAUSE_SECONDS`, for every cell.
 *
 * @param {number} lockWaitMs - The longest wait for the script lock, in milliseconds
 * @param {Function} callback - The function that makes the actual API request
 * @return {*} Result of callback, or descriptive string on timeout/failure
 */
function withRateLimitProtectionWithin(lockWaitMs, callback) {
  if (CACHE.get(DEXTOOLS_QUOTA_CACHE_KEY) !== null) {
    console.warn(
      "The script keeps Apps Script's refusal for its daily quota, so no request is sent",
    );
    return dexToolsQuotaMessage();
  }

  const lock = LockService.getScriptLock();

  const acquired = lock.tryLock(lockWaitMs);

  if (!acquired) {
    console.warn(
      "Rate limit lock timeout after " +
        lockWaitMs / 1000 +
        "s – another execution is holding it",
    );
    return dexToolsBusyMessage(); // Visible in cell
  }

  try {
    const lastStr = props.getProperty("lastDexToolsCall");
    const lastMs = lastStr ? parseInt(lastStr, 10) : 0;
    const nowMs = Date.now();

    const waitedMs = nowMs - lastMs;

    if (waitedMs < MILLISECONDS_BETWEEN_CALLS) {
      const sleepMs = MILLISECONDS_BETWEEN_CALLS - waitedMs;
      console.log(`Enforcing rate limit: sleeping ${sleepMs} ms`);
      Utilities.sleep(sleepMs);
    }

    try {
      return callback();
    } finally {
      props.setProperty("lastDexToolsCall", Date.now().toString());
    }
  } catch (err) {
    if (String(err?.message).includes(DEXTOOLS_QUOTA_REFUSAL)) {
      CACHE.put(DEXTOOLS_QUOTA_CACHE_KEY, "1", DEXTOOLS_QUOTA_PAUSE_SECONDS);
      console.error(
        `Apps Script's daily quota of requests is used up, so the script sends no request for ${DEXTOOLS_QUOTA_PAUSE_SECONDS / 60} minutes:`,
        err,
      );
      return dexToolsQuotaMessage();
    }
    console.error("Rate limit protection error:", err);
    return "⚠️ API error – check logs";
  } finally {
    lock.releaseLock();
  }
}

/* ─────────────────────────────────────────────────────────────────────────────
   INTERNAL – LOW-LEVEL API CALLS
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Fetches price from DexTools (token or pool endpoint).
 *
 * @param {string} blockchain
 * @param {string} address - token or pool address, in its canonical form; the request names an EVM address in lower case
 * @param {boolean} isPool
 * @return {number|string} The price, 0 for no data, or the busy message when DexTools refuses the request as one too many (429)
 */
function fetchDexToolsPrice(blockchain, address, isPool) {
  const segment = isPool ? "pool" : "token";
  const url = `${BASE_URL}/${segment}/${blockchain}/${ADDRESS_CHECKS.requestAddress(address)}/price`;

  console.log(`[PRICE] Fetching: ${url}`);

  try {
    const response = UrlFetchApp.fetch(url, getOptions());
    const code = response.getResponseCode();
    console.log(`[PRICE] HTTP: ${code}`);

    if (code >= 500) throw new Error(`DexTools failed with HTTP ${code}`);
    if (code === 429) {
      console.warn(
        `[PRICE] HTTP 429: DexTools refused the request as one too many`,
      );
      return dexToolsBusyMessage();
    }
    if (code !== 200) {
      console.error(
        `[PRICE] HTTP Error ${code}: ${response.getContentText().substring(0, 300)}`,
      );
      return 0;
    }

    const json = JSON.parse(response.getContentText());
    console.log(`[PRICE] Data keys: ${Object.keys(json?.data ?? {})}`);

    const price = json?.data?.price ?? json?.data?.priceUsd ?? json?.price ?? 0;
    console.log(`[PRICE] Parsed value: ${price}`);
    return Number(price);
  } catch (err) {
    console.error(`[PRICE] Exception: ${err.message}`);
    throw err;
  }
}

/**
 * Fetches token info object (contains FDV and more).
 *
 * @param {string} blockchain
 * @param {string} tokenAddress - The token's address, in its canonical form; the request names an EVM address in lower case
 * @return {Object|string} The data object, {} for no data, or the busy message when DexTools refuses the request as one too many (429)
 */
function fetchDexToolsTokenInfo(blockchain, tokenAddress) {
  const url = `${BASE_URL}/token/${blockchain}/${ADDRESS_CHECKS.requestAddress(tokenAddress)}/info`;

  console.log(`[INFO] Fetching: ${url}`);

  try {
    const response = UrlFetchApp.fetch(url, getOptions());
    const code = response.getResponseCode();
    console.log(`[INFO] HTTP: ${code}`);

    if (code >= 500) throw new Error(`DexTools failed with HTTP ${code}`);
    if (code === 429) {
      console.warn(
        `[INFO] HTTP 429: DexTools refused the request as one too many`,
      );
      return dexToolsBusyMessage();
    }
    if (code !== 200) {
      console.error(
        `[INFO] HTTP Error ${code}: ${response.getContentText().substring(0, 300)}`,
      );
      return {};
    }

    const json = JSON.parse(response.getContentText());
    console.log(`[INFO] Data keys: ${Object.keys(json?.data ?? {})}`);

    return json?.data ?? {};
  } catch (err) {
    console.error(`[INFO] Exception: ${err.message}`);
    throw err;
  }
}

/**
 * Returns standardized fetch options for DexTools API.
 *
 * @return {Object} UrlFetchApp options
 */
function getOptions() {
  return {
    method: "GET",
    headers: {
      "X-API-Key": DEXTOOLS_CONFIG.API_KEY,
      Accept: "application/json",
    },
    muteHttpExceptions: true,
  };
}

/**
 * Fetches current USD price for an X1 pool from the x1.ninja API.
 *
 * Endpoint: GET /v1/pools/{poolAddress}   (free tier)
 * Returns the pool's current `priceUsd` field.
 *
 * Pool-spec required: pass the pool address via the public function's
 * third argument (the `poolAddresses` slot, as in example E). x1.ninja
 * does not let free-tier callers resolve token-mint → pool, so the
 * caller must know which pool to query.
 *
 * @param {string} poolAddress - Pool/pair address on X1 (e.g. an XDEX LP)
 * @return {number|string} The price in USD, 0 for no data, or the busy message when x1.ninja refuses the request as one too many (429)
 */
function fetchX1NinjaPrice(poolAddress) {
  const url = `${X1_BASE_URL}/pools/${poolAddress}`;
  console.log(`[X1 PRICE] Fetching: ${url}`);

  try {
    const response = UrlFetchApp.fetch(url, getX1Options());
    const code = response.getResponseCode();
    console.log(`[X1 PRICE] HTTP: ${code}`);

    if (code >= 500) throw new Error(`x1.ninja failed with HTTP ${code}`);
    if (code === 429) {
      console.warn(
        `[X1 PRICE] HTTP 429: x1.ninja refused the request as one too many`,
      );
      return dexToolsBusyMessage();
    }
    if (code !== 200) {
      console.error(
        `[X1 PRICE] HTTP Error ${code}: ${response.getContentText().substring(0, 300)}`,
      );
      return 0;
    }

    const json = JSON.parse(response.getContentText());
    const priceUsd = Number(json?.pool?.priceUsd);
    const price = Number.isFinite(priceUsd) ? priceUsd : 0;
    console.log(`[X1 PRICE] Pool ${json?.pool?.address}: priceUsd=${price}`);
    return price;
  } catch (err) {
    console.error(`[X1 PRICE] Exception: ${err.message}`);
    throw err;
  }
}

/**
 * Fetches Fully Diluted Value (FDV) in USD for an X1 pool from the
 * x1.ninja API. Same endpoint and auth as fetchX1NinjaPrice — these
 * functions differ only in which field is parsed out (`pool.fdv` vs
 * `pool.priceUsd`).
 *
 * Endpoint: GET /v1/pools/{poolAddress}   (free tier)
 *
 * Caveat: x1.ninja reports `fdv: 0` for pools whose base token is the
 * native/wrapped XNT mint (the concept doesn't map cleanly to a
 * chain-native token). The function returns 0 in that case,
 * consistent with the 0-on-no-data convention used throughout this
 * file.
 *
 * @param {string} poolAddress - Pool/pair address on X1
 * @return {number|string} The FDV in USD, 0 for no data, or the busy message when x1.ninja refuses the request as one too many (429)
 */
function fetchX1NinjaFDV(poolAddress) {
  const url = `${X1_BASE_URL}/pools/${poolAddress}`;
  console.log(`[X1 FDV] Fetching: ${url}`);

  try {
    const response = UrlFetchApp.fetch(url, getX1Options());
    const code = response.getResponseCode();
    console.log(`[X1 FDV] HTTP: ${code}`);

    if (code >= 500) throw new Error(`x1.ninja failed with HTTP ${code}`);
    if (code === 429) {
      console.warn(
        `[X1 FDV] HTTP 429: x1.ninja refused the request as one too many`,
      );
      return dexToolsBusyMessage();
    }
    if (code !== 200) {
      console.error(
        `[X1 FDV] HTTP Error ${code}: ${response.getContentText().substring(0, 300)}`,
      );
      return 0;
    }

    const json = JSON.parse(response.getContentText());
    const fdvUsd = Number(json?.pool?.fdv);
    const fdv = Number.isFinite(fdvUsd) ? fdvUsd : 0;
    console.log(`[X1 FDV] Pool ${json?.pool?.address}: fdv=${fdv}`);
    return fdv;
  } catch (err) {
    console.error(`[X1 FDV] Exception: ${err.message}`);
    throw err;
  }
}

/**
 * Returns standardized fetch options for the x1.ninja API (Bearer token auth).
 *
 * @return {Object} UrlFetchApp options
 */
function getX1Options() {
  return {
    method: "GET",
    headers: {
      Authorization: `Bearer ${X1_CONFIG.API_KEY}`,
      Accept: "application/json",
    },
    muteHttpExceptions: true,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
   TESTING & DEBUGGING – WITH VERBOSE MODE
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Runs each DexTools function on a set of known tokens and pools, and
 * logs what each gives: run it from the script editor to check the
 * script's api key, its calls and its cache.
 *
 * @param {boolean} verbose - When true, also logs, for each case, its start,
 *                            the time, the lock it is about to take, the
 *                            result's type and numeric value, and its end.
 *                            Default: false (each case's result and
 *                            status, and the summary)
 */
function testDexToolsFunctions(verbose = false) {
  console.log("=== DexTools Full Test Started ===");
  console.log(
    `Plan: ${DEXTOOLS_CONFIG.SUBSCRIPTION_PLAN} | Delay: ${DEXTOOLS_CONFIG.MIN_SECONDS_BETWEEN_CALLS}s | Cache: ${DEXTOOLS_CONFIG.CACHE_SECONDS}s | Verbose mode: ${verbose}`,
  );

  const testCases = [
    {
      name: "Pulse token price",
      fn: () =>
        dexToolsGetTokenPrice(
          "pulse",
          "0xF84b84dAAce6Ac00DbBAed26CA32Ff3570Aaf66C",
        ),
    },
    {
      name: "Pulse token FDV",
      fn: () =>
        dexToolsGetTokenFDV(
          "pulse",
          "0xF84b84dAAce6Ac00DbBAed26CA32Ff3570Aaf66C",
        ),
    },
    {
      name: "USDC (Ethereum) price – expected ~1.00 USD (stablecoin)",
      fn: () =>
        dexToolsGetTokenPrice(
          "ether",
          "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        ),
    },
    {
      name: "USDC (Ethereum) FDV – expected very large number (billions)",
      fn: () =>
        dexToolsGetTokenFDV(
          "ether",
          "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        ),
    },
    {
      name: "HEX (Ethereum) price with specific LP (> $1M pool)",
      fn: () =>
        dexToolsGetTokenPrice(
          "ether",
          "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
          [["0x69D91B94f0AaF8e8A2586909fA77A5c2c89818d5", 0]],
        ),
    },
    {
      name: "X1 wXNT (wrapped XNT) price via x1.ninja – wXNT/USDC.X pool",
      fn: () =>
        dexToolsGetTokenPrice(
          "x1",
          "So11111111111111111111111111111111111111112",
          [["CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 0]],
        ),
    },
    {
      name: "X1 XENCAT (burn) FDV via x1.ninja – XENCAT/wXNT pool",
      fn: () =>
        dexToolsGetTokenFDV(
          "x1",
          "DQ6sApYPMJ8LwpvyUjthL7amykNBJ3fx5jZi2koN7vHb",
          [["6oTV8xMRP6w592xK79Untuq8vqCttFDHZnw3bN5Suxry", 0]],
        ),
    },
  ];

  let passes = 0;
  let fails = 0;

  testCases.forEach((test, i) => {
    console.log(`\nTest #${i + 1}: ${test.name}`);

    if (verbose) {
      console.log("[VERBOSE] Starting execution of this test case...");
      console.log("[VERBOSE] Current timestamp:", new Date().toISOString());
      console.log("[VERBOSE] Attempting to acquire script lock...");
    }

    const result = test.fn();

    console.log("→ Result:", result);

    const isNumber = typeof result === "number";
    const isPass = isNumber && result > 0;
    console.log("→ Status:", isPass ? "PASS" : "FAIL");

    // Diagnostic when numeric zero is returned
    if (isNumber && result === 0) {
      console.log(
        "→ Possible causes: DexTools has no data for it, or refused the request with a status below 500 other than 429",
      );
      console.log(
        "→ Note: 0 is returned intentionally so spreadsheet math still works.",
      );
      console.log("→ You can manually replace 0 with a known value if needed.");
    }

    // Extra verbose information
    if (verbose) {
      console.log("[VERBOSE] Result type:", typeof result);
      if (isNumber) {
        console.log("[VERBOSE] Numeric value:", result);
      }
      console.log("[VERBOSE] Finished this test case");
    }

    if (isPass) passes++;
    else fails++;
  });

  const total = passes + fails;
  const rate = total > 0 ? ((passes / total) * 100).toFixed(2) : "0.00";

  console.log("\n=== TEST SUMMARY ===");
  console.log(`Total tests: ${total}`);
  console.log(`Passed: ${passes} | Failed: ${fails}`);
  console.log(`Pass rate: ${rate}%`);
  console.log("=== Test Finished ===\n");
}

/**
 * Quick convenience function to run the full test in verbose mode
 * (shows maximum logging detail for debugging)
 */
function testDexToolsVerbose() {
  testDexToolsFunctions(true);
}
