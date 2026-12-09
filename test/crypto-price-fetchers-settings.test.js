/**
 * Tests for src/crypto-price-fetchers-settings.gs: the Settings dialog,
 * which the menu's ⚙️ Settings item shows, and what its settings do:
 * Refresh on Open, Auto-refresh and Last Good Price, with useBestPrice.
 * The page's own script is tested in
 * `crypto-price-fetchers-settings-page.test.js`.
 * @module test/crypto-price-fetchers-settings.test
 *
 * The file runs unchanged under Node, with the menu's file and the price
 * scripts, as in the built file, against a spreadsheet held in memory,
 * which records the project's triggers (`helpers/menu-script.js`). A value
 * the script gives is read through JSON, since it comes from the script's
 * own `vm` context.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadMenu } from "./helpers/menu-script.js";

/** A current price, as a cell calls for it. */
const PRICE = '=dexToolsGetTokenPrice("pulse", "0x1")';

/** A past price, as a cell calls for it. */
const PAST = '=getCryptoPrice("btc", "2026-01-15 14:30:00", "UTC", "high")';

/** A tab of one price now and one past price. */
const PRICES = { tabs: { Prices: [[PRICE, PAST]] } };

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

/** The key, in the script cache, of the price scripts' refusal for the daily quota. */
const QUOTA_KEY = "urlfetchQuotaUsedUp";

/** A minute, in milliseconds. */
const MINUTE = 60000;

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

/**
 * The settings the script reads now.
 *
 * @param {Object} script - The script's context
 * @returns {Object} The settings
 */
const settingsOf = (script) =>
  JSON.parse(JSON.stringify(script.readSettings_()));

/**
 * The script's properties.
 *
 * @param {Object} script - The script's context
 * @returns {Object} Apps Script's store of the script's properties
 */
const propertiesOf = (script) => script.PropertiesService.getScriptProperties();

/**
 * The timer of earlier builds, as the project holds it after a paste.
 *
 * @returns {Object} The trigger
 */
const earlierTimer = () => ({
  functionName: "retryBusyCells",
  kind: "timer",
  minutes: 5,
  getHandlerFunction: () => "retryBusyCells",
});

/**
 * The words of each label and legend of a page, in order.
 *
 * @param {string} html - The page
 * @returns {string[]} The words
 */
const wordsOf = (html) =>
  [...html.matchAll(/<(?:label for="[^"]+"|legend)>([^<]+)</g)].map(
    (match) => match[1],
  );

describe("the Settings dialog", () => {
  it("shows Refresh on Open first, on at 12 hours old, Last Good Price, off, at the first tab, and Auto-refresh last, off, at 12 hours, the fields of each setting that is off turned off, in a dialog the sheet waits behind", () => {
    const { script, sheet } = loadMenu({
      tabs: { Prices: [[PRICE]], Trades: [[PAST]] },
    });
    script.showCryptoPriceFetchersSettings();
    const [dialog] = sheet.record.dialogs;
    assert.equal(dialog.title, "Crypto Price Fetchers – Settings");
    assert.equal(dialog.modal, true);
    assert.deepEqual([dialog.output.width, dialog.output.height], [480, 620]);
    assert.deepEqual(wordsOf(dialog.html), [
      "Refresh on Open",
      "If data is this old or more:",
      "5 minutes old",
      "10 minutes old",
      "1 hour old",
      "6 hours old",
      "12 hours old",
      "Last Good Price",
      "Where:",
      "Tab:",
      "Column:",
      "Auto-refresh",
      "Every:",
      "5 minutes",
      "10 minutes",
      "1 hour",
      "12 hours",
    ]);
    const checked = [...dialog.html.matchAll(/id="([^"]+)"[^>]* checked>/g)];
    assert.deepEqual(
      checked.map((match) => match[1]),
      ["refreshOnOpen", "refreshOnOpenMinutes-720", "autoRefreshMinutes-720"],
    );
    assert.match(
      dialog.html,
      /<fieldset class="choices" id="refreshOnOpen-choices">/,
    );
    assert.match(
      dialog.html,
      /<fieldset class="choices" id="lastGoodPrice-choices" disabled>/,
    );
    assert.match(
      dialog.html,
      /<fieldset class="choices" id="autoRefresh-choices" disabled>/,
    );
    assert.match(
      dialog.html,
      /<option value="Prices" selected>Prices<\/option><option value="Trades">Trades<\/option>/,
    );
  });

  it("saves the settings, sets the triggers by them, says what is on, and shows them when it opens again", () => {
    const { script, sheet } = loadMenu(PRICES);
    const settings = {
      ...SHIPPED,
      refreshOnOpen: false,
      refreshOnOpenMinutes: 60,
      autoRefresh: true,
      autoRefreshMinutes: 10,
    };
    script.saveCryptoPriceFetchersSettings(settings);
    assert.deepEqual(settingsOf(script), settings);
    assert.deepEqual(triggersOf(sheet), [["autoRefresh", "timer", 10]]);
    assert.deepEqual(sheet.record.toasts, [
      {
        message:
          "Refresh on Open: off. Last Good Price: off. Auto-refresh: every 10 minutes.",
        title: "Settings saved",
        seconds: 10,
      },
    ]);
    script.saveCryptoPriceFetchersSettings(SHIPPED);
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
    assert.equal(
      sheet.record.toasts[1].message,
      "Refresh on Open: on, for prices 12 hours old or more. Last Good Price: off. Auto-refresh: off.",
    );
    script.saveCryptoPriceFetchersSettings(settings);
    script.showCryptoPriceFetchersSettings();
    const checked = [
      ...sheet.record.dialogs[0].html.matchAll(/id="([^"]+)"[^>]* checked>/g),
    ];
    assert.deepEqual(
      checked.map((match) => match[1]),
      ["refreshOnOpenMinutes-60", "autoRefresh", "autoRefreshMinutes-10"],
    );
  });

  it("makes Auto-refresh's timer again only when its interval changes, by the hour from an hour up", () => {
    const { script, sheet } = loadMenu(PRICES);
    const timer = () =>
      sheet.record.triggers.find(
        (trigger) => trigger.functionName === "autoRefresh",
      );
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      autoRefresh: true,
      autoRefreshMinutes: 60,
    });
    const first = timer();
    assert.equal(first.minutes, 60);
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      refreshOnOpenMinutes: 5,
      autoRefresh: true,
      autoRefreshMinutes: 60,
    });
    assert.equal(timer(), first);
    script.saveCryptoPriceFetchersSettings({ ...SHIPPED, autoRefresh: true });
    assert.notEqual(timer(), first);
    assert.equal(timer().minutes, 720);
    assert.equal(sheet.record.triggers.length, 2);
  });

  it("refuses settings that have a problem, naming every one at once, and changes nothing", () => {
    const { script, sheet } = loadMenu(PRICES);
    assert.throws(
      () =>
        script.saveCryptoPriceFetchersSettings({
          refreshOnOpen: "yes",
          refreshOnOpenMinutes: 7,
          lastGoodPrice: false,
          lastGoodPriceTab: 3,
          lastGoodPriceColumn: "J1",
          autoRefresh: false,
          colour: 1,
        }),
      (error) => {
        assert.equal(
          error.message,
          [
            "colour is not a setting the script reads",
            'refreshOnOpen must be true or false; it is "yes"',
            "refreshOnOpenMinutes must be 5, 10, 60, 360 or 720; it is 7",
            "lastGoodPriceTab must be a tab's name; it is 3",
            `lastGoodPriceColumn must be a column's letters, from A to ZZZ, or nothing; it is "J1"`,
            "autoRefreshMinutes is missing",
          ].join("\n"),
        );
        return true;
      },
    );
    assert.throws(
      () => script.saveCryptoPriceFetchersSettings(null),
      /The settings must be an object of settings/,
    );
    assert.equal(propertiesOf(script).getProperty("settings"), null);
    assert.deepEqual(sheet.record.triggers, []);
    assert.deepEqual(sheet.record.toasts, []);
  });

  it("passes over a saved value a setting does not take, and saved settings that are not a JSON object", () => {
    const { script } = loadMenu(PRICES);
    propertiesOf(script).setProperty(
      "settings",
      JSON.stringify({
        refreshOnOpen: false,
        refreshOnOpenMinutes: 7,
        retired: true,
      }),
    );
    assert.deepEqual(settingsOf(script), { ...SHIPPED, refreshOnOpen: false });
    propertiesOf(script).setProperty("settings", "[1]");
    assert.deepEqual(settingsOf(script), SHIPPED);
    propertiesOf(script).setProperty("settings", "{");
    assert.deepEqual(settingsOf(script), SHIPPED);
  });
});

describe("the triggers", () => {
  it("are made by the first item, Refresh on Open's as shipped, which removes the timer of earlier builds, and are not made twice", () => {
    const { script, sheet } = loadMenu(PRICES);
    sheet.record.triggers.push(earlierTimer());
    script.cleanUpErrors();
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
    script.showCryptoPriceFetchersHelp();
    script.refreshCurrentPrices();
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
  });

  it("are set by the timer of earlier builds at its first run after the paste, which removes it and runs no cell", () => {
    const { script, sheet } = loadMenu(PRICES);
    sheet.record.triggers.push(earlierTimer());
    script.retryBusyCells();
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
    assert.equal(sheet.runsOf("Prices!A1"), 0);
    assert.equal(sheet.runsOf("Prices!B1"), 0);
  });

  it("stay as they are where none can be made, as when the spreadsheet opens, and How To Get Started still shows", () => {
    const { script, sheet } = loadMenu(PRICES);
    sheet.ScriptApp.getProjectTriggers = () => {
      throw new Error("You do not have permission to call getProjectTriggers");
    };
    script.onOpen();
    assert.deepEqual(sheet.record.triggers, []);
    assert.equal(
      sheet.record.dialogs[0].title,
      "Crypto Price Fetchers – How To Get Started",
    );
  });

  it("keep Refresh on Open's trigger off once it is turned off, whatever item runs, until it is turned on again", () => {
    const { script, sheet } = loadMenu(PRICES);
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      refreshOnOpen: false,
    });
    script.refreshCurrentPrices();
    script.showCryptoPriceFetchersUserManual();
    assert.deepEqual(sheet.record.triggers, []);
    script.saveCryptoPriceFetchersSettings(SHIPPED);
    assert.deepEqual(triggersOf(sheet), [["refreshOnOpen", "open"]]);
  });
});

describe("Refresh on Open", () => {
  it("refreshes the prices now, and no past price, when they are as old as the age chosen or older, says so at the bottom right, and keeps the time", () => {
    const { script, sheet } = loadMenu(PRICES);
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    assert.equal(sheet.runsOf("Prices!B1"), 0);
    assert.deepEqual(sheet.record.toasts, [
      { message: "ran 1 cell again.", title: "Refresh on Open", seconds: 10 },
    ]);
    const kept = Number(propertiesOf(script).getProperty("pricesRefreshedAt"));
    assert.ok(Date.now() - kept < MINUTE);
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    const at = (minutesAgo) =>
      propertiesOf(script).setProperty(
        "pricesRefreshedAt",
        String(Date.now() - minutesAgo * MINUTE),
      );
    at(719);
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    at(720);
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 2);
  });

  it("reads the age saved, and runs no cell while it is off or while the price scripts keep Apps Script's refusal for its daily quota", () => {
    const { script, sheet } = loadMenu(PRICES);
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      refreshOnOpenMinutes: 5,
    });
    const sixMinutesAgo = () =>
      propertiesOf(script).setProperty(
        "pricesRefreshedAt",
        String(Date.now() - 6 * MINUTE),
      );
    sixMinutesAgo();
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    sixMinutesAgo();
    const cache = script.CacheService.getScriptCache();
    cache.put(QUOTA_KEY, "1", 3600);
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    cache.remove(QUOTA_KEY);
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      refreshOnOpen: false,
    });
    script.refreshOnOpen();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
  });
});

describe("Auto-refresh", () => {
  it("refreshes every price-now cell, busy ones among them, and no past price, with its message in the log only, and keeps the time", () => {
    const { script, sheet } = loadMenu({
      tabs: {
        Prices: [
          [
            { formula: PRICE, display: "⌛ Busy: Clean up errors" },
            PAST,
            '=dexToolsGetTokenFDV("pulse", "0x1")',
          ],
        ],
      },
    });
    script.saveCryptoPriceFetchersSettings({ ...SHIPPED, autoRefresh: true });
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
    assert.equal(sheet.runsOf("Prices!B1"), 0);
    assert.equal(sheet.runsOf("Prices!C1"), 1);
    assert.deepEqual(
      sheet.record.toasts.map((toast) => toast.title),
      ["Settings saved"],
    );
    assert.match(
      propertiesOf(script).getProperty("pricesRefreshedAt"),
      /^\d+$/,
    );
  });

  it("runs no cell while it is off, or while the price scripts keep Apps Script's refusal for its daily quota", () => {
    const { script, sheet } = loadMenu(PRICES);
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 0);
    script.saveCryptoPriceFetchersSettings({ ...SHIPPED, autoRefresh: true });
    const cache = script.CacheService.getScriptCache();
    cache.put(QUOTA_KEY, "1", 3600);
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 0);
    cache.remove(QUOTA_KEY);
    script.autoRefresh();
    assert.equal(sheet.runsOf("Prices!A1"), 1);
  });
});

describe("the prices' age", () => {
  it("is kept by Refresh when its run reaches every cell, and not when it is cut short", () => {
    const whole = loadMenu(PRICES);
    whole.script.refreshCurrentPrices();
    assert.match(
      propertiesOf(whole.script).getProperty("pricesRefreshedAt"),
      /^\d+$/,
    );
    const cut = loadMenu(
      { tabs: { Prices: [[PRICE], [PRICE]] } },
      { MENU_CONFIG: { RUN_BUDGET_MS: -1 } },
    );
    cut.script.refreshCurrentPrices();
    assert.equal(
      propertiesOf(cut.script).getProperty("pricesRefreshedAt"),
      null,
    );
  });
});

describe("Last Good Price", () => {
  /** Last Good Price on, keeping column J of the tab Prices. */
  const KEEPING = Object.freeze({
    ...SHIPPED,
    lastGoodPrice: true,
    lastGoodPriceTab: "Prices",
    lastGoodPriceColumn: "J",
  });

  /**
   * A row of a tab: its cells from column A, then what column J holds.
   *
   * @param {Array} cells - The cells, A to I at most
   * @param {*} [kept=""] - What column J holds
   * @returns {Array} The row
   */
  const rowOf = (cells, kept = "") => [
    ...cells,
    ...Array(9 - cells.length).fill(""),
    kept,
  ];

  /**
   * A cell whose price-now formula has run.
   *
   * @param {string} token - The token's address, which tells the formulas apart
   * @param {*} value - What it gave
   * @returns {Object} The cell
   */
  const pricedAt = (token, value) => ({
    formula: `=getTokenCurrentPrice("pulsechain", "${token}")`,
    value,
    display: String(value),
  });

  it("is refused while on with a tab the spreadsheet does not have or no column, and takes a column in any letter case, kept in upper case", () => {
    const { script } = loadMenu(PRICES);
    assert.throws(
      () =>
        script.saveCryptoPriceFetchersSettings({
          ...KEEPING,
          lastGoodPriceTab: "Gone",
          lastGoodPriceColumn: "",
        }),
      (error) => {
        assert.equal(
          error.message,
          [
            'lastGoodPriceTab must name a tab of this spreadsheet while lastGoodPrice is true; it is "Gone"',
            "lastGoodPriceColumn must name a column while lastGoodPrice is true",
          ].join("\n"),
        );
        return true;
      },
    );
    script.saveCryptoPriceFetchersSettings({
      ...KEEPING,
      lastGoodPriceColumn: "aj",
    });
    assert.equal(settingsOf(script).lastGoodPriceColumn, "AJ");
    script.saveCryptoPriceFetchersSettings({
      ...SHIPPED,
      lastGoodPriceTab: "Gone",
    });
    assert.equal(settingsOf(script).lastGoodPriceTab, "Gone");
  });

  it("copies, as each run after a save that turns it on ends, each price now above 0 on its tab into its row's cell of its column, only where the row has one price-now cell and that cell holds no formula or text, writing over a number there, and the message counts them", () => {
    const { script, sheet } = loadMenu({
      tabs: {
        Prices: [
          rowOf(["Token", "Price"], "Last Good Price"),
          rowOf(["A", pricedAt("0x2", 1.5)]),
          rowOf(
            ["B", { formula: PRICE, display: "⌛ Busy: Clean up errors" }],
            2,
          ),
          rowOf(["C", pricedAt("0x4", 0)], 3),
          rowOf(["D", pricedAt("0x5", 4.5)], "=B5"),
          rowOf(["E", pricedAt("0x6", 5.5)], "n/a"),
          rowOf(["F", pricedAt("0x7", 6.5), pricedAt("0x8", 7.5)]),
          rowOf([
            "G",
            {
              formula: '=getTokenCurrentFDV("pulsechain", "0x9")',
              value: 9,
              display: "9",
            },
          ]),
          rowOf(["H", pricedAt("0x10", 8.5)], 8.5),
          rowOf(["I", pricedAt("0x11", 10.5)], 1),
        ],
        Other: [rowOf([pricedAt("0x12", 11)])],
      },
    });
    script.saveCryptoPriceFetchersSettings(KEEPING);
    script.cleanUpErrors();
    assert.deepEqual(
      sheet.record.valuesWritten.map((write) => [
        write.tab,
        write.a1,
        write.value,
      ]),
      [
        ["Prices", "J2", 1.5],
        ["Prices", "J10", 10.5],
      ],
    );
    assert.equal(sheet.cellAt("Prices", "J6").value, "n/a");
    assert.deepEqual(sheet.record.toasts.at(-1), {
      message: "ran 1 cell again; kept 2 last good prices.",
      title: "Clean up errors",
      seconds: 10,
    });
  });

  it("says in the run's message why it kept none when the spreadsheet has no tab of its name, and the dialog marks that tab", () => {
    const { script, sheet } = loadMenu({
      tabs: { 'Q&A "1"': [[PRICE]] },
    });
    propertiesOf(script).setProperty(
      "settings",
      JSON.stringify({ ...KEEPING, lastGoodPriceTab: "Gone" }),
    );
    script.refreshCurrentPrices();
    assert.equal(
      sheet.record.toasts[0].message,
      'ran 1 cell again; kept no last good price: the spreadsheet has no tab named "Gone".',
    );
    script.showCryptoPriceFetchersSettings();
    assert.match(
      sheet.record.dialogs[0].html,
      /<option value="Q&amp;A &quot;1&quot;">Q&amp;A &quot;1&quot;<\/option><option value="Gone" selected>Gone \(no such tab\)<\/option>/,
    );
  });
});

describe("useBestPrice", () => {
  it("gives the price now when it is a number above 0, else the last good price when it is, else the price now as it is", () => {
    const { script } = loadMenu(PRICES);
    const busy = "⌛ Busy: Clean up errors";
    assert.equal(script.useBestPrice(1.5, 1.2), 1.5);
    assert.equal(script.useBestPrice(busy, 1.2), 1.2);
    assert.equal(script.useBestPrice(0, 1.2), 1.2);
    assert.equal(script.useBestPrice("#ERROR!", 1.2), 1.2);
    assert.equal(script.useBestPrice("", 1.2), 1.2);
    assert.equal(script.useBestPrice(busy, ""), busy);
    assert.equal(script.useBestPrice(0, 0), 0);
    assert.equal(script.useBestPrice(-1, "1.2"), -1);
  });
});
