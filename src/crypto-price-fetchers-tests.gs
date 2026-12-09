/**
 * Crypto Price Fetchers – the test to run in Apps Script
 *
 * PURPOSE
 *   The last of the repo's own parts of the one file the build step gives:
 *   `test`, the one test to run, from the Apps Script editor. It touches
 *   each of the repo's own parts of the file once, against the real
 *   services and the spreadsheet it runs in, and changes neither: a price
 *   now and an FDV,
 *   from the ranked services and from DexTools; a price on X1, from
 *   x1.ninja; a past price, and the messages for a coin no source knows
 *   and for a time to come; getSeaCreatureSize; useBestPrice; the saved
 *   settings; the Settings dialog's page; the triggers; and the menu's
 *   search for price cells. The repo's Node tests check each part in full;
 *   `test` shows that each one works in a real spreadsheet, with its keys.
 *
 *   Each check passes or fails. A check whose call gets the busy message
 *   or the daily quota's, as when Apps Script refuses its requests, is not
 *   checked: the services gave it no answer. The log gives each check's
 *   verdict and what its call gave, then the sum.
 *
 * NODE
 *
 *   No Node version loads this file. The repo's tests run `test` against
 *   stand-in services (`test/crypto-price-fetchers-tests.test.js`).
 *
 * PROJECT & LICENSE INFORMATION
 *
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License. Use at your own risk.
 */

// Declared in the built file's other parts, which hold all it checks:
/* global getTokenCurrentPrice, getTokenCurrentFDV, dexToolsGetTokenPrice, dexToolsGetTokenFDV, getCryptoPrice, getSeaCreatureSize, useBestPrice, readSettings_, settingsProblems_, settingsPage_, tabNames_, findCalls_, PRICE_CALLS, OPEN_FUNCTION, TIMER_FUNCTION, DEXTOOLS_BUSY_MESSAGES, DEXTOOLS_QUOTA_MESSAGES, EXCHANGE_BUSY_MESSAGES, EXCHANGE_QUOTA_MESSAGES */

/** A check's verdicts. */
const TEST_VERDICTS = Object.freeze({
  PASS: "PASS",
  FAIL: "FAIL",
  NOT_CHECKED: "NOT CHECKED",
});

/** HEX's contract, on PulseChain. */
const TEST_HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** wXNT's mint on X1, and its pool, which x1.ninja prices. */
const TEST_WXNT = Object.freeze({
  MINT: "So11111111111111111111111111111111111111112",
  POOL: "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR",
});

/** Whether a value is a number above 0. */
const TEST_ABOVE_0 = (value) => typeof value === "number" && value > 0;

/**
 * One check of `test`.
 *
 * @typedef {Object} TestCheck
 * @property {string} name  What it checks
 * @property {function(): *} run  Its call
 * @property {function(*): boolean} passes  Whether what the call gave passes
 */

/**
 * The checks `test` runs, in order.
 *
 * @type {TestCheck[]}
 */
const TEST_CHECKS = Object.freeze([
  {
    name: "getTokenCurrentPrice, HEX on PulseChain",
    run: () => getTokenCurrentPrice("pulse", TEST_HEX),
    passes: TEST_ABOVE_0,
  },
  {
    name: "getTokenCurrentFDV, HEX on PulseChain",
    run: () => getTokenCurrentFDV("pulse", TEST_HEX),
    passes: TEST_ABOVE_0,
  },
  {
    name: "getTokenCurrentPrice, wXNT's pool on X1",
    run: () => getTokenCurrentPrice("x1", TEST_WXNT.MINT, TEST_WXNT.POOL),
    passes: TEST_ABOVE_0,
  },
  {
    name: "dexToolsGetTokenPrice, HEX on PulseChain",
    run: () => dexToolsGetTokenPrice("pulse", TEST_HEX),
    passes: TEST_ABOVE_0,
  },
  {
    name: "dexToolsGetTokenFDV, HEX on PulseChain",
    run: () => dexToolsGetTokenFDV("pulse", TEST_HEX),
    passes: TEST_ABOVE_0,
  },
  {
    name: "getCryptoPrice, BTC's high at 2026-01-01 00:00 UTC",
    run: () => getCryptoPrice("btc", "2026-01-01 00:00:00", "UTC", "high"),
    passes: TEST_ABOVE_0,
  },
  {
    name: "getCryptoPrice, a coin no source knows",
    run: () =>
      getCryptoPrice("zzzzzzfake", "2026-02-08 12:00:00", "UTC", "high"),
    passes: (value) =>
      typeof value === "string" &&
      (value.startsWith("No data available from any source") ||
        value === "No data available (cached)"),
  },
  {
    name: "getCryptoPrice, a time to come",
    run: () => getCryptoPrice("btc", "2099-01-01 00:00:00", "UTC", "high"),
    passes: (value) =>
      typeof value === "string" &&
      value.startsWith("No data available for future dates"),
  },
  {
    name: "getSeaCreatureSize, 0.05% of the fully diluted total",
    run: () => getSeaCreatureSize(0.0005),
    passes: (value) => value === "🐬 Dabbing Dolphin",
  },
  {
    name: "useBestPrice, a busy price now and a last good price",
    run: () => useBestPrice("⌛ Busy: Clean up errors", 1.5),
    passes: (value) => value === 1.5,
  },
  {
    name: "the saved settings, held to their rules",
    run: () => settingsProblems_(readSettings_(), tabNames_()),
    passes: (problems) => problems.length === 0,
  },
  {
    name: "the Settings dialog's page",
    run: () =>
      settingsPage_(readSettings_(), tabNames_()).includes(
        'id="lastGoodPriceColumn"',
      ),
    passes: (shown) => shown === true,
  },
  {
    name: "the triggers the settings call for, which a menu item makes",
    run: () => {
      const settings = readSettings_();
      const handlers = ScriptApp.getProjectTriggers().map((trigger) =>
        trigger.getHandlerFunction(),
      );
      return (
        settings.refreshOnOpen === handlers.includes(OPEN_FUNCTION) &&
        settings.autoRefresh === handlers.includes(TIMER_FUNCTION)
      );
    },
    passes: (followed) => followed === true,
  },
  {
    name: "the menu's search for price cells, in every tab",
    run: () =>
      findCalls_(
        SpreadsheetApp.getActiveSpreadsheet().getSheets(),
        PRICE_CALLS.any,
        null,
      ).length,
    passes: (count) => Number.isInteger(count),
  },
]);

/**
 * The one test to run, from the Apps Script editor: runs each check of
 * `TEST_CHECKS`, logging its verdict and what its call gave, then logs the
 * sum.
 *
 * @return {void}
 */
function test() {
  console.log(`Crypto Price Fetchers – test, ${new Date().toISOString()}`);
  const verdicts = TEST_CHECKS.map((check) => testOne_(check));
  const { PASS, FAIL, NOT_CHECKED } = TEST_VERDICTS;
  const count = (verdict) => verdicts.filter((each) => each === verdict).length;
  console.log(
    `Summary: ${count(PASS)} passed, ${count(FAIL)} failed, ${count(NOT_CHECKED)} not checked, of ${verdicts.length}`,
  );
  let overall = "ALL PASSED";
  if (count(FAIL) > 0) overall = "SOME FAILED";
  else if (count(NOT_CHECKED) > 0) {
    overall = "NONE FAILED, SOME NOT CHECKED: run test again later";
  }
  console.log(`Overall: ${overall}`);
}

/**
 * Runs one check, and logs its verdict and what its call gave.
 *
 * @param {TestCheck} check - The check
 * @return {string} Its verdict, of `TEST_VERDICTS`
 */
function testOne_(check) {
  const { PASS, FAIL, NOT_CHECKED } = TEST_VERDICTS;
  let gave;
  let verdict;
  try {
    gave = check.run();
    if (testUnanswered_(gave)) verdict = NOT_CHECKED;
    else verdict = check.passes(gave) ? PASS : FAIL;
  } catch (error) {
    gave = `an error: ${error}`;
    verdict = FAIL;
  }
  console.log(`${verdict}: ${check.name}: gave ${testWords_(gave)}`);
  return verdict;
}

/**
 * Whether a call gave the busy message or the daily quota's, of either
 * price script, as when Apps Script refuses its requests: the services
 * gave it no answer, so its check is not checked.
 *
 * @param {*} value - What the call gave
 * @return {boolean} True for such a message
 */
function testUnanswered_(value) {
  return (
    typeof value === "string" &&
    [
      DEXTOOLS_BUSY_MESSAGES,
      DEXTOOLS_QUOTA_MESSAGES,
      EXCHANGE_BUSY_MESSAGES,
      EXCHANGE_QUOTA_MESSAGES,
    ].some((messages) => Object.values(messages).includes(value))
  );
}

/**
 * What a call gave, in 80 characters at most, for the log.
 *
 * @param {*} value - What the call gave
 * @return {string} It, as JSON unless it is text
 */
function testWords_(value) {
  const words =
    typeof value === "string" ? value : String(JSON.stringify(value));
  return words.length > 80 ? `${words.slice(0, 79)}…` : words;
}
