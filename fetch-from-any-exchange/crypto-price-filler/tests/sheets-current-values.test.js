/**
 * Tests of getTokenCurrentPrice and getTokenCurrentFDV, the current-price
 * script's functions that ask the price services in the order of priority
 * for current values (`crypto-price-fetchers-current.gs`): the token a
 * cell names, the order, the services passed over, the failures, the
 * number kept, the script lock, and what each service's answer gives.
 * @module tests/sheets-current-values.test
 *
 * The script's two files run unchanged in the test's thread
 * (`helpers/sheets-script.js`), without the menu, so a busy message is the
 * one a copy without it gives, against a stand-in web that answers each
 * service by its host and records each url asked, with its headers; the
 * tests of the script lock hand it stand-in locks of their own. The
 * script reads its address checks as the global `ADDRESS_CHECKS`, which
 * here holds the repo's `lib/address-styles.js` itself, as the runner
 * hands it. The token list is the test's own, laid over `CURRENT_CONFIG`
 * as the build lays the repo's.
 */

import { describe, it, expect } from "vitest";
import {
  ADDRESS_CHECKS,
  loadSheetsScript,
  reply,
} from "./helpers/sheets-script.js";
import { CURRENT_PRICE_SCRIPTS } from "./helpers/regression-runs.js";

/** The hosts of each service the script asks. */
const HOSTS = Object.freeze({
  dextools: ["public-api.dextools.io"],
  dexscreener: ["api.dexscreener.com"],
  coingecko: ["api.coingecko.com", "pro-api.coingecko.com"],
  moralis: ["deep-index.moralis.io", "solana-gateway.moralis.io"],
  coinpaprika: ["api.coinpaprika.com", "api-pro.coinpaprika.com"],
  x1ninja: ["api.x1.ninja"],
});

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** Wrapped SOL's mint on Solana, an SVM address. */
const WSOL = "So11111111111111111111111111111111111111112";

/** HEX's contract on PulseChain. */
const PHEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** The test's token list: Bitcoin, with no address, and HEX on PulseChain. */
const TOKENS = Object.freeze({
  btc: {
    name: "Bitcoin",
    coingecko_id: "bitcoin",
    coinpaprika_id: "btc-bitcoin",
  },
  phex: {
    name: "HEX on PulseChain",
    coingecko_id: null,
    coinpaprika_id: "hex-hex",
    contract: PHEX,
    geckoterminal_network: "pulsechain",
    moralis_chain: "0x171",
  },
});

/** Apps Script's error for its daily quota of requests, which the stand-in throws. */
const QUOTA_ERROR = "Service invoked too many times for one day: urlfetch.";

/**
 * Loads the script against a stand-in web whose services answer from
 * `answers`, each by its name, a service with none answering 404.
 *
 * @param {Object<string, function(string, Object): *>} answers - Each service's answer to a url and its request
 * @param {Object<string, *>} [current={}] - Fields of CURRENT_CONFIG, laid over the test's token list
 * @param {Object} [more={}] - More for `loadSheetsScript`: `config` for other config objects, `services`, laid over the address checks, and `sleep`
 * @returns {{script: Object, asked: Array<{service: string, url: string, headers: Object}>}} The script, and each request
 */
function load(answers, current = {}, more = {}) {
  const asked = [];
  const script = loadSheetsScript(
    CURRENT_PRICE_SCRIPTS,
    (url, request) => {
      const host = new URL(url).host;
      const service = Object.keys(HOSTS).find((name) =>
        HOSTS[name].includes(host),
      );
      asked.push({ service, url, headers: request?.headers ?? {} });
      return answers[service]?.(url, request) ?? null;
    },
    {
      config: {
        CURRENT_CONFIG: { SUPPORTED_TOKENS: TOKENS, ...current },
        ...more.config,
      },
      services: { ADDRESS_CHECKS, ...more.services },
      sleep: more.sleep,
    },
  );
  return { script, asked };
}

/**
 * A stand-in LockService whose script lock is the one given.
 *
 * @param {Object} lock - The lock: tryLock, releaseLock and hasLock
 * @returns {Object} The service
 */
const lockServiceOf = (lock) => ({
  getScriptLock: () => lock,
  getDocumentLock: () => lock,
});

/**
 * The services asked, in order.
 *
 * @param {Array<{service: string}>} asked - The requests
 * @returns {string[]} Their services
 */
const servicesOf = (asked) => asked.map((request) => request.service);

/** A DexTools answer of a price, or of a token's facts, which hold its FDV. */
const DEXTOOLS =
  (price, fdv = 0) =>
  (url) =>
    url.endsWith("/info") ? { data: { fdv } } : { data: { price } };

describe("getTokenCurrentPrice and getTokenCurrentFDV: the token a cell names", () => {
  it("take an EVM address, an SVM address, or a token the token list names, and refuse anything else with a message, asking nothing", () => {
    const { script, asked } = load({
      dextools: DEXTOOLS(1.5),
      coingecko: () => [{ current_price: 70000 }],
    });
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(1.5);
    expect(script.getTokenCurrentPrice("solana", WSOL)).toBe(1.5);
    expect(script.getTokenCurrentPrice("bitcoin", "BTC")).toBe(70000);
    const before = asked.length;
    for (const token of ["zzz", "0x1234", "1".repeat(43), ""]) {
      expect(script.getTokenCurrentPrice("ether", token)).toMatch(
        /^Unknown token ".*": give the token's EVM or SVM address, or the symbol of a token in the repo's supported-tokens\.json, such as "btc"$/,
      );
    }
    expect(asked).toHaveLength(before);
  });

  it("take an EVM address in any letter case, a mixed case whose EIP-55 checksum fails among them, and ask for it in lower case", () => {
    const { script, asked } = load({ dextools: DEXTOOLS(1.5) });
    const flipped = USDC.replace("eB48", "eb48");
    expect(script.getTokenCurrentPrice("ether", flipped)).toBe(1.5);
    expect(asked[0].url).toBe(
      `https://public-api.dextools.io/standard/v2/token/ether/${USDC.toLowerCase()}/price`,
    );
  });

  it("say, in a copy pasted without the build, which has no address checks, that they come with the build, asking nothing, as the DexTools functions do", () => {
    const asked = [];
    const script = loadSheetsScript(
      CURRENT_PRICE_SCRIPTS,
      (url) => {
        asked.push(url);
        return null;
      },
      { services: { ADDRESS_CHECKS: undefined } },
    );
    const unbuilt =
      "The address checks come with the build: paste the file npm run build apps-script gives";
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(unbuilt);
    expect(script.dexToolsGetTokenPrice("ether", USDC)).toBe(unbuilt);
    expect(script.dexToolsGetTokenFDV("ether", USDC)).toBe(unbuilt);
    expect(asked).toEqual([]);
  });

  it("read a symbol's address and chain from its entry, so the chain the cell names is not read", () => {
    const { script, asked } = load({ dextools: DEXTOOLS(0.004) });
    expect(script.getTokenCurrentPrice("bitcoin", "phex")).toBe(0.004);
    expect(asked[0].url).toBe(
      `https://public-api.dextools.io/standard/v2/token/pulse/${PHEX.toLowerCase()}/price`,
    );
  });
});

describe("the order of priority for current values", () => {
  it("is followed, the first number above 0 given, past a service with no data", () => {
    const { script, asked } = load({
      dextools: DEXTOOLS(0),
      dexscreener: () => [
        {
          baseToken: { address: USDC },
          quoteToken: { address: "0x0" },
          priceUsd: "0.9998",
          liquidity: { usd: 1000 },
        },
      ],
    });
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(0.9998);
    expect(servicesOf(asked)).toEqual(["dextools", "dexscreener"]);
  });

  it("is the one the build lays over the script, a service it does not name is not asked, and a chain no service can price an address on gives 0, asking nothing", () => {
    const { script, asked } = load(
      {
        dextools: DEXTOOLS(1.5),
        coingecko: () => ({ [USDC.toLowerCase()]: { usd: 1.01 } }),
      },
      { PRIORITY: ["coingecko", "dexscreener"] },
    );
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(1.01);
    expect(servicesOf(asked)).toEqual(["coingecko"]);
    expect(script.getTokenCurrentPrice("cronos", USDC)).toBe(0);
    expect(servicesOf(asked)).toEqual(["coingecko"]);
  });

  it("passes over a service that cannot price what the cell names: a symbol with no address but by CoinGecko and CoinPaprika, and Moralis without a key", () => {
    const btc = load({
      coinpaprika: () => ({ quotes: { USD: { price: 69000 } } }),
    });
    expect(btc.script.getTokenCurrentPrice("bitcoin", "btc")).toBe(69000);
    expect(servicesOf(btc.asked)).toEqual(["coingecko", "coinpaprika"]);
    const keyless = load({});
    expect(keyless.script.getTokenCurrentPrice("ether", USDC)).toBe(0);
    expect(servicesOf(keyless.asked)).toEqual([
      "dextools",
      "dexscreener",
      "coingecko",
    ]);
    const keyed = load(
      { moralis: () => ({ usdPrice: 0.9997 }) },
      { MORALIS_API_KEY: "made-up-moralis-key" },
    );
    expect(keyed.script.getTokenCurrentPrice("ether", USDC)).toBe(0.9997);
    expect(keyed.asked.at(-1).headers["X-API-Key"]).toBe("made-up-moralis-key");
  });

  it("asks x1.ninja first on X1, for the pool the cell names, before the ranked services, and not without one", () => {
    const pool = "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR";
    const tokens = {
      ...TOKENS,
      wxnt: {
        name: "Wrapped XNT",
        coingecko_id: "wrapped-xnt",
        coinpaprika_id: null,
        contract: WSOL,
        geckoterminal_network: "x1-network",
      },
    };
    let x1Price = "0.35";
    const { script, asked } = load(
      {
        x1ninja: () => ({
          pool: { address: pool, priceUsd: x1Price, fdv: 9e8 },
        }),
        coingecko: () => [{ current_price: 0.34 }],
      },
      { SUPPORTED_TOKENS: tokens },
    );
    expect(script.getTokenCurrentPrice("x1", WSOL, pool)).toBe(0.35);
    expect(script.getTokenCurrentFDV("x1", WSOL, [[pool, 0]])).toBe(9e8);
    expect(servicesOf(asked)).toEqual(["x1ninja", "x1ninja"]);
    x1Price = "0";
    expect(script.getTokenCurrentPrice("x1", WSOL, pool, 60)).toBe(0.34);
    expect(servicesOf(asked).slice(2)).toEqual(["x1ninja", "coingecko"]);
    expect(script.getTokenCurrentPrice("x1", WSOL, [], 120)).toBe(0.34);
    expect(servicesOf(asked).slice(4)).toEqual(["coingecko"]);
  });
});

describe("getTokenCurrentPrice and getTokenCurrentFDV, when services fail", () => {
  it("pass a service that fails to the next, and give the error message when none gave a number and one failed, or the busy one when one refused the request as one too many", () => {
    const failing = load({
      dextools: () => reply(500, {}),
      dexscreener: () => reply(503, {}),
      coingecko: () => ({ [USDC.toLowerCase()]: { usd: 1 } }),
    });
    expect(failing.script.getTokenCurrentPrice("ether", USDC)).toBe(1);
    const failed = load({
      dextools: () => reply(500, {}),
      dexscreener: () => reply(503, {}),
    });
    expect(failed.script.getTokenCurrentPrice("ether", USDC)).toBe(
      "⚠️ API error – check logs",
    );
    const refused = load({ dexscreener: () => reply(429, {}) });
    expect(refused.script.getTokenCurrentPrice("ether", USDC)).toBe(
      "⌛ Busy: ask again later",
    );
  });

  it("stop at Apps Script's refusal for its daily quota, with the quota's message, asking no other service", () => {
    const asked = [];
    const script = loadSheetsScript(
      CURRENT_PRICE_SCRIPTS,
      (url) => {
        asked.push(url);
        throw new Error(QUOTA_ERROR);
      },
      {
        config: { CURRENT_CONFIG: { PRIORITY: ["dexscreener", "dextools"] } },
        services: { ADDRESS_CHECKS },
      },
    );
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(
      "⌛ Daily request quota used up: ask again later",
    );
    expect(asked).toHaveLength(1);
  });
});

describe("getTokenCurrentPrice and getTokenCurrentFDV: the number kept", () => {
  it("give a number above 0 again, asking nothing, when the cell asks again with the same seconds", () => {
    const { script, asked } = load({ dextools: DEXTOOLS(1.5) });
    expect(script.getTokenCurrentPrice("ether", USDC, [], 60)).toBe(1.5);
    expect(script.getTokenCurrentPrice("ether", USDC, [], 60)).toBe(1.5);
    expect(asked).toHaveLength(1);
  });
});

describe("getTokenCurrentPrice and getTokenCurrentFDV: the script lock", () => {
  it("send each request under the script lock, given back after it, so the script sends one at a time, the script's spacing after the last, whichever service it asks", () => {
    const events = [];
    let held = false;
    const lock = {
      tryLock: () => {
        held = true;
        events.push("lock");
        return true;
      },
      releaseLock: () => {
        held = false;
        events.push("release");
      },
      hasLock: () => held,
    };
    /** Records the request, and whether it went under the lock, before answering. */
    const recorded = (service, answer) => (url) => {
      events.push(held ? service : `${service} without the lock`);
      return answer(url);
    };
    const { script } = load(
      {
        dextools: recorded("dextools", DEXTOOLS(0)),
        dexscreener: recorded("dexscreener", () => null),
        coingecko: recorded("coingecko", () => ({
          [USDC.toLowerCase()]: { usd: 1 },
        })),
      },
      {},
      {
        services: { LockService: lockServiceOf(lock) },
        sleep: (ms) =>
          events.push(ms > 0 && ms <= 700 ? "spacing" : `sleep ${ms}`),
      },
    );
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(1);
    expect(events).toEqual([
      ...["lock", "dextools", "release"],
      ...["lock", "spacing", "dexscreener", "release"],
      ...["lock", "spacing", "coingecko", "release"],
    ]);
  });

  it("wait for the lock, all of a call's requests together, no longer than LOCK_WAIT_MS, and give the busy message, sending nothing, when it stays held", () => {
    const waits = [];
    const held = {
      // Holds the thread for the wait asked, standing in for a lock another call holds
      tryLock: (ms) => {
        waits.push(ms);
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
        return false;
      },
      releaseLock: () => {},
      hasLock: () => false,
    };
    const { script, asked } = load(
      {},
      {},
      {
        config: { DEXTOOLS_CONFIG: { LOCK_WAIT_MS: 60 } },
        services: { LockService: lockServiceOf(held) },
      },
    );
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(
      "⌛ Busy: ask again later",
    );
    expect(asked).toEqual([]);
    expect(waits).toHaveLength(3);
    expect(waits[0]).toBeGreaterThan(0);
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBeLessThanOrEqual(60);
  });
});

describe("what each service's answer gives", () => {
  it("DEX Screener: of the pairs that hold the token, the deepest, whose price of it is worked out from the base's when it is the quote; and the FDV of a pair it is the base of", () => {
    const pairs = [
      {
        baseToken: { address: "0xbase" },
        quoteToken: { address: USDC },
        priceUsd: "2",
        priceNative: "4",
        liquidity: { usd: 1000 },
        fdv: 5e9,
      },
      {
        baseToken: { address: USDC.toLowerCase() },
        quoteToken: { address: "0xother" },
        priceUsd: "0.6",
        liquidity: { usd: 500 },
        fdv: 1e6,
      },
    ];
    const { script, asked } = load(
      { dexscreener: () => pairs },
      { PRIORITY: ["dexscreener"] },
    );
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(0.5);
    expect(script.getTokenCurrentFDV("ether", USDC)).toBe(1e6);
    expect(asked[0].url).toBe(
      `https://api.dexscreener.com/tokens/v1/ethereum/${USDC.toLowerCase()}`,
    );
  });

  it("CoinGecko: by the id the token list gives, its markets' price and FDV; by an address, its token price and its facts' FDV; a paid plan's key at the Pro api, a Demo key at the public one, each in its header", () => {
    const markets = () => [
      { current_price: 70000, fully_diluted_valuation: 1.4e12 },
    ];
    const byId = load(
      { coingecko: markets },
      {
        COINGECKO_API_KEY: "made-up-gecko-key",
        COINGECKO_API_KEY_TYPE: "paid",
      },
    );
    expect(byId.script.getTokenCurrentPrice("bitcoin", "btc")).toBe(70000);
    expect(byId.script.getTokenCurrentFDV("bitcoin", "btc")).toBe(1.4e12);
    expect(byId.asked[0].url).toBe(
      "https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin",
    );
    expect(byId.asked[0].headers["x-cg-pro-api-key"]).toBe("made-up-gecko-key");
    const byAddress = load(
      {
        coingecko: (url) =>
          url.includes("/contract/")
            ? { market_data: { fully_diluted_valuation: { usd: 7.5e10 } } }
            : { [USDC.toLowerCase()]: { usd: 1 } },
      },
      {
        PRIORITY: ["coingecko"],
        COINGECKO_API_KEY: "made-up-gecko-key",
        COINGECKO_API_KEY_TYPE: "demo",
      },
    );
    expect(byAddress.script.getTokenCurrentPrice("ether", USDC)).toBe(1);
    expect(byAddress.script.getTokenCurrentFDV("ether", USDC)).toBe(7.5e10);
    expect(byAddress.asked.map((request) => request.url)).toEqual([
      `https://api.coingecko.com/api/v3/simple/token_price/ethereum?contract_addresses=${USDC.toLowerCase()}&vs_currencies=usd`,
      `https://api.coingecko.com/api/v3/coins/ethereum/contract/${USDC.toLowerCase()}`,
    ]);
    expect(byAddress.asked[0].headers["x-cg-demo-api-key"]).toBe(
      "made-up-gecko-key",
    );
  });

  it("CoinPaprika: its ticker's price, and, for the FDV, the price times the most supply, or the total supply when it names no most", () => {
    const ticker = (most) => () => ({
      quotes: { USD: { price: 2 } },
      max_supply: most,
      total_supply: 300,
    });
    const most = load(
      { coinpaprika: ticker(500) },
      { PRIORITY: ["coinpaprika"] },
    );
    expect(most.script.getTokenCurrentFDV("bitcoin", "btc")).toBe(1000);
    const total = load(
      { coinpaprika: ticker(0) },
      { PRIORITY: ["coinpaprika"] },
    );
    expect(total.script.getTokenCurrentFDV("bitcoin", "btc")).toBe(600);
    expect(total.asked[0].url).toBe(
      "https://api.coinpaprika.com/v1/tickers/btc-bitcoin",
    );
  });

  it("Moralis: an EVM token's price and its facts' FDV, and a Solana token's price, with no FDV", () => {
    const { script, asked } = load(
      {
        moralis: (url) =>
          url.includes("/metadata")
            ? [{ fully_diluted_valuation: "4500000" }]
            : { usdPrice: 0.0042 },
      },
      { PRIORITY: ["moralis"], MORALIS_API_KEY: "made-up-moralis-key" },
    );
    expect(script.getTokenCurrentPrice("pulse", PHEX)).toBe(0.0042);
    expect(script.getTokenCurrentFDV("pulse", PHEX)).toBe(4500000);
    expect(script.getTokenCurrentPrice("solana", WSOL)).toBe(0.0042);
    expect(script.getTokenCurrentFDV("solana", WSOL)).toBe(0);
    expect(asked.map((request) => request.url)).toEqual([
      `https://deep-index.moralis.io/api/v2.2/erc20/${PHEX.toLowerCase()}/price?chain=0x171`,
      `https://deep-index.moralis.io/api/v2.2/erc20/metadata?chain=0x171&addresses%5B0%5D=${PHEX.toLowerCase()}`,
      `https://solana-gateway.moralis.io/token/mainnet/${WSOL}/price`,
    ]);
  });
});
