/**
 * Tests for the Settings dialog's page, `settingsPage_` in
 * src/crypto-price-fetchers-settings-page.gs, as a browser runs it: its
 * markup and its own script, in jsdom.
 * @module test/crypto-price-fetchers-settings-page.test
 *
 * The page comes from the script, loaded as in the built file
 * (`helpers/menu-script.js`). Apps Script's `google.script` is stood in
 * for: `run`, whose call of the script's save waits until the test
 * answers it, as the real call answers later, and then calls the script's
 * function with the settings sent through JSON, as Apps Script sends
 * them; and `host`, whose `close` is counted. Any error of the page's
 * script fails the test.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { JSDOM, VirtualConsole } from "jsdom";
import { loadMenu } from "./helpers/menu-script.js";

/** A current price, as a cell calls for it. */
const PRICE = '=getTokenCurrentPrice("pulsechain", "0x1")';

/**
 * The calls the page made of `google.script`.
 *
 * @typedef {Object} PageCalls
 * @property {Object[]} sent  The settings each save sent, read through JSON
 * @property {Array<function(): void>} waiting  The saves the test has not answered
 * @property {number} closed  How many times the page closed the dialog
 */

/**
 * The stand-in of `google.script.run`: each handler set gives a new one,
 * as Apps Script's does, and the save waits for the test's answer.
 *
 * @param {Object} script - The script's context, whose save answers
 * @param {PageCalls} calls - Where the calls are kept
 * @param {Object} [handlers={}] - The success and failure handlers set
 * @returns {Object} The runner
 */
function standInRun(script, calls, handlers = {}) {
  return {
    withSuccessHandler: (onSuccess) =>
      standInRun(script, calls, { ...handlers, onSuccess }),
    withFailureHandler: (onFailure) =>
      standInRun(script, calls, { ...handlers, onFailure }),
    saveCryptoPriceFetchersSettings: (settings) => {
      const sent = JSON.parse(JSON.stringify(settings));
      calls.sent.push(sent);
      calls.waiting.push(() => {
        try {
          script.saveCryptoPriceFetchersSettings(sent);
        } catch (error) {
          handlers.onFailure(error);
          return;
        }
        handlers.onSuccess();
      });
    },
  };
}

/**
 * Opens the Settings dialog, and its page in jsdom.
 *
 * @param {Object<string, Array>} [tabs] - The spreadsheet's tabs (`standInSpreadsheet`)
 * @returns {{script: Object, page: Document, calls: PageCalls, answer: function(): void, errors: Error[]}} The script, the page, its calls, what answers the saves waiting, and the page's errors
 */
function openPage(tabs = { Prices: [[PRICE]] }) {
  const { script, sheet } = loadMenu({ tabs });
  script.showCryptoPriceFetchersSettings();
  const calls = { sent: [], waiting: [], closed: 0 };
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => errors.push(error));
  const { window } = new JSDOM(sheet.record.dialogs[0].html, {
    runScripts: "dangerously",
    virtualConsole,
    beforeParse: (opened) => {
      opened.google = {
        script: {
          run: standInRun(script, calls),
          host: {
            close: () => {
              calls.closed += 1;
            },
          },
        },
      };
    },
  });
  const answer = () => calls.waiting.splice(0).forEach((call) => call());
  return { script, page: window.document, calls, answer, errors };
}

describe("the Settings dialog's page", () => {
  it("turns each setting's fields on and off with its box", () => {
    const { page, errors } = openPage();
    const fields = (name) => page.getElementById(`${name}-choices`);
    assert.deepEqual(
      ["refreshOnOpen", "lastGoodPrice", "autoRefresh"].map(
        (name) => fields(name).disabled,
      ),
      [false, true, true],
    );
    page.getElementById("lastGoodPrice").click();
    page.getElementById("refreshOnOpen").click();
    assert.equal(fields("lastGoodPrice").disabled, false);
    assert.equal(fields("refreshOnOpen").disabled, true);
    assert.deepEqual(errors, []);
  });

  it("sends the settings as the page shows them, with both buttons off and Saving… shown until the script answers, and closes once it has kept them", () => {
    const { script, page, calls, answer, errors } = openPage({
      Prices: [[PRICE]],
      Trades: [[PRICE]],
    });
    page.getElementById("refreshOnOpenMinutes-5").checked = true;
    page.getElementById("lastGoodPrice").click();
    page.getElementById("lastGoodPriceTab").value = "Trades";
    page.getElementById("lastGoodPriceColumn").value = "j";
    page.getElementById("autoRefresh").click();
    page.getElementById("autoRefreshMinutes-60").checked = true;
    page.getElementById("save").click();
    assert.deepEqual(calls.sent, [
      {
        refreshOnOpen: true,
        refreshOnOpenMinutes: 5,
        lastGoodPrice: true,
        lastGoodPriceTab: "Trades",
        lastGoodPriceColumn: "j",
        autoRefresh: true,
        autoRefreshMinutes: 60,
      },
    ]);
    assert.equal(page.getElementById("save").disabled, true);
    assert.equal(page.getElementById("cancel").disabled, true);
    assert.equal(page.getElementById("message").textContent, "Saving…");
    assert.equal(calls.closed, 0);
    answer();
    assert.equal(calls.closed, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(script.readSettings_())), {
      ...calls.sent[0],
      lastGoodPriceColumn: "J",
    });
    assert.deepEqual(errors, []);
  });

  it("shows each problem of a refused save, in the error's style, and turns both buttons back on", () => {
    const { page, calls, answer, errors } = openPage();
    page.getElementById("lastGoodPrice").click();
    page.getElementById("lastGoodPriceColumn").value = "J1";
    page.getElementById("save").click();
    answer();
    const message = page.getElementById("message");
    assert.equal(
      message.textContent,
      `lastGoodPriceColumn must be a column's letters, from A to ZZZ, or nothing; it is "J1"`,
    );
    assert.equal(message.className, "error");
    assert.equal(page.getElementById("save").disabled, false);
    assert.equal(page.getElementById("cancel").disabled, false);
    assert.equal(calls.closed, 0);
    assert.deepEqual(errors, []);
  });

  it("closes on Cancel, and sends nothing", () => {
    const { page, calls, errors } = openPage();
    page.getElementById("autoRefresh").click();
    page.getElementById("cancel").click();
    assert.equal(calls.closed, 1);
    assert.deepEqual(calls.sent, []);
    assert.deepEqual(errors, []);
  });
});
