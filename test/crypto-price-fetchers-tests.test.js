/**
 * Tests for src/crypto-price-fetchers-tests.gs: `test`, the one test to
 * run in Apps Script, which touches each of the repo's own parts of the
 * built file once.
 * @module test/crypto-price-fetchers-tests.test
 *
 * The file runs unchanged under Node, with the built file's other parts
 * but DEX Screener's (`helpers/menu-script.js`), the address checks as
 * the runner hands them, and a stand-in web that refuses every request
 * for Apps Script's daily quota. A menu item has made the triggers the
 * settings call for, as in a spreadsheet whose script is approved. Each
 * line `test` logs of its checks is kept.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalAddress,
  isEvmAddress,
  isSvmAddress,
  requestAddress,
} from "../lib/address-styles.js";
import { loadMenu } from "./helpers/menu-script.js";

/** The address checks the current-price script reads, as the runner hands them. */
const ADDRESS_CHECKS = Object.freeze({
  isEvmAddress,
  isSvmAddress,
  canonicalAddress,
  requestAddress,
});

/** The lines of `test` this file reads: each check's verdict, and the sum. */
const VERDICT_LINE = /^(?:PASS|FAIL|NOT CHECKED): |^Summary: |^Overall: /;

/**
 * Runs `test`, with some of the script's functions replaced.
 *
 * @param {Object<string, function>} [replaced={}] - Functions, by name, that stand in for the script's own
 * @returns {string[]} Its lines of verdicts and sum
 */
function runTest(replaced = {}) {
  const lines = [];
  const { script } = loadMenu(
    { tabs: { Prices: [['=getTokenCurrentPrice("pulse", "0x1")']] } },
    {},
    {
      fetchSync: () => ({
        failure: "Service invoked too many times for one day: urlfetch.",
      }),
      log: ({ text }) => lines.push(text),
      services: { ADDRESS_CHECKS },
    },
  );
  script.cleanUpErrors();
  Object.assign(script, replaced);
  lines.length = 0;
  script.test();
  return lines.filter((line) => VERDICT_LINE.test(line));
}

describe("the test to run in Apps Script", () => {
  it("passes each check whose call gives what it should, and sums them up", () => {
    const lines = runTest({
      getTokenCurrentPrice: () => 0.005,
      getTokenCurrentFDV: () => 2000000,
      dexToolsGetTokenPrice: () => 0.005,
      dexToolsGetTokenFDV: () => 2000000,
      getCryptoPrice: (token, time) => {
        if (time.startsWith("2099"))
          return "No data available for future dates";
        return token === "btc" ? 90000 : "No data available from any source";
      },
    });
    assert.equal(lines.length, 16);
    assert.ok(lines.slice(0, 14).every((line) => line.startsWith("PASS: ")));
    assert.deepEqual(lines.slice(14), [
      "Summary: 14 passed, 0 failed, 0 not checked, of 14",
      "Overall: ALL PASSED",
    ]);
  });

  it("counts a check as not checked, neither passed nor failed, when its call gets the busy message or the daily quota's, as when Apps Script refuses every request", () => {
    const lines = runTest();
    assert.ok(
      lines.includes(
        "NOT CHECKED: getCryptoPrice, a coin no source knows: gave ⌛ Daily request quota used up: Clean up errors later",
      ),
    );
    assert.ok(
      lines.includes(
        "PASS: getCryptoPrice, a time to come: gave No data available for future dates",
      ),
    );
    assert.deepEqual(lines.slice(-2), [
      "Summary: 7 passed, 0 failed, 7 not checked, of 14",
      "Overall: NONE FAILED, SOME NOT CHECKED: run test again later",
    ]);
  });

  it("passes a coin no source knows when getCryptoPrice gives its answer from the cache, as on a run within 5 minutes of another", () => {
    const lines = runTest({
      getCryptoPrice: () => "No data available (cached)",
    });
    assert.ok(
      lines.includes(
        "PASS: getCryptoPrice, a coin no source knows: gave No data available (cached)",
      ),
    );
  });

  it("counts a check as failed when its call gives any other message, or throws", () => {
    const lines = runTest({
      getCryptoPrice: () => "⚠️ API error – check logs",
      getSeaCreatureSize: () => {
        throw new Error("broken");
      },
    });
    assert.ok(
      lines.includes(
        "FAIL: getCryptoPrice, a coin no source knows: gave ⚠️ API error – check logs",
      ),
    );
    assert.ok(
      lines.includes(
        "FAIL: getSeaCreatureSize, 0.05% of the fully diluted total: gave an error: Error: broken",
      ),
    );
    assert.deepEqual(lines.slice(-2), [
      "Summary: 5 passed, 4 failed, 5 not checked, of 14",
      "Overall: SOME FAILED",
    ]);
  });
});
