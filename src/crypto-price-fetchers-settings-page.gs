/**
 * Crypto Price Fetchers – the Settings dialog's page
 *
 * PURPOSE
 *   The third part of the one file the build step gives, after the menu's
 *   file and the settings', `crypto-price-fetchers-settings.gs`: the page
 *   the Settings dialog shows (`settingsPage_`), with each setting's value
 *   written in, its style, and its own script, which hands the settings to
 *   the settings' `saveCryptoPriceFetchersSettings` through
 *   `google.script.run`, Apps Script's call from a page to the script.
 *
 * NODE
 *
 *   No Node version of the scripts loads this file, since nothing here
 *   gives a price. The repo's tests load it with the menu's file and the
 *   settings', and run the page in jsdom
 *   (`test/crypto-price-fetchers-settings-page.test.js`).
 *
 * PROJECT & LICENSE INFORMATION
 *
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License. Use at your own risk.
 */

// Declared in crypto-price-fetchers-settings.gs, which the built file
// holds before this part:
/* global AGE_MINUTES, INTERVAL_MINUTES, durationWords_ */

/**
 * The dialog's style: the sheet's own font, a blue near Google's, a visible
 * focus. Its colors are named, never given as codes: each gray is CSS's
 * named color Black mixed into White, the share of Black setting how dark
 * it is, and the blue is Dodger Blue mixed with a third as much Navy. Each
 * is written once, as a variable: the text's, a note's, a disabled
 * choice's, a button's edge, and the blue.
 */
const SETTINGS_PAGE_STYLE = [
  ":root{--text:color-mix(in srgb,black 87%,white);--note:color-mix(in srgb,black 61%,white);--disabled:color-mix(in srgb,black 37%,white);--edge:color-mix(in srgb,black 14%,white);--blue:color-mix(in srgb,dodgerblue 75%,navy)}",
  "body{font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:var(--text);margin:12px 16px}",
  ".setting{display:grid;grid-template-columns:auto 1fr;column-gap:8px;align-items:baseline;margin-bottom:12px}",
  ".setting>label{font-weight:bold}",
  ".note{grid-column:2;margin:2px 0 6px;color:var(--note)}",
  ".choices{grid-column:2;border:0;margin:0;padding:0}",
  ".choices legend{padding:0;margin-bottom:2px}",
  ".choices div{margin:1px 0}",
  ".choices select,.choices input[type=text]{font:inherit;margin-left:4px}",
  ".choices:disabled{color:var(--disabled)}",
  "input{accent-color:var(--blue);margin:0 4px 0 0}",
  "#message{min-height:1.45em;margin:8px 0 0;color:var(--note);white-space:pre-line}",
  "#message.error{color:crimson}",
  ".buttons{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}",
  "button{font:inherit;padding:6px 16px;border:1px solid var(--edge);border-radius:4px;background:white;color:var(--blue);cursor:pointer}",
  "button.primary{background:var(--blue);border-color:var(--blue);color:white}",
  "button:disabled{opacity:.6;cursor:default}",
  ":focus-visible{outline:2px solid var(--blue);outline-offset:2px}",
].join("");

/**
 * What the dialog's page runs. A setting's box turns its choices on and
 * off. Save hands the settings to `saveCryptoPriceFetchersSettings`, with
 * both buttons off until it answers: the dialog closes when it succeeds,
 * and shows why when it fails. Cancel closes the dialog.
 */
const SETTINGS_PAGE_SCRIPT = `(function () {
  var form = document.getElementById("settings");
  var save = document.getElementById("save");
  var cancel = document.getElementById("cancel");
  var message = document.getElementById("message");
  ["refreshOnOpen", "lastGoodPrice", "autoRefresh"].forEach(function (name) {
    var box = form.elements[name];
    var choices = document.getElementById(name + "-choices");
    box.addEventListener("change", function () {
      choices.disabled = !box.checked;
    });
  });
  function setWaiting(waiting) {
    save.disabled = waiting;
    cancel.disabled = waiting;
  }
  cancel.addEventListener("click", function () {
    google.script.host.close();
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    setWaiting(true);
    message.className = "";
    message.textContent = "Saving…";
    google.script.run
      .withSuccessHandler(function () {
        google.script.host.close();
      })
      .withFailureHandler(function (error) {
        message.className = "error";
        message.textContent = error.message;
        setWaiting(false);
      })
      .saveCryptoPriceFetchersSettings({
        refreshOnOpen: form.elements.refreshOnOpen.checked,
        refreshOnOpenMinutes: Number(form.elements.refreshOnOpenMinutes.value),
        lastGoodPrice: form.elements.lastGoodPrice.checked,
        lastGoodPriceTab: form.elements.lastGoodPriceTab.value,
        lastGoodPriceColumn: form.elements.lastGoodPriceColumn.value,
        autoRefresh: form.elements.autoRefresh.checked,
        autoRefreshMinutes: Number(form.elements.autoRefreshMinutes.value),
      });
  });
})();`;

/**
 * The dialog's page, with each setting's value written in.
 *
 * @param {Object} settings - The settings now (`readSettings_`)
 * @param {string[]} tabs - The names of the spreadsheet's tabs
 * @return {string} The page
 */
function settingsPage_(settings, tabs) {
  return [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
    `<style>${SETTINGS_PAGE_STYLE}</style></head><body>`,
    '<form id="settings">',
    settingHtml_({
      name: "refreshOnOpen",
      label: "Refresh on Open",
      note: "As the spreadsheet opens, refreshes the current prices, as Refresh does.",
      on: settings.refreshOnOpen,
      legend: "If data is this old or more:",
      body: radiosHtml_(
        "refreshOnOpenMinutes",
        AGE_MINUTES.map((minutes) => [
          minutes,
          `${durationWords_(minutes)} old`,
        ]),
        settings.refreshOnOpenMinutes,
      ),
    }),
    settingHtml_({
      name: "lastGoodPrice",
      label: "Last Good Price",
      note: "After each refresh or Clean up errors, copies each row's current price into the column chosen below. Only numbers above 0 are copied. useBestPrice gives that copy when the current price fails. A number already in that column is replaced; a formula or text is never touched.",
      on: settings.lastGoodPrice,
      legend: "Where:",
      body: lastGoodPriceFieldsHtml_(settings, tabs),
    }),
    settingHtml_({
      name: "autoRefresh",
      label: "Auto-refresh",
      note: "Refreshes the current prices on a timer, even while the spreadsheet is closed. A short interval uses up Apps Script's daily quota fast.",
      on: settings.autoRefresh,
      legend: "Every:",
      body: radiosHtml_(
        "autoRefreshMinutes",
        INTERVAL_MINUTES.map((minutes) => [minutes, durationWords_(minutes)]),
        settings.autoRefreshMinutes,
      ),
    }),
    '<p id="message" role="status"></p>',
    '<div class="buttons"><button type="button" id="cancel">Cancel</button>',
    '<button type="submit" id="save" class="primary">Save</button></div>',
    "</form>",
    `<script>${SETTINGS_PAGE_SCRIPT}</script>`,
    "</body></html>",
  ].join("");
}

/**
 * One setting of the dialog: its box, its note, and its fields, which are
 * off while its box is clear.
 *
 * @param {Object} setting - The setting
 * @param {string} setting.name - Its name (`SETTINGS_SPEC`), the box's
 * @param {string} setting.label - The box's label
 * @param {string} setting.note - What it does
 * @param {boolean} setting.on - Whether its box is checked
 * @param {string} setting.legend - The words before its fields
 * @param {string} setting.body - Its fields' markup
 * @return {string} The setting's markup
 */
function settingHtml_(setting) {
  return [
    '<div class="setting">',
    `<input type="checkbox" id="${setting.name}" name="${setting.name}" aria-describedby="${setting.name}-note"${setting.on ? " checked" : ""}>`,
    `<label for="${setting.name}">${setting.label}</label>`,
    `<p class="note" id="${setting.name}-note">${setting.note}</p>`,
    `<fieldset class="choices" id="${setting.name}-choices"${setting.on ? "" : " disabled"}>`,
    `<legend>${setting.legend}</legend>`,
    setting.body,
    "</fieldset></div>",
  ].join("");
}

/**
 * A setting's choices, as radio buttons.
 *
 * @param {string} name - The choices' name (`SETTINGS_SPEC`)
 * @param {Array<Array<(number|string)>>} choices - Each choice's minutes and words
 * @param {number} chosen - The minutes chosen
 * @return {string} The choices' markup
 */
function radiosHtml_(name, choices, chosen) {
  return choices
    .map(([minutes, words]) => {
      const id = `${name}-${minutes}`;
      const checked = minutes === chosen ? " checked" : "";
      return `<div><input type="radio" id="${id}" name="${name}" value="${minutes}"${checked}><label for="${id}">${words}</label></div>`;
    })
    .join("");
}

/**
 * Last Good Price's fields: its tab, chosen from the spreadsheet's, the
 * first while none is saved, and its column. A saved tab the spreadsheet
 * no longer has stays chosen, marked, so a save names it.
 *
 * @param {Object} settings - The settings now (`readSettings_`)
 * @param {string[]} tabs - The names of the spreadsheet's tabs
 * @return {string} The fields' markup
 */
function lastGoodPriceFieldsHtml_(settings, tabs) {
  const saved = settings.lastGoodPriceTab;
  const chosen = saved === "" ? tabs[0] : saved;
  const listed = tabs.includes(chosen) ? tabs : [...tabs, chosen];
  const options = listed.map((tab) => {
    const selected = tab === chosen ? " selected" : "";
    const words = tabs.includes(tab) ? tab : `${tab} (no such tab)`;
    return `<option value="${escapeHtml_(tab)}"${selected}>${escapeHtml_(words)}</option>`;
  });
  return [
    '<div><label for="lastGoodPriceTab">Tab:</label>',
    `<select id="lastGoodPriceTab" name="lastGoodPriceTab">${options.join("")}</select></div>`,
    '<div><label for="lastGoodPriceColumn">Column:</label>',
    `<input type="text" id="lastGoodPriceColumn" name="lastGoodPriceColumn" value="${escapeHtml_(settings.lastGoodPriceColumn)}" size="4" maxlength="3" autocomplete="off" spellcheck="false"></div>`,
  ].join("");
}

/**
 * A text made safe inside an element or an attribute of a page.
 *
 * @param {string} text - The text, such as a tab's name
 * @return {string} The text, its &, <, >, " and ' escaped
 */
function escapeHtml_(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
