/**
 * Tests that guard fixed bugs of the current-price script,
 * `crypto-price-fetchers/src/crypto-price-fetchers.gs` with
 * `crypto-price-fetchers-current.gs`, and of the menu,
 * each running in the test's thread: a cell's own cache seconds, the
 * script's cache, the pool a cell names, what a request with no answer
 * gives and the time it keeps, what an answer with a status of 500 or
 * above gives, the wait for the script lock, the
 * menu's Refresh, the busy message for a refusal as one too many from
 * DexTools or x1.ninja, and, of getTokenCurrentPrice and
 * getTokenCurrentFDV, the token list's entry of an address on two chains
 * and DexTools' FDV in each field of its answer. The repo's
 * `docs/engineering.md` (Known Bugs) lists the other
 * files of fixed bugs' tests; a bug found later gets its test in
 * `known-bugs.test.js`, declared with `it.fails` while the bug is there,
 * and its fix moves the test to one of them.
 * @module tests/regressions-sheets-price-now.test
 *
 * The menu and the current-price script run unchanged in the test's
 * thread, joined as the build joins them, through
 * `tests/helpers/sheets-script.js`, against a stand-in DexTools and
 * x1.ninja, and, for the wait, a script lock that is never free; the
 * menu's Refresh runs against the spreadsheet of
 * `test/helpers/stand-in-spreadsheet.js` at the repo's top. The ranked
 * services' tests run the script's two files alone, with the address
 * checks of `lib/address-styles.js` as the runner hands them, against a
 * stand-in CoinGecko or DexTools; the tests of a refusal as one too many
 * run them alone too, against a stand-in web that refuses every request
 * with 429.
 */

import { describe, it, expect } from "vitest";
import {
  CUSTOM_FUNCTION_LIMIT_MS,
  busyLockService,
  loadSheetsScript,
  noResponse,
  reply,
} from "./helpers/sheets-script.js";
import {
  CURRENT_PRICE_SCRIPTS,
  MENU_AND_DEXTOOLS_SCRIPTS,
} from "./helpers/regression-runs.js";
import { standInSpreadsheet } from "../../../test/helpers/stand-in-spreadsheet.js";
import { isEvmAddress, isSvmAddress } from "../../../lib/address-styles.js";

/** The address checks the current-price script reads, as the runner hands them. */
const ADDRESS_CHECKS = Object.freeze({ isEvmAddress, isSvmAddress });

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** HEX's contract, the same address on Ethereum and on PulseChain. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

describe("a cell's own cache seconds", () => {
  const token = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

  /**
   * Loads the current-price script against a stand-in DexTools that
   * answers every request with a price and an FDV, recording each url,
   * and a cache that keeps nothing and records the seconds each value is
   * handed with.
   *
   * @param {Object<string, Object>} [config={}] - Values for the script's config objects
   * @returns {{script: Object, asked: string[], kept: number[]}} The script, the urls asked, and the seconds handed to the cache
   */
  function scriptWithDexTools(config = {}) {
    const asked = [];
    const kept = [];
    const cache = {
      get: () => null,
      put: (key, value, seconds) => kept.push(seconds),
    };
    const script = loadSheetsScript(
      MENU_AND_DEXTOOLS_SCRIPTS,
      (url) => {
        asked.push(url);
        return { statusCode: 200, data: { price: 1.23, fdv: 5000000 } };
      },
      {
        config,
        services: { CacheService: { getScriptCache: () => cache } },
      },
    );
    return { script, asked, kept };
  }

  it("dexToolsGetTokenPrice and dexToolsGetTokenFDV refuse cache seconds that are not a whole number from 1 to 21600 with a message, asking DexTools nothing", () => {
    const { script, asked } = scriptWithDexTools();
    for (const name of ["dexToolsGetTokenPrice", "dexToolsGetTokenFDV"]) {
      for (const seconds of [0, 21601, 2.5, "five"]) {
        expect(script[name]("ether", token, [], seconds)).toMatch(/1 to 21600/);
      }
    }
    expect(script.dexToolsGetTokenPrice("ether", token, [], "300")).toBe(
      'Cache seconds must be a whole number from 1 to 21600, not "300"',
    );
    expect(asked).toEqual([]);
  });

  it("takes an empty cell as no cache seconds, so the config's apply", () => {
    const { script, asked, kept } = scriptWithDexTools({
      DEXTOOLS_CONFIG: { CACHE_SECONDS: 120 },
    });
    expect(script.dexToolsGetTokenPrice("ether", token, [], "")).toBe(1.23);
    expect(script.dexToolsGetTokenFDV("pulse", token, [], "")).toBe(5000000);
    expect(script.dexToolsGetTokenPrice("ether", token, [], 600)).toBe(1.23);
    expect(asked).toHaveLength(3);
    expect(kept).toEqual([120, 120, 600]);
  });
});

describe("the current-price script's cache", () => {
  const tokenA = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const tokenB = "0xdAC17F958D2ee523a2206206994597C13D831ec7";
  const pool = "0x3416cF6C708Da44DB2624D63ea0AAef7113527C6";

  /**
   * Loads the current-price script against a stand-in DexTools that gives
   * each token an FDV and a price of its own, recording each url asked.
   *
   * @returns {{script: Object, asked: string[]}} The script and the urls asked
   */
  function scriptWithTwoTokens() {
    const asked = [];
    const values = {
      [tokenA.toLowerCase()]: { fdv: 111, price: 1.11 },
      [tokenB.toLowerCase()]: { fdv: 222, price: 2.22 },
    };
    const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, (url) => {
      asked.push(url);
      const contract = url.match(/\/token\/[^/]+\/(0x[0-9a-fA-F]{40})\//);
      if (contract === null) return null;
      return { statusCode: 200, data: values[contract[1].toLowerCase()] };
    });
    return { script, asked };
  }

  it("dexToolsGetTokenFDV gives each token its own FDV when two cells name the same pool", () => {
    const { script } = scriptWithTwoTokens();
    expect(script.dexToolsGetTokenFDV("pulse", tokenA, [[pool, 0]])).toBe(111);
    expect(script.dexToolsGetTokenFDV("pulse", tokenB, [[pool, 0]])).toBe(222);
  });

  it("dexToolsGetTokenPrice asks again for a cell whose cache seconds differ from the cell that kept the answer", () => {
    const { script, asked } = scriptWithTwoTokens();
    expect(script.dexToolsGetTokenPrice("ether", tokenA, [], 21600)).toBe(1.11);
    expect(script.dexToolsGetTokenPrice("ether", tokenA, [], 60)).toBe(1.11);
    expect(asked).toHaveLength(2);
    expect(script.dexToolsGetTokenPrice("ether", tokenA, [], 60)).toBe(1.11);
    expect(asked).toHaveLength(2);
  });
});

describe("the menu's Refresh", () => {
  it("Refresh runs again the cells that call dexToolsGetTokenPrice", () => {
    const sheet = standInSpreadsheet({
      tabs: {
        Prices: [
          ["Token", "Price"],
          [
            "PLS",
            '=dexToolsGetTokenPrice("pulse", "0xA1077a294dDE1B09bB078844df40758a5D0f9a27")',
          ],
        ],
      },
    });
    const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () => null, {
      services: {
        SpreadsheetApp: sheet.SpreadsheetApp,
        HtmlService: sheet.HtmlService,
      },
    });
    script.refreshCurrentPrices();
    expect(sheet.runsOf("Prices!B2")).toBe(1);
  });
});

describe("the current-price script, when a request gets no answer", () => {
  it("gives the script's error message, not 0", () => {
    const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () => {
      throw new Error("Address unavailable: https://public-api.dextools.io");
    });
    expect(
      script.dexToolsGetTokenPrice(
        "ether",
        "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      ),
    ).toBe("⚠️ API error – check logs");
  });

  it("keeps the time of a request that got no answer", () => {
    const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () => {
      throw new Error("Address unavailable: https://public-api.dextools.io");
    });
    script.dexToolsGetTokenPrice(
      "ether",
      "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    );
    expect(
      script.PropertiesService.getScriptProperties().getProperty(
        "lastDexToolsCall",
      ),
    ).toMatch(/^\d+$/);
  });
});

describe("the current-price script, when a service fails", () => {
  const token = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const pool = "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR";

  /** Each of the script's four requests, as a cell calls it. */
  const CALLS = {
    "DexTools' price": (script) => script.dexToolsGetTokenPrice("ether", token),
    "DexTools' FDV": (script) => script.dexToolsGetTokenFDV("ether", token),
    "x1.ninja's price": (script) =>
      script.dexToolsGetTokenPrice("x1", token, pool),
    "x1.ninja's FDV": (script) => script.dexToolsGetTokenFDV("x1", token, pool),
  };

  it("gives the script's error message, not 0, when a service answers with a status of 500 or above", () => {
    for (const [name, call] of Object.entries(CALLS)) {
      const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () =>
        reply(503, { message: "unavailable" }),
      );
      expect(call(script), name).toBe("⚠️ API error – check logs");
    }
  });

  it("gives the script's error message, not 0, when a request gets no answer", () => {
    for (const [name, call] of Object.entries(CALLS)) {
      const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () =>
        noResponse("Request timed out"),
      );
      expect(call(script), name).toBe("⚠️ API error – check logs");
    }
  });
});

describe("the current-price script's pool argument", () => {
  it("takes a pool named as text, not only as {{address, 0}}", () => {
    const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () => null);
    expect(script.poolNamed("0xPool")).toBe("0xPool");
    expect(script.poolNamed([["0xPool", 0]])).toBe("0xPool");
  });
});

describe("the current-price script, while other cells hold the script lock", () => {
  it.each(["dexToolsGetTokenPrice", "dexToolsGetTokenFDV"])(
    "%s waits for it at most 20 seconds, keeping 10 seconds for the request, then gives the busy message",
    (name) => {
      const waits = [];
      const script = loadSheetsScript(MENU_AND_DEXTOOLS_SCRIPTS, () => null, {
        services: { LockService: busyLockService(waits) },
      });
      expect(
        script[name]("pulse", "0xF84b84dAAce6Ac00DbBAed26CA32Ff3570Aaf66C"),
      ).toBe("⌛ Busy: Clean up errors");
      expect(waits.length).toBeGreaterThan(0);
      expect(Math.max(...waits)).toBeLessThanOrEqual(
        CUSTOM_FUNCTION_LIMIT_MS - 10000,
      );
    },
  );
});

describe("getTokenCurrentPrice and getTokenCurrentFDV, the ranked services", () => {
  it("take the ids of the token list's entry for the chain the cell names, when an address is on two chains", () => {
    const script = loadSheetsScript(
      CURRENT_PRICE_SCRIPTS,
      (url) => {
        const ids = new URL(url).searchParams.get("ids");
        return [{ current_price: ids === "hex" ? 0.002 : 0.0009 }];
      },
      {
        config: {
          CURRENT_CONFIG: {
            PRIORITY: ["coingecko"],
            SUPPORTED_TOKENS: {
              phex: {
                name: "HEX on PulseChain",
                coingecko_id: "hex-pulsechain",
                coinpaprika_id: null,
                contract: HEX,
                geckoterminal_network: "pulsechain",
              },
              hex: {
                name: "HEX on Ethereum",
                coingecko_id: "hex",
                coinpaprika_id: null,
                contract: HEX,
                geckoterminal_network: "eth",
              },
            },
          },
        },
        services: { ADDRESS_CHECKS },
      },
    );
    expect(script.getTokenCurrentPrice("pulse", HEX)).toBe(0.0009);
    expect(script.getTokenCurrentPrice("ether", HEX)).toBe(0.002);
  });

  it("read DexTools' FDV from every field dexToolsGetTokenFDV reads, its metrics' among them", () => {
    for (const info of [
      { fdv: 5000000 },
      { fullyDilutedValue: 5000000 },
      { fdvUsd: 5000000 },
      { metrics: { fdv: 5000000 } },
    ]) {
      const script = loadSheetsScript(
        CURRENT_PRICE_SCRIPTS,
        (url) => (url.endsWith("/info") ? { data: info } : null),
        {
          config: { CURRENT_CONFIG: { PRIORITY: ["dextools"] } },
          services: { ADDRESS_CHECKS },
        },
      );
      expect(script.dexToolsGetTokenFDV("ether", USDC)).toBe(5000000);
      expect(script.getTokenCurrentFDV("ether", USDC)).toBe(5000000);
    }
  });
});

describe("the current-price script, when DexTools or x1.ninja refuses a request as one too many (429)", () => {
  /** Wrapped XNT's mint on X1, the same as Wrapped SOL's on Solana. */
  const wxnt = "So11111111111111111111111111111111111111112";

  /** Wrapped XNT's pool with USDC.X on X1. */
  const x1Pool = "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR";

  /** The busy message a copy of the script without the menu gives. */
  const busy = "⌛ Busy: ask again later";

  /**
   * Loads the current-price script's two files against a stand-in web that
   * refuses every request as one too many.
   *
   * @param {Object<string, *>} [current={}] - Fields of CURRENT_CONFIG
   * @returns {Object} The script
   */
  const refusingScript = (current = {}) =>
    loadSheetsScript(CURRENT_PRICE_SCRIPTS, () => reply(429, {}), {
      config: { CURRENT_CONFIG: current },
      services: { ADDRESS_CHECKS },
    });

  it("dexToolsGetTokenPrice and dexToolsGetTokenFDV give the busy message, on X1 too", () => {
    const script = refusingScript();
    expect(script.dexToolsGetTokenPrice("ether", USDC)).toBe(busy);
    expect(script.dexToolsGetTokenFDV("ether", USDC)).toBe(busy);
    expect(script.dexToolsGetTokenPrice("x1", wxnt, x1Pool)).toBe(busy);
    expect(script.dexToolsGetTokenFDV("x1", wxnt, x1Pool)).toBe(busy);
  });

  it("getTokenCurrentPrice and getTokenCurrentFDV give the busy message when no other service gives a number", () => {
    const script = refusingScript({ PRIORITY: ["dextools"] });
    expect(script.getTokenCurrentPrice("ether", USDC)).toBe(busy);
    expect(script.getTokenCurrentFDV("ether", USDC)).toBe(busy);
    expect(script.getTokenCurrentPrice("x1", wxnt, x1Pool)).toBe(busy);
  });
});
