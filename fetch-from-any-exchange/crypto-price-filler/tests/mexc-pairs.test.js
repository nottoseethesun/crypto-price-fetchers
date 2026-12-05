/**
 * Tests of the pair the Sheets script finds for a coin in MEXC's list of
 * pairs, which it keeps for 6 hours, as it keeps the
 * answer that MEXC lists none, so the list is asked for once in that time
 * for each coin.
 * @module tests/mexc-pairs.test
 *
 * The script, fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime.gs with its
 * `-requests.gs` and `-sources.gs`, runs unchanged in the test's thread
 * (`helpers/sheets-script.js`), against a stand-in MEXC that lists XTMUSDT
 * and gives a candle for any period (`test/helpers/stand-in-mexc.js`), or
 * that fails the request for its list, or lists no pair, and
 * a stand-in cache that keeps values in memory, as the runner's does, and
 * records each value put, with its seconds.
 */

import { describe, it, expect } from "vitest";
import path from "path";
import { loadSheetsScript, reply } from "./helpers/sheets-script.js";
import { mexcKlines } from "../../../test/helpers/stand-in-mexc.js";

const SHEETS_SCRIPT_PATH = [
  "../../src/getPriceOfAnyCryptoAtAnyTime.gs",
  "../../src/getPriceOfAnyCryptoAtAnyTime-requests.gs",
  "../../src/getPriceOfAnyCryptoAtAnyTime-sources.gs",
].map((file) => path.resolve(__dirname, file));

/** 12:30 UTC on 2025-06-15, the time the tests price. */
const TIME_MS = Date.UTC(2025, 5, 15, 12, 30, 0);

/** The prices of XTMUSDT's candles: open 1.00, high 1.50, low 0.80, close 1.10, volume 10. */
const XTM_PRICES = ["1.00", "1.50", "0.80", "1.10", "10"];

/**
 * A stand-in CacheService whose caches keep values in memory and record
 * each value put, with its seconds.
 *
 * @param {Array<{key: string, value: string, seconds: number}>} puts - Takes each value put
 * @returns {Object} The stand-in CacheService
 */
function recordingCacheService(puts) {
  const values = new Map();
  const cache = {
    get: (key) => values.get(key) ?? null,
    put: (key, value, seconds) => {
      puts.push({ key, value, seconds });
      values.set(key, value);
    },
    remove: (key) => values.delete(key),
  };
  return {
    getScriptCache: () => cache,
    getUserCache: () => cache,
    getDocumentCache: () => cache,
  };
}

/**
 * Loads the script with an answer function and the recording cache.
 *
 * @param {function(string): *} answer - How each url is answered (`loadSheetsScript`)
 * @returns {{script: Object, lists: function(): number, pairsKept: function(): Array<Object>}} The script, how many requests asked for the list, and the pairs put in the cache
 */
function scriptAnswering(answer) {
  const asked = [];
  const puts = [];
  const script = loadSheetsScript(
    SHEETS_SCRIPT_PATH,
    (url) => {
      asked.push(url);
      return answer(url);
    },
    { services: { CacheService: recordingCacheService(puts) } },
  );
  return {
    script,
    lists: () => asked.filter((url) => url.includes("/exchangeInfo")).length,
    pairsKept: () => puts.filter(({ key }) => key.startsWith("mexc_pair_")),
  };
}

/**
 * Answers as a stand-in MEXC that lists XTMUSDT and gives a candle of any
 * period.
 *
 * @param {string} url - The url
 * @returns {*} The answer
 */
function mexcListingXtm(url) {
  if (url.includes("/exchangeInfo")) {
    return {
      symbols: [{ symbol: "XTMUSDT", baseAsset: "XTM", quoteAsset: "USDT" }],
    };
  }
  return url.includes("/klines") ? mexcKlines(url, XTM_PRICES) : null;
}

describe("the pair MEXC lists for a coin (mexcPairOf)", () => {
  it("is asked for once, in MEXC's list of pairs, and kept for 6 hours, as is the answer that MEXC lists none", () => {
    const { script, lists, pairsKept } = scriptAnswering(mexcListingXtm);
    expect(script.getPriceFromMEXC("XTM", TIME_MS, "high")).toBe(1.5);
    expect(script.getPriceFromMEXC("xtm", TIME_MS + 60000, "low")).toBe(0.8);
    expect(lists()).toBe(1);
    expect(script.getPriceFromMEXC("ZZZ", TIME_MS, "high")).toBeNull();
    expect(script.getPriceFromMEXC("ZZZ", TIME_MS, "high")).toBeNull();
    expect(lists()).toBe(2);
    expect(pairsKept()).toEqual([
      {
        key: "mexc_pair_XTM",
        value: JSON.stringify({ symbol: "XTMUSDT", useBTC: false }),
        seconds: 21600,
      },
      { key: "mexc_pair_ZZZ", value: "none", seconds: 21600 },
    ]);
  });

  it("is not kept when the request for the list fails, or the answer lists no pair, which the script takes for a failed answer, so the next call asks again", () => {
    for (const failing of [() => reply(500, {}), () => ({ symbols: [] })]) {
      const { script, lists, pairsKept } = scriptAnswering((url) =>
        url.includes("/exchangeInfo") ? failing() : null,
      );
      expect(script.getPriceFromMEXC("XTM", TIME_MS, "high")).toBeNull();
      const first = lists();
      expect(script.getPriceFromMEXC("XTM", TIME_MS, "high")).toBeNull();
      expect(lists()).toBeGreaterThan(first);
      expect(pairsKept()).toEqual([]);
    }
  });
});
