/**
 * crypto-price-fetchers-current.gs: a token's current price and fully
 * diluted value (FDV) in USD, from the price services in the owner's order
 * of priority for current values: getTokenCurrentPrice and
 * getTokenCurrentFDV, whose help is in crypto-price-fetchers.gs's header.
 *
 * Part of the crypto-price-fetchers repo's current-price script. The
 * repo's build step joins this file with crypto-price-fetchers.gs, whose
 * cache, cache seconds, script lock, DexTools and x1.ninja requests and
 * handling of Apps Script's daily quota it uses, into the one file pasted
 * into a spreadsheet's project in Apps Script.
 *
 * How:
 *
 * - The cell's token is an EVM address, in any letter case, which the
 *   script puts in EIP-55's case the moment it reads it and holds only so,
 *   asking a service for it in lower case; an SVM address, as written; or
 *   the symbol of a token in the
 *   repo's token list, `supported-tokens.json`, which the build step, and
 *   the Node version, lay over `CURRENT_CONFIG` with the order of priority
 *   and the keys; anything else gets a message, and no service is asked
 *   (`currentTarget`). The addresses are checked by `ADDRESS_CHECKS`, the
 *   repo's `lib/address-styles.js`, which uses the modules of ethers 5
 *   and `@solana/addresses`: the build step compiles it into a part of the
 *   built file, and the runner hands it to the Node version; a copy pasted
 *   without the build has none, and says so in the cell.
 * - The services are asked in the order of priority for current values
 *   (`CURRENT_CONFIG.PRIORITY`), after x1.ninja on X1 when the cell names
 *   a pool; a service that cannot price what the cell names is passed over
 *   (`CURRENT_SOURCES`): DexTools prices an address on any chain but X1;
 *   DEX Screener and Moralis an address on a chain of `CURRENT_CHAINS`;
 *   CoinGecko such an address, or the CoinGecko id the token list's entry
 *   gives; and CoinPaprika the CoinPaprika id the entry gives. Moralis is
 *   asked only with a key.
 * - Each request goes through crypto-price-fetchers.gs's script lock and
 *   spacing, as DexTools' own requests do, so the script sends one request
 *   at a time, MIN_SECONDS_BETWEEN_CALLS after the last, whichever service
 *   it asks and whichever cell asks it; a call waits for the lock, for all
 *   its requests together, no longer than DEXTOOLS_CONFIG.LOCK_WAIT_MS
 *   (`underScriptLock`).
 * - The first number above 0 is kept for the cell's seconds and given. A
 *   service that has no data passes the cell to the next: DexTools and
 *   x1.ninja count an answer with a status below 500 other than 200 and
 *   429 as no data, as dexToolsGetTokenPrice does, and the other services
 *   an answer of 400 or 404 (`currentJson`). Apps Script's refusal for its
 *   daily quota stops the call with the quota's message; else, when no
 *   service gave a number, one kept busy by the lock, or refused as one too
 *   many (429), gives the busy message, and one that failed otherwise
 *   `⚠️ API error – check logs`; else 0.
 * - No service is started once the call has used `CURRENT_CALL_BUDGET_MS`;
 *   the call then gives the busy message when no service gave a number.
 *
 * @see https://github.com/nottoseethesun/crypto-price-fetchers
 */

// Given by the build step's part of the address checks, lib/address-styles.js
// compiled with the modules of ethers 5 and @solana/addresses, or, under
// Node, by the runner:
/* global ADDRESS_CHECKS */

// Declared in crypto-price-fetchers.gs, in the same project:
/* global CACHE, DEXTOOLS_CONFIG, cacheSecondsOf, poolNamed, withRateLimitProtectionWithin, fetchDexToolsPrice, fetchDexToolsTokenInfo, dexToolsFdvOf, fetchX1NinjaPrice, fetchX1NinjaFDV, dexToolsBusyMessage, dexToolsQuotaMessage, DEXTOOLS_BUSY_MESSAGES, DEXTOOLS_QUOTA_MESSAGES */

/**
 * What the build step, and the Node version, lay over this object: the
 * order of priority for current values, the keys of the services that
 * take one, and the repo's token list. As committed, it holds the order
 * the top config-example.json ships (`priceServices.current`, to which a
 * test holds it), no key, and no token.
 *
 * @typedef {Object} CurrentConfig
 * @property {Array<string>} PRIORITY            The services, by name, highest priority first
 * @property {string} COINGECKO_API_KEY          CoinGecko's key; empty for none
 * @property {string} COINGECKO_API_KEY_TYPE     Its type: "demo" or "paid"
 * @property {string} MORALIS_API_KEY            Moralis's key; empty for none, when Moralis is not asked
 * @property {string} COINPAPRIKA_API_KEY        CoinPaprika's key, for its paid server; empty for its free one
 * @property {Object<string, Object>} SUPPORTED_TOKENS The token list's tokens, by lowercase symbol
 */
const CURRENT_CONFIG = {
  PRIORITY: ["dextools", "dexscreener", "coingecko", "moralis", "coinpaprika"],
  COINGECKO_API_KEY: "",
  COINGECKO_API_KEY_TYPE: "demo",
  MORALIS_API_KEY: "",
  COINPAPRIKA_API_KEY: "",
  SUPPORTED_TOKENS: {},
};

/** The roots of the apis this file asks, but DexTools' and x1.ninja's. Not a setting. */
const CURRENT_APIS = Object.freeze({
  DEXSCREENER: "https://api.dexscreener.com",
  COINGECKO: "https://api.coingecko.com/api/v3",
  COINGECKO_PRO: "https://pro-api.coingecko.com/api/v3",
  MORALIS_EVM: "https://deep-index.moralis.io/api/v2.2",
  MORALIS_SOLANA: "https://solana-gateway.moralis.io",
  COINPAPRIKA: "https://api.coinpaprika.com/v1",
  COINPAPRIKA_PRO: "https://api-pro.coinpaprika.com/v1",
});

/** The header the script sends each type of CoinGecko key in. Not a setting. */
const CURRENT_COINGECKO_HEADERS = Object.freeze({
  demo: "x-cg-demo-api-key",
  paid: "x-cg-pro-api-key",
});

/**
 * The chains asked of other services than DexTools, by the name DexTools
 * gives them, the cell's first argument: each one's id in DEX Screener's
 * urls, its platform in CoinGecko's, its chain in Moralis's, and its
 * network as the token list names a token's chain
 * (`geckoterminal_network`). On a chain not here, DexTools, and the
 * services that price a symbol by its id, are asked. Not a setting.
 */
const CURRENT_CHAINS = Object.freeze({
  ether: Object.freeze({
    dexscreener: "ethereum",
    coingecko: "ethereum",
    moralis: "0x1",
    geckoterminal: "eth",
  }),
  pulse: Object.freeze({
    dexscreener: "pulsechain",
    coingecko: "pulsechain",
    moralis: "0x171",
    geckoterminal: "pulsechain",
  }),
  bsc: Object.freeze({
    dexscreener: "bsc",
    coingecko: "binance-smart-chain",
    moralis: "0x38",
    geckoterminal: "bsc",
  }),
  base: Object.freeze({
    dexscreener: "base",
    coingecko: "base",
    moralis: "0x2105",
    geckoterminal: "base",
  }),
  polygon: Object.freeze({
    dexscreener: "polygon",
    coingecko: "polygon-pos",
    moralis: "0x89",
    geckoterminal: "polygon_pos",
  }),
  arbitrum: Object.freeze({
    dexscreener: "arbitrum",
    coingecko: "arbitrum-one",
    moralis: "0xa4b1",
    geckoterminal: "arbitrum",
  }),
  avalanche: Object.freeze({
    dexscreener: "avalanche",
    coingecko: "avalanche",
    moralis: "0xa86a",
    geckoterminal: "avax",
  }),
  optimism: Object.freeze({
    dexscreener: "optimism",
    coingecko: "optimistic-ethereum",
    moralis: "0xa",
    geckoterminal: "optimism",
  }),
  solana: Object.freeze({
    dexscreener: "solana",
    coingecko: "solana",
    moralis: "solana",
    geckoterminal: "solana",
  }),
  x1: Object.freeze({
    dexscreener: null,
    coingecko: null,
    moralis: null,
    geckoterminal: "x1-network",
  }),
});

/** What a cell shows in a copy pasted without the build step, which has no address checks. */
const CURRENT_UNBUILT_MESSAGE =
  "The address checks come with the build: paste the file npm run build apps-script gives";

/** How long a call may use before it starts no other service, in milliseconds. Not a setting. */
const CURRENT_CALL_BUDGET_MS = 15000;

/**
 * Gives a token's current price in USD, from the first price service, in
 * the order of priority for current values, that gives one. The help, in
 * crypto-price-fetchers.gs's header, says what each argument takes.
 *
 * @param {string} blockchain - The chain, as DexTools names it, such as "pulse", or "x1"
 * @param {string} token - The token's EVM or SVM address, or the symbol of a token in the token list, such as "btc"
 * @param {string|Array<Array<string>>} [poolAddresses=[]] - A pool's address, as text, a cell, or [[poolAddress, unused]]
 * @param {number} [cacheSeconds] - The seconds to keep the answer, a whole number from 1 to 21600
 * @return {number|string} The price in USD, 0 when no service has data, or a message
 */
function getTokenCurrentPrice(
  blockchain,
  token,
  poolAddresses = [],
  cacheSeconds,
) {
  return currentValue("price", blockchain, token, poolAddresses, cacheSeconds);
}

/**
 * Gives a token's current fully diluted value (FDV) in USD, from the first
 * price service, in the order of priority for current values, that gives
 * one.
 *
 * @param {string} blockchain - The chain, as DexTools names it, such as "pulse", or "x1"
 * @param {string} token - The token's EVM or SVM address, or the symbol of a token in the token list, such as "btc"
 * @param {string|Array<Array<string>>} [poolAddresses=[]] - A pool's address, as text, a cell, or [[poolAddress, unused]]; DEX Screener reads it, and x1.ninja on X1
 * @param {number} [cacheSeconds] - The seconds to keep the answer, a whole number from 1 to 21600
 * @return {number|string} The FDV in USD, 0 when no service has data, or a message
 */
function getTokenCurrentFDV(
  blockchain,
  token,
  poolAddresses = [],
  cacheSeconds,
) {
  return currentValue("fdv", blockchain, token, poolAddresses, cacheSeconds);
}

/**
 * A current value from the services in order (`currentOrder`).
 *
 * @param {string} kind - "price" or "fdv"
 * @param {string} blockchain - The chain
 * @param {string} token - The token
 * @param {string|Array<Array<string>>} poolAddresses - The pool, if any
 * @param {number} cacheSeconds - The cell's seconds, if any
 * @return {number|string} The value, 0, or a message
 */
function currentValue(kind, blockchain, token, poolAddresses, cacheSeconds) {
  if (typeof ADDRESS_CHECKS === "undefined") return CURRENT_UNBUILT_MESSAGE;
  const seconds = cacheSecondsOf(cacheSeconds);
  if (typeof seconds === "string") return seconds;
  const target = currentTarget(blockchain, token, poolAddresses);
  if (typeof target === "string") return target;
  const named = target.address ?? target.symbol;
  const cacheKey = `cur_${kind}_${target.chain}_${named}_${target.pool ?? "token"}_${seconds}s`;
  const cached = CACHE.get(cacheKey);
  if (cached) return Number(cached);
  const call = { startedMs: Date.now() };
  let failure = null;
  for (const source of currentOrder(target)) {
    if (Date.now() - call.startedMs > CURRENT_CALL_BUDGET_MS) {
      failure = worseFailure(failure, "busy");
      break;
    }
    console.log(`[CURRENT] Asking ${source.name} for the ${kind} of ${named}`);
    const answer = source.ask(kind, target, call);
    if ("value" in answer) {
      CACHE.put(cacheKey, String(answer.value), seconds);
      return answer.value;
    }
    if (answer.failure === "quota") return dexToolsQuotaMessage();
    if ("failure" in answer) failure = worseFailure(failure, answer.failure);
  }
  if (failure === "busy") return dexToolsBusyMessage();
  return failure === "error" ? "⚠️ API error – check logs" : 0;
}

/**
 * The worse of two failures: busy, which asking again soon may mend, over
 * an error.
 *
 * @param {?string} failure - The worst so far, or null
 * @param {string} next - The next: "busy" or "error"
 * @return {string} The worse
 */
function worseFailure(failure, next) {
  return failure === "busy" || next === "busy" ? "busy" : next;
}

/**
 * What a cell names, read: the chain, its ids at the services, the
 * token's address or symbol, the pool, and the token list's entry for the
 * token; or the message for a token that is neither an address nor a
 * symbol the list names. A symbol's entry gives its address and chain,
 * when it has an address, so the chain argument is then not read.
 *
 * @param {string} blockchain - The chain
 * @param {string} token - The token
 * @param {string|Array<Array<string>>} poolAddresses - The pool, if any
 * @return {Object|string} The target, or the message
 */
function currentTarget(blockchain, token, poolAddresses) {
  const text = String(token ?? "").trim();
  const named = poolNamed(poolAddresses);
  const pool = named === null ? null : ADDRESS_CHECKS.canonicalAddress(named);
  const given = String(blockchain ?? "").toLowerCase();
  if (ADDRESS_CHECKS.isEvmAddress(text) || ADDRESS_CHECKS.isSvmAddress(text)) {
    const address = ADDRESS_CHECKS.canonicalAddress(text);
    const entry = entryOfContract(address, given);
    return targetOn(given, address, null, pool, entry);
  }
  const symbol = text.toLowerCase();
  const tokens = CURRENT_CONFIG.SUPPORTED_TOKENS;
  if (!Object.hasOwn(tokens, symbol)) {
    return `Unknown token "${text.slice(0, 60)}": give the token's EVM or SVM address, or the symbol of a token in the repo's supported-tokens.json, such as "btc"`;
  }
  const entry = tokens[symbol];
  if (typeof entry.contract !== "string") {
    return targetOn(given, null, symbol, pool, entry);
  }
  const chain = Object.keys(CURRENT_CHAINS).find(
    (name) =>
      CURRENT_CHAINS[name].geckoterminal === entry.geckoterminal_network,
  );
  const address = ADDRESS_CHECKS.canonicalAddress(entry.contract);
  return targetOn(chain ?? "", address, symbol, pool, entry);
}

/**
 * A target on a chain.
 *
 * @param {string} chain - The chain, as DexTools names it
 * @param {?string} address - The token's address, in its canonical form, or null
 * @param {?string} symbol - The token's symbol in the token list, or null
 * @param {?string} pool - The pool, in its canonical form when it is an address, or null
 * @param {?Object} entry - The token list's entry, or null
 * @return {Object} The target
 */
function targetOn(chain, address, symbol, pool, entry) {
  return {
    chain,
    ids: CURRENT_CHAINS[chain] ?? null,
    address,
    symbol,
    pool,
    entry,
  };
}

/**
 * The token list's entry whose contract is an address on a chain, if
 * any, the two compared in their canonical form, and the chain matched by
 * the network the entry names at GeckoTerminal. An address may
 * be on two chains, as on Ethereum and PulseChain, each with an entry of
 * its own, and ids of its own. The list's contracts are held to their
 * schema as the build reads the list, so they are compared, not checked
 * again.
 *
 * @param {string} address - The address, in its canonical form
 * @param {string} chain - The chain the cell names, lowercase
 * @return {?Object} The entry, or null, as for a chain not in CURRENT_CHAINS
 */
function entryOfContract(address, chain) {
  const network = CURRENT_CHAINS[chain]?.geckoterminal ?? null;
  const entry = Object.values(CURRENT_CONFIG.SUPPORTED_TOKENS).find(
    (one) =>
      network !== null &&
      one.geckoterminal_network === network &&
      sameAddress(one.contract, address),
  );
  return entry ?? null;
}

/**
 * The services to ask for a target, in order: on X1 with a pool, x1.ninja
 * first; then those of the order of priority that can price the target.
 *
 * @param {Object} target - The target (`currentTarget`)
 * @return {Array<{name: string, can: function(Object): boolean, ask: function(string, Object, Object): Object}>} The services
 */
function currentOrder(target) {
  const ranked = CURRENT_CONFIG.PRIORITY.filter((name) =>
    Object.hasOwn(CURRENT_SOURCES, name),
  ).map((name) => CURRENT_SOURCES[name]);
  const order =
    target.chain === "x1" && target.pool !== null
      ? [CURRENT_X1_SOURCE, ...ranked]
      : ranked;
  return order.filter((source) => source.can(target));
}

/**
 * Whether a target names a chain the services know by an id of a kind.
 *
 * @param {Object} target - The target
 * @param {string} kind - "dexscreener", "coingecko" or "moralis"
 * @return {boolean} Whether it does, with an address
 */
function hasChainId(target, kind) {
  return target.address !== null && (target.ids?.[kind] ?? null) !== null;
}

/**
 * The price services of the order of priority for current values, by the
 * name it gives them, each with what it can price and how it is asked.
 */
const CURRENT_SOURCES = Object.freeze({
  dextools: Object.freeze({
    name: "DexTools",
    can: (target) =>
      target.address !== null && target.chain !== "" && target.chain !== "x1",
    ask: askDexTools,
  }),
  dexscreener: Object.freeze({
    name: "DEX Screener",
    can: (target) => hasChainId(target, "dexscreener"),
    ask: askDexScreener,
  }),
  coingecko: Object.freeze({
    name: "CoinGecko",
    can: (target) =>
      typeof target.entry?.coingecko_id === "string" ||
      hasChainId(target, "coingecko"),
    ask: askCoinGecko,
  }),
  moralis: Object.freeze({
    name: "Moralis",
    can: (target) =>
      keyOf(CURRENT_CONFIG.MORALIS_API_KEY) !== null &&
      hasChainId(target, "moralis"),
    ask: askMoralis,
  }),
  coinpaprika: Object.freeze({
    name: "CoinPaprika",
    can: (target) => typeof target.entry?.coinpaprika_id === "string",
    ask: askCoinPaprika,
  }),
});

/** x1.ninja, which the chain decides, asked first on X1 for a pool. */
const CURRENT_X1_SOURCE = Object.freeze({
  name: "x1.ninja",
  can: (target) => target.pool !== null,
  ask: askX1Ninja,
});

/**
 * A key set in CURRENT_CONFIG, trimmed, or null for none.
 *
 * @param {*} key - The field's value
 * @return {?string} The key, or null
 */
function keyOf(key) {
  return typeof key === "string" && key.trim() !== "" ? key.trim() : null;
}

/**
 * A service's answer, from a number: the number when it is above 0, else
 * none.
 *
 * @param {*} number - The number, or text that holds one
 * @return {{value: number}|{none: true}} The answer
 */
function answerOf(number) {
  const value = Number(number);
  return Number.isFinite(value) && value > 0 ? { value } : { none: true };
}

/**
 * A service's answer, from what the DexTools script's lock and requests
 * gave (`withRateLimitProtectionWithin`): a number, or a message, read
 * back as the failure it says.
 *
 * @param {number|string} given - What it gave
 * @return {Object} The answer
 */
function answerOfProtected(given) {
  if (typeof given !== "string") return answerOf(given);
  if (Object.values(DEXTOOLS_QUOTA_MESSAGES).includes(given)) {
    return { failure: "quota" };
  }
  const busy = Object.values(DEXTOOLS_BUSY_MESSAGES).includes(given);
  return { failure: busy ? "busy" : "error" };
}

/**
 * Sends a request through crypto-price-fetchers.gs's script lock and
 * spacing (`withRateLimitProtectionWithin`), as DexTools' own requests
 * go: the request waits for the lock only as long as the call has left of
 * DEXTOOLS_CONFIG.LOCK_WAIT_MS, so a call's waits for the lock, all
 * together, last no longer. A message the request or the lock gives in
 * place of an answer, busy for a lock not got in time or for DexTools' or
 * x1.ninja's refusal as one too many (429), the daily quota's, kept or
 * new, or the API error's for a request that threw, is read back as the
 * failure it says.
 *
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @param {function(): (number|string|Object)} request - Sends the request: a number, the busy message DexTools' and x1.ninja's requests give for a 429, or an answer
 * @return {Object} The answer
 */
function underScriptLock(call, request) {
  const leftMs = DEXTOOLS_CONFIG.LOCK_WAIT_MS - (Date.now() - call.startedMs);
  const given = withRateLimitProtectionWithin(Math.max(0, leftMs), request);
  return typeof given === "object" && given !== null
    ? given
    : answerOfProtected(given);
}

/**
 * Asks a url for its json, through the script lock (`underScriptLock`). A
 * key goes only in a header, so the url logged holds none.
 *
 * @param {string} url - The url
 * @param {Object<string, string>} headers - The headers, a key's among them
 * @param {string} label - The service, in the log
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {{json: *}|{none: true}|{failure: string}} The json; none for 400 or 404; or the failure: "quota", "busy" for 429 or no lock in time, or "error"
 */
function currentJson(url, headers, label, call) {
  return underScriptLock(call, () => {
    const response = UrlFetchApp.fetch(url, {
      method: "GET",
      headers: { Accept: "application/json", ...headers },
      muteHttpExceptions: true,
    });
    const code = response.getResponseCode();
    console.log(`[CURRENT] ${label} ${url}: HTTP ${code}`);
    if (code === 400 || code === 404) return { none: true };
    if (code === 429) return { failure: "busy" };
    if (code !== 200) return { failure: "error" };
    return { json: JSON.parse(response.getContentText()) };
  });
}

/**
 * DexTools: a token's price, or a pool's when the cell names one, and a
 * token's FDV, through the DexTools script's lock and spacing.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askDexTools(kind, target, call) {
  return underScriptLock(call, () => {
    if (kind === "price") {
      const named = target.pool ?? target.address;
      const isPool = target.pool !== null;
      return fetchDexToolsPrice(target.chain, named, isPool);
    }
    return dexToolsFdvOf(fetchDexToolsTokenInfo(target.chain, target.address));
  });
}

/**
 * x1.ninja: a pool's price or FDV, through the DexTools script's lock.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askX1Ninja(kind, target, call) {
  return underScriptLock(call, () =>
    kind === "price"
      ? fetchX1NinjaPrice(target.pool)
      : fetchX1NinjaFDV(target.pool),
  );
}

/**
 * DEX Screener, asked without a key: of the pairs that hold the token, or of
 * the pool the cell names, the deepest; its price of the token, worked out
 * from the base's when the token is the quote, or, for the FDV, the FDV of
 * a pair the token is the base of.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askDexScreener(kind, target, call) {
  const chainId = target.ids.dexscreener;
  const url =
    target.pool === null
      ? `${CURRENT_APIS.DEXSCREENER}/tokens/v1/${chainId}/${ADDRESS_CHECKS.requestAddress(target.address)}`
      : `${CURRENT_APIS.DEXSCREENER}/latest/dex/pairs/${chainId}/${ADDRESS_CHECKS.requestAddress(target.pool)}`;
  const got = currentJson(url, {}, "DEX Screener", call);
  if (!("json" in got)) return got;
  const body = got.json;
  const pairs = Array.isArray(body) ? body : (body?.pairs ?? []);
  const isBase = (pair) =>
    sameAddress(pair?.baseToken?.address, target.address);
  const isQuote = (pair) =>
    sameAddress(pair?.quoteToken?.address, target.address);
  const holding = pairs.filter((pair) =>
    isBase(pair) ? true : kind === "price" && isQuote(pair),
  );
  if (holding.length === 0) return { none: true };
  const deepest = holding.reduce((best, pair) =>
    Number(pair?.liquidity?.usd ?? 0) > Number(best?.liquidity?.usd ?? 0)
      ? pair
      : best,
  );
  if (kind === "fdv") return answerOf(deepest.fdv);
  const usd = Number(deepest.priceUsd);
  return answerOf(isBase(deepest) ? usd : usd / Number(deepest.priceNative));
}

/**
 * Whether a text is the same address as one the cell names, the text put
 * in its canonical form first, as every address the script reads is: so
 * an EVM address matches in any case, an SVM address exactly.
 *
 * @param {*} text - The text, such as an address a service gives
 * @param {string} address - The address, in its canonical form
 * @return {boolean} Whether they are one
 */
function sameAddress(text, address) {
  if (typeof text !== "string") return false;
  return ADDRESS_CHECKS.canonicalAddress(text) === address;
}

/**
 * CoinGecko: by the CoinGecko id the token list gives, its markets, from
 * which the script reads the price and the FDV; else by the address, its
 * price of a platform's token, or the token's facts, from which it reads
 * the FDV. A paid plan's key goes to the Pro api, a Demo key to the public
 * one.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askCoinGecko(kind, target, call) {
  const access = currentCoinGeckoAccess();
  const id = target.entry?.coingecko_id;
  if (typeof id !== "string")
    return askCoinGeckoByAddress(kind, target, access, call);
  const url = `${access.root}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(id)}`;
  const got = currentJson(url, access.headers, "CoinGecko", call);
  if (!("json" in got)) return got;
  const coin = Array.isArray(got.json) ? got.json[0] : null;
  return answerOf(
    kind === "price" ? coin?.current_price : coin?.fully_diluted_valuation,
  );
}

/**
 * The api CoinGecko is asked at, and the headers: a paid plan's key at the
 * Pro api, a Demo key at the public one, each in its header; no key, the
 * public api with no header.
 *
 * @return {{root: string, headers: Object<string, string>}} The api's root and the headers
 */
function currentCoinGeckoAccess() {
  const key = keyOf(CURRENT_CONFIG.COINGECKO_API_KEY);
  if (key === null) return { root: CURRENT_APIS.COINGECKO, headers: {} };
  const type =
    CURRENT_CONFIG.COINGECKO_API_KEY_TYPE === "paid" ? "paid" : "demo";
  return {
    root: type === "paid" ? CURRENT_APIS.COINGECKO_PRO : CURRENT_APIS.COINGECKO,
    headers: { [CURRENT_COINGECKO_HEADERS[type]]: key },
  };
}

/**
 * CoinGecko by a token's address on a platform: its price of the token, or
 * the token's facts, from which the script reads its FDV.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{root: string, headers: Object<string, string>}} access - Where and how to ask (`currentCoinGeckoAccess`)
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askCoinGeckoByAddress(kind, target, access, call) {
  const { root, headers } = access;
  const platform = target.ids.coingecko;
  const url =
    kind === "price"
      ? `${root}/simple/token_price/${platform}?contract_addresses=${ADDRESS_CHECKS.requestAddress(target.address)}&vs_currencies=usd`
      : `${root}/coins/${platform}/contract/${ADDRESS_CHECKS.requestAddress(target.address)}`;
  const got = currentJson(url, headers, "CoinGecko", call);
  if (!("json" in got)) return got;
  if (kind === "fdv") {
    return answerOf(got.json?.market_data?.fully_diluted_valuation?.usd);
  }
  const prices = got.json ?? {};
  return answerOf(
    (
      prices[ADDRESS_CHECKS.requestAddress(target.address)] ??
      prices[target.address]
    )?.usd,
  );
}

/**
 * Moralis, with its key: an EVM token's price, or its metadata, from which
 * the script reads its FDV; a Solana token's price, and no FDV.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askMoralis(kind, target, call) {
  const headers = { "X-API-Key": keyOf(CURRENT_CONFIG.MORALIS_API_KEY) };
  const chain = target.ids.moralis;
  if (chain === "solana") {
    if (kind !== "price") return { none: true };
    const url = `${CURRENT_APIS.MORALIS_SOLANA}/token/mainnet/${target.address}/price`;
    const got = currentJson(url, headers, "Moralis", call);
    return "json" in got ? answerOf(got.json?.usdPrice) : got;
  }
  const url =
    kind === "price"
      ? `${CURRENT_APIS.MORALIS_EVM}/erc20/${ADDRESS_CHECKS.requestAddress(target.address)}/price?chain=${chain}`
      : `${CURRENT_APIS.MORALIS_EVM}/erc20/metadata?chain=${chain}&addresses%5B0%5D=${ADDRESS_CHECKS.requestAddress(target.address)}`;
  const got = currentJson(url, headers, "Moralis", call);
  if (!("json" in got)) return got;
  if (kind === "price") return answerOf(got.json?.usdPrice);
  const facts = Array.isArray(got.json) ? got.json[0] : null;
  return answerOf(facts?.fully_diluted_valuation);
}

/**
 * CoinPaprika, by the CoinPaprika id the token list gives: its ticker's
 * price, and, for the FDV, that price times the coin's most supply, or its
 * total supply when it names no most. A key goes to its paid server.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{startedMs: number}} call - The call, for the script lock (`underScriptLock`)
 * @return {Object} The answer
 */
function askCoinPaprika(kind, target, call) {
  const key = keyOf(CURRENT_CONFIG.COINPAPRIKA_API_KEY);
  const root =
    key === null ? CURRENT_APIS.COINPAPRIKA : CURRENT_APIS.COINPAPRIKA_PRO;
  const url = `${root}/tickers/${encodeURIComponent(target.entry.coinpaprika_id)}`;
  const got = currentJson(
    url,
    key === null ? {} : { Authorization: key },
    "CoinPaprika",
    call,
  );
  if (!("json" in got)) return got;
  const price = Number(got.json?.quotes?.USD?.price);
  if (kind === "price") return answerOf(price);
  const most = Number(got.json?.max_supply);
  return answerOf(price * (most > 0 ? most : Number(got.json?.total_supply)));
}
