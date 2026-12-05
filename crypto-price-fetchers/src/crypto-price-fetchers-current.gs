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
 * - The cell's token is an EVM address, an SVM address, or the symbol of a
 *   token in the repo's token list, `supported-tokens.json`, which the
 *   build step, and the Node version, lay over `CURRENT_CONFIG` with the
 *   order of priority and the keys; anything else gets a message, and no
 *   service is asked (`currentTarget`).
 * - The services are asked in the order of priority for current values
 *   (`CURRENT_CONFIG.PRIORITY`), on X1 after x1.ninja, which needs the
 *   pool; a service that cannot price what the cell names is passed over
 *   (`CURRENT_SOURCES`): DexTools, DexScreener and Moralis price an
 *   address, CoinGecko an address or the CoinGecko id the token list gives
 *   a symbol, and CoinPaprika the CoinPaprika id it gives one. Moralis is
 *   asked only with a key.
 * - The first number above 0 is kept for the cell's seconds and given. A
 *   service that has no data, or answers 400 or 404, passes the cell to
 *   the next. Apps Script's refusal for its daily quota stops the call with
 *   the quota's message; else, when no service gave a number, a service
 *   refused as one too many (429) or kept busy gives the busy message, and
 *   one that failed otherwise `⚠️ API error – check logs`; else 0.
 * - No service is started once the call has used `CURRENT_CALL_BUDGET_MS`,
 *   so the call ends within the 30 seconds Sheets gives a cell.
 *
 * @see https://github.com/nottoseethesun/crypto-price-fetchers
 */

// Declared in crypto-price-fetchers.gs, in the same project:
/* global CACHE, cacheSecondsOf, poolNamed, dexToolsAddress, withRateLimitProtection, fetchDexToolsPrice, fetchDexToolsTokenInfo, fetchX1NinjaPrice, fetchX1NinjaFDV, dexToolsBusyMessage, dexToolsQuotaMessage, DEXTOOLS_BUSY_MESSAGES, DEXTOOLS_QUOTA_MESSAGES, DEXTOOLS_QUOTA_CACHE_KEY, DEXTOOLS_QUOTA_REFUSAL, DEXTOOLS_QUOTA_PAUSE_SECONDS */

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

/** The header CoinGecko takes each type of key in. Not a setting. */
const CURRENT_COINGECKO_HEADERS = Object.freeze({
  demo: "x-cg-demo-api-key",
  paid: "x-cg-pro-api-key",
});

/**
 * The chains asked of other services than DexTools, by the name DexTools
 * gives them, the cell's first argument: each one's id at DexScreener, its
 * platform at CoinGecko, its chain at Moralis, and its network at
 * GeckoTerminal, by which the token list names a token's chain. On a chain
 * not here, DexTools, and the services that price a symbol by its id, are
 * asked. Not a setting.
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

/** How long a call may use before it starts no other service, in milliseconds. Not a setting. */
const CURRENT_CALL_BUDGET_MS = 15000;

/**
 * The digits of base58, in which SVM addresses are written, in the order
 * of their values: of the characters from 0 to z, the digits but 0, the
 * capitals but I and O, and the small letters but l.
 */
const BASE58_DIGITS = Array.from({ length: 75 }, (_, index) =>
  String.fromCharCode(48 + index),
)
  .filter((character) => /[1-9A-HJ-NP-Za-km-z]/.test(character))
  .join("");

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
 * @param {string|Array<Array<string>>} [poolAddresses=[]] - A pool's address, as text, a cell, or [[poolAddress, unused]]; x1.ninja reads it on X1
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
  const seconds = cacheSecondsOf(cacheSeconds);
  if (typeof seconds === "string") return seconds;
  const target = currentTarget(blockchain, token, poolAddresses);
  if (typeof target === "string") return target;
  const named = target.address ?? target.symbol;
  const cacheKey = `cur_${kind}_${target.chain}_${named}_${target.pool ?? "token"}_${seconds}s`;
  const cached = CACHE.get(cacheKey);
  if (cached) return Number(cached);
  const startedMs = Date.now();
  let failure = null;
  for (const source of currentOrder(target)) {
    if (Date.now() - startedMs > CURRENT_CALL_BUDGET_MS) {
      failure = worseFailure(failure, "busy");
      break;
    }
    console.log(`[CURRENT] Asking ${source.name} for the ${kind} of ${named}`);
    const answer = source.ask(kind, target);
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
  const pool = poolNamed(poolAddresses);
  const given = String(blockchain ?? "").toLowerCase();
  if (isEvmAddressText(text) || isSvmAddressText(text)) {
    const address = isEvmAddressText(text) ? text.toLowerCase() : text;
    return targetOn(given, address, null, pool, entryOfContract(address));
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
  const address = isEvmAddressText(entry.contract)
    ? entry.contract.toLowerCase()
    : entry.contract;
  return targetOn(chain ?? "", address, symbol, pool, entry);
}

/**
 * A target on a chain.
 *
 * @param {string} chain - The chain, as DexTools names it
 * @param {?string} address - The token's address, lowercase for EVM, or null
 * @param {?string} symbol - The token's symbol in the token list, or null
 * @param {?string} pool - The pool, or null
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
 * The token list's entry whose contract is an address, if any.
 *
 * @param {string} address - The address, lowercase for EVM
 * @return {?Object} The entry, or null
 */
function entryOfContract(address) {
  const entry = Object.values(CURRENT_CONFIG.SUPPORTED_TOKENS).find(
    (one) =>
      typeof one.contract === "string" &&
      (isEvmAddressText(one.contract)
        ? one.contract.toLowerCase() === address
        : one.contract === address),
  );
  return entry ?? null;
}

/**
 * Whether text is an EVM address: 0x and 40 hex digits. Its letters' case
 * is not checked against EIP-55's checksum, which needs Keccak-256, a hash
 * Apps Script does not give.
 *
 * @param {string} text - The text
 * @return {boolean} Whether it is
 */
function isEvmAddressText(text) {
  return /^0x[0-9a-fA-F]{40}$/.test(text);
}

/**
 * Whether text is an SVM address: base58 that stands for 32 bytes.
 *
 * @param {string} text - The text
 * @return {boolean} Whether it is
 */
function isSvmAddressText(text) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return false;
  const bytes = [];
  for (const digit of text) {
    let carry = BASE58_DIGITS.indexOf(digit);
    for (let index = 0; index < bytes.length; index++) {
      carry += bytes[index] * 58;
      bytes[index] = carry % 256;
      carry = Math.floor(carry / 256);
    }
    for (; carry > 0; carry = Math.floor(carry / 256)) bytes.push(carry % 256);
  }
  const leadingOnes = text.length - text.replace(/^1+/, "").length;
  return bytes.length + leadingOnes === 32;
}

/**
 * The services to ask for a target, in order: on X1 with a pool, x1.ninja
 * first; then those of the order of priority that can price the target.
 *
 * @param {Object} target - The target (`currentTarget`)
 * @return {Array<{name: string, can: function(Object): boolean, ask: function(string, Object): Object}>} The services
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
    name: "DexScreener",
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
 * gave (`withRateLimitProtection`): a number, or a message, read back as
 * the failure it says.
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
 * Asks a url for its json, as the script asks: no request while it keeps
 * Apps Script's refusal for its daily quota, and a new refusal kept for
 * DEXTOOLS_QUOTA_PAUSE_SECONDS, for every cell. A key goes only in a
 * header, so the url logged holds none.
 *
 * @param {string} url - The url
 * @param {Object<string, string>} headers - The headers, a key's among them
 * @param {string} label - The service, in the log
 * @return {{json: *}|{none: true}|{failure: string}} The json; none for 400 or 404; or the failure: "quota", "busy" for 429, or "error"
 */
function currentJson(url, headers, label) {
  if (CACHE.get(DEXTOOLS_QUOTA_CACHE_KEY) !== null) return { failure: "quota" };
  let response;
  try {
    response = UrlFetchApp.fetch(url, {
      method: "GET",
      headers: { Accept: "application/json", ...headers },
      muteHttpExceptions: true,
    });
  } catch (err) {
    if (String(err?.message).includes(DEXTOOLS_QUOTA_REFUSAL)) {
      CACHE.put(DEXTOOLS_QUOTA_CACHE_KEY, "1", DEXTOOLS_QUOTA_PAUSE_SECONDS);
      console.error(`[CURRENT] ${label}: Apps Script's daily quota is used up`);
      return { failure: "quota" };
    }
    console.error(`[CURRENT] ${label} got no answer: ${err.message}`);
    return { failure: "error" };
  }
  const code = response.getResponseCode();
  console.log(`[CURRENT] ${label} ${url}: HTTP ${code}`);
  if (code === 400 || code === 404) return { none: true };
  if (code === 429) return { failure: "busy" };
  if (code !== 200) return { failure: "error" };
  try {
    return { json: JSON.parse(response.getContentText()) };
  } catch (err) {
    console.error(`[CURRENT] ${label} gave no json: ${err.message}`);
    return { failure: "error" };
  }
}

/**
 * DexTools: a token's price, or a pool's when the cell names one, and a
 * token's FDV, through the DexTools script's lock and spacing.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @return {Object} The answer
 */
function askDexTools(kind, target) {
  return answerOfProtected(
    withRateLimitProtection(() => {
      if (kind === "price") {
        const named = target.pool ?? target.address;
        const isPool = target.pool !== null;
        return fetchDexToolsPrice(target.chain, dexToolsAddress(named), isPool);
      }
      const info = fetchDexToolsTokenInfo(target.chain, target.address);
      return info?.fdv ?? info?.fullyDilutedValue ?? info?.fdvUsd ?? 0;
    }),
  );
}

/**
 * x1.ninja: a pool's price or FDV, through the DexTools script's lock.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @return {Object} The answer
 */
function askX1Ninja(kind, target) {
  return answerOfProtected(
    withRateLimitProtection(() =>
      kind === "price"
        ? fetchX1NinjaPrice(target.pool)
        : fetchX1NinjaFDV(target.pool),
    ),
  );
}

/**
 * DexScreener, which takes no key: of the pairs that hold the token, or of
 * the pool the cell names, the deepest; its price of the token, worked out
 * from the base's when the token is the quote, or, for the FDV, the FDV of
 * a pair the token is the base of.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @return {Object} The answer
 */
function askDexScreener(kind, target) {
  const chainId = target.ids.dexscreener;
  const url =
    target.pool === null
      ? `${CURRENT_APIS.DEXSCREENER}/tokens/v1/${chainId}/${target.address}`
      : `${CURRENT_APIS.DEXSCREENER}/latest/dex/pairs/${chainId}/${target.pool}`;
  const got = currentJson(url, {}, "DexScreener");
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
 * Whether two addresses are one: EVM addresses in any case, SVM addresses
 * exactly.
 *
 * @param {*} one - An address
 * @param {*} other - Another
 * @return {boolean} Whether they are one
 */
function sameAddress(one, other) {
  if (typeof one !== "string" || typeof other !== "string") return false;
  return isEvmAddressText(one)
    ? one.toLowerCase() === other.toLowerCase()
    : one === other;
}

/**
 * CoinGecko: by the CoinGecko id the token list gives, its markets, which
 * hold the price and the FDV; else by the address, its price of a
 * platform's token, or the token's facts, which hold the FDV. A paid
 * plan's key goes to the Pro api, a Demo key to the public one.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @return {Object} The answer
 */
function askCoinGecko(kind, target) {
  const access = currentCoinGeckoAccess();
  const id = target.entry?.coingecko_id;
  if (typeof id !== "string")
    return askCoinGeckoByAddress(kind, target, access);
  const url = `${access.root}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(id)}`;
  const got = currentJson(url, access.headers, "CoinGecko");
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
 * the token's facts, which hold its FDV.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @param {{root: string, headers: Object<string, string>}} access - Where and how to ask (`currentCoinGeckoAccess`)
 * @return {Object} The answer
 */
function askCoinGeckoByAddress(kind, target, access) {
  const { root, headers } = access;
  const platform = target.ids.coingecko;
  const url =
    kind === "price"
      ? `${root}/simple/token_price/${platform}?contract_addresses=${target.address}&vs_currencies=usd`
      : `${root}/coins/${platform}/contract/${target.address}`;
  const got = currentJson(url, headers, "CoinGecko");
  if (!("json" in got)) return got;
  if (kind === "fdv") {
    return answerOf(got.json?.market_data?.fully_diluted_valuation?.usd);
  }
  const prices = got.json ?? {};
  return answerOf(
    (prices[target.address] ?? prices[target.address.toLowerCase()])?.usd,
  );
}

/**
 * Moralis, with its key: an EVM token's price, or its facts, which may
 * hold its FDV; a Solana token's price, and no FDV.
 *
 * @param {string} kind - "price" or "fdv"
 * @param {Object} target - The target
 * @return {Object} The answer
 */
function askMoralis(kind, target) {
  const headers = { "X-API-Key": keyOf(CURRENT_CONFIG.MORALIS_API_KEY) };
  const chain = target.ids.moralis;
  if (chain === "solana") {
    if (kind !== "price") return { none: true };
    const url = `${CURRENT_APIS.MORALIS_SOLANA}/token/mainnet/${target.address}/price`;
    const got = currentJson(url, headers, "Moralis");
    return "json" in got ? answerOf(got.json?.usdPrice) : got;
  }
  const url =
    kind === "price"
      ? `${CURRENT_APIS.MORALIS_EVM}/erc20/${target.address}/price?chain=${chain}`
      : `${CURRENT_APIS.MORALIS_EVM}/erc20/metadata?chain=${chain}&addresses%5B0%5D=${target.address}`;
  const got = currentJson(url, headers, "Moralis");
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
 * @return {Object} The answer
 */
function askCoinPaprika(kind, target) {
  const key = keyOf(CURRENT_CONFIG.COINPAPRIKA_API_KEY);
  const root =
    key === null ? CURRENT_APIS.COINPAPRIKA : CURRENT_APIS.COINPAPRIKA_PRO;
  const url = `${root}/tickers/${encodeURIComponent(target.entry.coinpaprika_id)}`;
  const got = currentJson(
    url,
    key === null ? {} : { Authorization: key },
    "CoinPaprika",
  );
  if (!("json" in got)) return got;
  const price = Number(got.json?.quotes?.USD?.price);
  if (kind === "price") return answerOf(price);
  const most = Number(got.json?.max_supply);
  return answerOf(price * (most > 0 ? most : Number(got.json?.total_supply)));
}
