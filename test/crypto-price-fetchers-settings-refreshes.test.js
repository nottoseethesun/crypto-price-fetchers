/**
 * Tests for src/crypto-price-fetchers-settings.gs and the menu's
 * `refreshPrices_`, part two: a refresh cut short, which the next refresh
 * finishes, and the one after starts again; Refresh on Open and
 * Auto-refresh never at once; Auto-refresh passing over young prices; and
 * each person's triggers. Part one is
 * `crypto-price-fetchers-settings.test.js`.
 * @module test/crypto-price-fetchers-settings-refreshes.test
 *
 * The files run unchanged under Node, as in the built file, against a
 * spreadsheet held in memory (`helpers/menu-script.js`). Where time
 * counts, the script's clock is the test's, and each formula the script
 * writes moves it on 4 seconds, so a block of 20 cells takes 160 seconds
 * and two blocks fit in a run's 300.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadMenu } from "./helpers/menu-script.js";

/** The settings as shipped. */
const SHIPPED = Object.freeze({
  refreshOnOpen: true,
  refreshOnOpenMinutes: 720,
  lastGoodPrice: false,
  lastGoodPriceTab: "",
  lastGoodPriceColumn: "J",
  autoRefresh: false,
  autoRefreshMinutes: 720,
});

/** A minute, in milliseconds. */
const MINUTE = 60000;

/**
 * A price-now formula, told apart from the others by its token.
 *
 * @param {number} n - The token's number
 * @returns {string} The formula
 */
const priceOf = (n) => `=getTokenCurrentPrice("pulse", "0x${n}")`;

/**
 * Loads the menu with its clock in the test's hands.
 *
 * @param {Object} spreadsheet - The stand-in spreadsheet's options (`standInSpreadsheet`)
 * @returns {{script: Object, sheet: Object, clock: {now: number}}} The script, the spreadsheet and the clock, which the test may move on
 */
function loadTimed(spreadsheet) {
  const clock = { now: Date.UTC(2026, 11, 8, 12) };
  const { script, sheet } = loadMenu({
    ...spreadsheet,
    evaluate: () => 1.5,
    onSetFormula: () => {
      clock.now += 4000;
    },
  });
  vm.runInContext("(read) => { Date.now = read; }", script)(() => clock.now);
  return { script, sheet, clock };
}

/**
 * The script's properties.
 *
 * @param {Object} script - The script's context
 * @returns {Object} Apps Script's store of the script's properties
 */
const propertiesOf = (script) => script.PropertiesService.getScriptProperties();

describe("a refresh cut short", () => {
  /** A tab of 60 prices now, of which one run reaches 40. */
  const SIXTY = {
    tabs: { Prices: Array.from({ length: 60 }, (_, n) => [priceOf(n)]) },
  };

  it("is gone on with at the next refresh, from the first cell it left to the last, and keeps the prices' age once the round has reached the last cell, so Refresh on Open then waits for that age", () => {
    const { script, sheet, clock } = loadTimed(SIXTY);
    const began = clock.now;
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A40"), 1);
    assert.equal(sheet.runsOf("Prices!A41"), 0);
    assert.equal(propertiesOf(script).getProperty("pricesRefreshedAt"), null);
    clock.now += 60 * MINUTE;
    script.refreshOnOpen();
    assert.deepEqual(
      ["Prices!A1", "Prices!A40", "Prices!A41", "Prices!A60"].map((key) =>
        sheet.runsOf(key),
      ),
      [1, 1, 1, 1],
    );
    assert.equal(
      propertiesOf(script).getProperty("pricesRefreshedAt"),
      String(began),
    );
    clock.now += 60 * MINUTE;
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
  });

  it("is finished by the menu's Refresh, chosen again, which runs only the cells left and says none is left, and the Refresh chosen after that starts at the first cell", () => {
    const { script, sheet } = loadTimed(SIXTY);
    const runsOf = (keys) => keys.map((key) => sheet.runsOf(`Prices!${key}`));
    script.refreshCurrentPrices();
    script.refreshCurrentPrices();
    assert.deepEqual(runsOf(["A1", "A40", "A41", "A60"]), [1, 1, 1, 1]);
    assert.deepEqual(
      sheet.record.toasts.map((toast) => toast.message),
      [
        "ran 40 cells again; 20 more cells did not fit in Google's time for one run; choose the item again for them.",
        "ran 20 cells again.",
      ],
    );
    script.refreshCurrentPrices();
    assert.deepEqual(runsOf(["A1", "A40", "A41", "A60"]), [2, 2, 1, 1]);
  });
});

describe("Refresh on Open and Auto-refresh", () => {
  it("run no cell while another refresh holds the spreadsheet's lock, and free the lock they take", () => {
    const { script, sheet } = loadTimed({ tabs: { Prices: [[priceOf(1)]] } });
    script.saveCryptoPriceFetchersSettings({ ...SHIPPED, autoRefresh: true });
    const held = { tryLock: () => false, releaseLock: () => {} };
    script.LockService = { getDocumentLock: () => held };
    script.refreshOnOpen();
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 0);
    let freed = 0;
    script.LockService = {
      getDocumentLock: () => ({
        tryLock: () => true,
        releaseLock: () => {
          freed += 1;
        },
      }),
    };
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    assert.equal(freed, 1);
  });

  it("Auto-refresh passes over prices younger than its interval less a minute, as after a Refresh", () => {
    const { script, sheet, clock } = loadTimed({
      tabs: { Prices: [[priceOf(1)]] },
    });
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      autoRefresh: true,
      autoRefreshMinutes: 60,
    });
    script.refreshCurrentPrices();
    clock.now += 58 * MINUTE;
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    clock.now += 2 * MINUTE;
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 2);
  });
});

describe("each person's triggers", () => {
  /**
   * The project's triggers, each as its function and kind, with a timer's
   * minutes.
   *
   * @param {Object} sheet - The stand-in spreadsheet
   * @returns {Array<Array<(string|number)>>} The triggers
   */
  const triggersOf = (sheet) =>
    sheet.record.triggers.map((trigger) =>
      trigger.kind === "timer"
        ? [trigger.functionName, trigger.kind, trigger.minutes]
        : [trigger.functionName, trigger.kind],
    );

  it("are made again at the saved interval by the next item when a save's trigger step failed, or when this person's timer was made at another interval", () => {
    const { script, sheet } = loadMenu({ tabs: { Prices: [[priceOf(1)]] } });
    script.saveCryptoPriceFetchersSettings({ ...SHIPPED, autoRefresh: true });
    const { getProjectTriggers } = sheet.ScriptApp;
    sheet.ScriptApp.getProjectTriggers = () => {
      throw new Error("Service error: ScriptApp");
    };
    assert.throws(
      () =>
        script.saveCryptoPriceFetchersSettings({
          ...SHIPPED,
          autoRefresh: true,
          autoRefreshMinutes: 5,
        }),
      /Service error: ScriptApp/,
    );
    sheet.ScriptApp.getProjectTriggers = getProjectTriggers;
    assert.deepEqual(triggersOf(sheet).at(-1), ["autoRefresh", "timer", 720]);
    script.cleanUpErrors();
    assert.deepEqual(triggersOf(sheet), [
      ["refreshOnOpen", "open"],
      ["autoRefresh", "timer", 5],
    ]);
    sheet.record.triggers.at(-1).minutes = 720;
    script.PropertiesService.getUserProperties().setProperty(
      "autoRefreshTimerMinutes",
      "720",
    );
    script.refreshCurrentPrices();
    assert.deepEqual(triggersOf(sheet), [
      ["refreshOnOpen", "open"],
      ["autoRefresh", "timer", 5],
    ]);
  });

  it("keep one trigger of Refresh on Open, removing any more", () => {
    const { script, sheet } = loadMenu({ tabs: { Prices: [[priceOf(1)]] } });
    script.cleanUpErrors();
    sheet.record.triggers.push({ ...sheet.record.triggers[0] });
    script.cleanUpErrors();
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
  });
});
