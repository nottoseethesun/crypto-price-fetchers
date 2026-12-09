/**
 * Tests of `util/migration/migrate-to-current-price-functions.gs`, which renames,
 * in every formula of a spreadsheet, each call of dexToolsGetTokenPrice and
 * dexToolsGetTokenFDV to getTokenCurrentPrice and getTokenCurrentFDV: the
 * calls it renames and those it leaves, what it writes and says, and its
 * preview, which writes nothing.
 * @module test/migrate-to-current-price-functions.test
 *
 * The file runs unchanged under Node, loaded into one project with the
 * menu's and the two price scripts' files, as the build joins them, so a
 * top-level name it shared with them would stop the load. It gets the
 * runner's services and a spreadsheet held in memory
 * (`helpers/stand-in-spreadsheet.js`), which records each formula written
 * and each message shown.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createAppsScriptServices } from "../apps-script-runner/apps-script-services.js";
import { loadAppsScript } from "../apps-script-runner/load-apps-script.js";
import { standInSpreadsheet } from "./helpers/stand-in-spreadsheet.js";

/** The menu's three files and the price scripts', in the build's order, then the migration's. */
const SCRIPT_FILES = [
  "../src/crypto-price-fetchers-menu.gs",
  "../src/crypto-price-fetchers-settings.gs",
  "../src/crypto-price-fetchers-settings-page.gs",
  "../crypto-price-fetchers/src/crypto-price-fetchers.gs",
  "../crypto-price-fetchers/src/crypto-price-fetchers-current.gs",
  "../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime.gs",
  "../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-requests.gs",
  "../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-sources.gs",
  "../util/migration/migrate-to-current-price-functions.gs",
].map((file) => ({
  source: fs.readFileSync(new URL(file, import.meta.url), "utf8"),
  filename: file.slice(3),
}));

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** Wrapped XNT's mint on X1, and its pool with USDC.X. */
const X1_TOKEN_AND_POOL =
  '"So11111111111111111111111111111111111111112", {{"CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 0}}';

/**
 * Two tabs whose formulas call the old functions in the ways a sheet may,
 * beside formulas and values the migration leaves as they are.
 */
const TABS = Object.freeze({
  Prices: [
    [`=dexToolsGetTokenPrice("ether", "${USDC}", B1, 600)`],
    ['=DEXTOOLSGETTOKENFDV("pulse", C2)'],
    [
      '=dexToolsGetTokenPrice("pulse", D3) / dextoolsgettokenprice ("pulse", D4)',
    ],
    ["=myDexToolsGetTokenPrice(1)"],
    ['=CONCAT("dexToolsGetTokenPrice(", A1)'],
    ['=getCryptoPrice("btc", A1)'],
    [42],
  ],
  Other: [["", `=dexToolsGetTokenFDV("x1", ${X1_TOKEN_AND_POOL})`]],
});

/** The formulas the migration writes for TABS, by cell, in order. */
const RENAMED = Object.freeze([
  ["Prices!A1", `=getTokenCurrentPrice("ether", "${USDC}", B1, 600)`],
  ["Prices!A2", '=getTokenCurrentFDV("pulse", C2)'],
  [
    "Prices!A3",
    '=getTokenCurrentPrice("pulse", D3) / getTokenCurrentPrice ("pulse", D4)',
  ],
  ["Other!B1", `=getTokenCurrentFDV("x1", ${X1_TOKEN_AND_POOL})`],
]);

/**
 * Loads the migration, with the scripts it joins, against a spreadsheet of
 * the tabs given.
 *
 * @param {Object<string, Array<Array<*>>>} tabs - Each tab's rows, by its name (`standInSpreadsheet`)
 * @returns {{script: Object, sheet: Object}} The loaded scripts, and the stand-in spreadsheet with its record
 */
function loadMigration(tabs) {
  const sheet = standInSpreadsheet({ tabs });
  const services = createAppsScriptServices({
    fetchSync: () => ({ failure: "the migration asks nothing of the web" }),
    sleep: () => {},
  });
  const script = loadAppsScript(SCRIPT_FILES, {
    ...services,
    SpreadsheetApp: sheet.SpreadsheetApp,
    HtmlService: sheet.HtmlService,
    ScriptApp: sheet.ScriptApp,
  });
  return { script, sheet };
}

/**
 * The formulas written, by cell, in order.
 *
 * @param {Object} sheet - The stand-in spreadsheet
 * @returns {Array<[string, string]>} Each write's cell, as `Tab!A1`, and formula
 */
const written = (sheet) =>
  sheet.record.formulasWritten.map((write) => [
    `${write.tab}!${write.a1}`,
    write.formula,
  ]);

describe("util/migration/migrate-to-current-price-functions.gs", () => {
  it("renames each call of dexToolsGetTokenPrice and dexToolsGetTokenFDV, in any letter case, in every tab, keeping the arguments, and leaves a longer name, text in quotes and the other cells unwritten", () => {
    const { script, sheet } = loadMigration(TABS);
    const said = "Renamed the calls in 4 formulas: Prices: 3, Other: 1.";
    assert.equal(script.migrateToCurrentPriceFunctions(), said);
    assert.deepEqual(written(sheet), RENAMED);
    assert.deepEqual(sheet.record.toasts, [
      {
        message: said,
        title: "Migration to the current-price functions",
        seconds: 10,
      },
    ]);
  });

  it("previews the same change, writing nothing", () => {
    const { script, sheet } = loadMigration(TABS);
    const said = "Would rename the calls in 4 formulas: Prices: 3, Other: 1.";
    assert.equal(script.previewCurrentPriceMigration(), said);
    assert.deepEqual(written(sheet), []);
    assert.equal(sheet.record.toasts[0].message, said);
  });

  it("says so when no formula calls the old functions, writing nothing", () => {
    const { script, sheet } = loadMigration({
      Prices: [['=getTokenCurrentPrice("ether", A1)'], [7]],
    });
    assert.equal(
      script.migrateToCurrentPriceFunctions(),
      "No formula calls dexToolsGetTokenPrice or dexToolsGetTokenFDV.",
    );
    assert.deepEqual(written(sheet), []);
  });
});
