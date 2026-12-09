/**
 * Tests of the Sheets scripts when Apps Script refuses a request for its
 * daily quota of requests: getCryptoPrice, the any-time script's function,
 * and the current-price script's dexToolsGetTokenPrice and
 * dexToolsGetTokenFDV. Each shows the quota's message, sends no other
 * request, and keeps the refusal in the script cache for an hour, in which
 * no cell of the project, of either script, sends one; a number a script
 * keeps for a cell is still given.
 * @module tests/sheets-daily-quota.test
 *
 * The scripts run unchanged in the test's thread
 * (`helpers/sheets-script.js`), the current-price script joined with the
 * menu as the build joins them, against a stand-in UrlFetchApp that throws
 * Apps Script's error for the daily quota, or another error, and records
 * each url asked, and a stand-in script cache that records each value put
 * in it, with its seconds.
 */

import { describe, it, expect } from "vitest";
import { loadSheetsScript, noResponse } from "./helpers/sheets-script.js";
import {
  MENU_AND_DEXTOOLS_SCRIPTS,
  SHEETS_SCRIPT_PATH,
} from "./helpers/regression-runs.js";

/** Apps Script's error for its daily quota of requests, which the stand-in throws. */
const QUOTA_ERROR = "Service invoked too many times for one day: urlfetch.";

/** The key both scripts keep a refusal for the daily quota under. */
const QUOTA_KEY = "urlfetchQuotaUsedUp";

/** A token's contract on Ethereum: USDC's. */
const TOKEN = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/**
 * A stand-in script cache that keeps what is put in it, with no expiry,
 * and records each value put, with its seconds.
 *
 * @returns {{service: Object, puts: Array<{key: string, value: string, seconds: number}>, forget: function(string): void}} The cache service, its record, and a way to drop a key, as its expiry would
 */
function recordingCache() {
  const values = new Map();
  const puts = [];
  const cache = {
    get: (key) => values.get(key) ?? null,
    put: (key, value, seconds) => {
      values.set(key, String(value));
      puts.push({ key, value: String(value), seconds });
    },
    remove: (key) => values.delete(key),
  };
  return {
    service: { getScriptCache: () => cache },
    puts,
    forget: (key) => values.delete(key),
  };
}

/**
 * Loads script files against a stand-in web that refuses every request for
 * the daily quota while `web.refusing` is true, and else answers each with
 * `noResponse` for another reason, recording each url.
 *
 * @param {string[]} files - The script's files, as the build joins them
 * @returns {{script: Object, asked: string[], cache: Object, web: {refusing: boolean}}} The script, the urls asked, its cache, and the switch
 */
function load(files) {
  const asked = [];
  const web = { refusing: true };
  const cache = recordingCache();
  const script = loadSheetsScript(
    files,
    (url) => {
      asked.push(url);
      if (web.refusing) throw new Error(QUOTA_ERROR);
      return noResponse("Request timed out");
    },
    { services: { CacheService: cache.service } },
  );
  return { script, asked, cache, web };
}

describe("getCryptoPrice, when Apps Script refuses a request for its daily quota", () => {
  /**
   * The any-time script's price of BTC at the start of 2026.
   *
   * @param {Object} script - The script
   * @returns {number|string} What the cell shows
   */
  const btcPrice = (script) =>
    script.getCryptoPrice("btc", "2026-01-01 00:00:00", "UTC", "close", 0);

  it("shows the quota's message, sends no other request in the call, keeps the refusal for an hour, and keeps nothing for the cell", () => {
    const { script, asked, cache } = load(SHEETS_SCRIPT_PATH);
    expect(btcPrice(script)).toBe(
      "⌛ Daily request quota used up: ask again later",
    );
    expect(asked).toHaveLength(1);
    expect(cache.puts).toEqual([{ key: QUOTA_KEY, value: "1", seconds: 3600 }]);
  });

  it("sends no request while the refusal is kept, but gives a price the script keeps for the cell", () => {
    const { script, asked, cache } = load(SHEETS_SCRIPT_PATH);
    cache.service.getScriptCache().put(QUOTA_KEY, "1", 3600);
    script.setCachedResult(
      `price_btc_2026-01-01000000_UTC_close_${script.priceCacheScope()}`,
      87500,
    );
    expect(btcPrice(script)).toBe(87500);
    expect(
      script.getCryptoPrice("xmr", "2026-01-01 00:00:00", "UTC", "close", 0),
    ).toBe("⌛ Daily request quota used up: ask again later");
    expect(asked).toEqual([]);
  });

  it("asks again once the refusal is no longer kept", () => {
    const { script, asked, cache } = load(SHEETS_SCRIPT_PATH);
    btcPrice(script);
    cache.forget(QUOTA_KEY);
    btcPrice(script);
    expect(asked).toHaveLength(2);
  });

  it("shows the busy message, and keeps no refusal, when a request gets no response for another reason", () => {
    const { script, cache, web } = load(SHEETS_SCRIPT_PATH);
    web.refusing = false;
    expect(btcPrice(script)).toBe("⌛ Busy: ask again later");
    expect(cache.puts.map((put) => put.key)).not.toContain(QUOTA_KEY);
  });
});

describe("dexToolsGetTokenPrice and dexToolsGetTokenFDV, when Apps Script refuses a request for its daily quota", () => {
  it("show the quota's message and keep the refusal for an hour", () => {
    const { script, asked, cache } = load(MENU_AND_DEXTOOLS_SCRIPTS);
    expect(script.dexToolsGetTokenPrice("ether", TOKEN)).toBe(
      "⌛ Daily request quota used up: Clean up errors later",
    );
    expect(script.dexToolsGetTokenFDV("ether", TOKEN)).toBe(
      "⌛ Daily request quota used up: Clean up errors later",
    );
    expect(asked).toHaveLength(1);
    expect(cache.puts).toEqual([{ key: QUOTA_KEY, value: "1", seconds: 3600 }]);
  });

  it("send no request while the refusal is kept, but give a number the script keeps for the cell, under the token's address in EIP-55's case, whatever case the cell writes it in", () => {
    const { script, asked, cache } = load(MENU_AND_DEXTOOLS_SCRIPTS);
    const kept = cache.service.getScriptCache();
    kept.put(QUOTA_KEY, "1", 3600);
    kept.put(`dt_price_ether_${TOKEN}_token_300s`, "1");
    expect(script.dexToolsGetTokenPrice("ether", TOKEN.toLowerCase())).toBe(1);
    expect(script.dexToolsGetTokenFDV("ether", TOKEN)).toBe(
      "⌛ Daily request quota used up: Clean up errors later",
    );
    expect(asked).toEqual([]);
  });

  it("name Clean up errors even where the timer of earlier builds left its script property on", () => {
    const { script } = load(MENU_AND_DEXTOOLS_SCRIPTS);
    script.PropertiesService.getScriptProperties().setProperty(
      "retryBusyCells",
      "on",
    );
    expect(script.dexToolsGetTokenPrice("ether", TOKEN)).toBe(
      "⌛ Daily request quota used up: Clean up errors later",
    );
  });

  it("give the error message, and keep no refusal, when a request gets no response for another reason", () => {
    const { script, cache, web } = load(MENU_AND_DEXTOOLS_SCRIPTS);
    web.refusing = false;
    expect(script.dexToolsGetTokenPrice("ether", TOKEN)).toBe(
      "⚠️ API error – check logs",
    );
    expect(cache.puts.map((put) => put.key)).not.toContain(QUOTA_KEY);
  });
});

describe("a refusal for the daily quota, in the built file's scripts together", () => {
  it("one script keeps stops the other's requests, either way", () => {
    for (const first of ["current price", "past price"]) {
      const { script, asked } = load([
        ...MENU_AND_DEXTOOLS_SCRIPTS,
        ...SHEETS_SCRIPT_PATH,
      ]);
      const current = () => script.dexToolsGetTokenPrice("ether", TOKEN);
      const past = () =>
        script.getCryptoPrice("btc", "2026-01-01 00:00:00", "UTC", "close", 0);
      const [one, other] =
        first === "current price" ? [current, past] : [past, current];
      one();
      expect(other()).toBe(
        "⌛ Daily request quota used up: Clean up errors later",
      );
      expect(asked).toHaveLength(1);
    }
  });
});
