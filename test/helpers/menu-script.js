/**
 * The menu's file, its Settings dialog's and the dialog's page's, loaded with the price scripts
 * after them and the test to run in Apps Script, as the built file holds
 * them, against a spreadsheet held in memory, for the tests of the menu,
 * of the Settings dialog and of that test.
 * @module test/helpers/menu-script
 *
 * What: `loadMenu` runs the files unchanged under Node, with the runner's
 * services, the stand-in spreadsheet's (`stand-in-spreadsheet.js`), and a
 * sleep that records each wait and returns at once. A test may give a
 * stand-in web, a log and more services.
 */

import fs from "node:fs";
import { createAppsScriptServices } from "../../apps-script-runner/apps-script-services.js";
import {
  applyConfig,
  loadAppsScript,
} from "../../apps-script-runner/load-apps-script.js";
import { standInSpreadsheet } from "./stand-in-spreadsheet.js";

/** The menu's three files, the price scripts and the test to run in Apps Script, in the built file's order. */
const SCRIPT_FILES = [
  "../../src/crypto-price-fetchers-menu.gs",
  "../../src/crypto-price-fetchers-settings.gs",
  "../../src/crypto-price-fetchers-settings-page.gs",
  "../../crypto-price-fetchers/src/crypto-price-fetchers.gs",
  "../../crypto-price-fetchers/src/crypto-price-fetchers-current.gs",
  "../../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime.gs",
  "../../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-requests.gs",
  "../../fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-sources.gs",
  "../../src/crypto-price-fetchers-tests.gs",
].map((file) => ({
  source: fs.readFileSync(new URL(file, import.meta.url), "utf8"),
  filename: file.slice(6),
}));

/**
 * Loads the menu with a stand-in spreadsheet.
 *
 * @param {Object} spreadsheet - The stand-in spreadsheet's options (`standInSpreadsheet`)
 * @param {Object<string, Object>} [config={}] - Fields to set, such as `{ MENU_CONFIG: { BLOCK_SIZE: 2 } }`
 * @param {Object} [options={}] - What a test gives besides
 * @param {function(Object): Object} [options.fetchSync] - The stand-in web (`createAppsScriptServices`); without it, no request gets a response
 * @param {function({level: string, text: string}): void} [options.log] - Takes each line the scripts log
 * @param {Object<string, *>} [options.services={}] - More services, by name, such as `ADDRESS_CHECKS`
 * @returns {{script: Object, sheet: Object, sleeps: number[]}} The menu's context, the spreadsheet, and the waits the menu made
 */
export function loadMenu(spreadsheet, config = {}, options = {}) {
  const sheet = standInSpreadsheet(spreadsheet);
  const sleeps = [];
  const services = createAppsScriptServices({
    fetchSync:
      options.fetchSync ??
      (() => ({ failure: "the menu asks nothing of the web" })),
    sleep: (milliseconds) => sleeps.push(milliseconds),
    log: options.log ?? null,
  });
  const script = loadAppsScript(SCRIPT_FILES, {
    ...services,
    SpreadsheetApp: sheet.SpreadsheetApp,
    HtmlService: sheet.HtmlService,
    ScriptApp: sheet.ScriptApp,
    ...options.services,
  });
  applyConfig(script, config);
  return { script, sheet, sleeps };
}
