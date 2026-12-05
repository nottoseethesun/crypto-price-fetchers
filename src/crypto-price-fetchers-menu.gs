/**
 * Crypto Price Fetchers – the menu of the one pasted script
 *
 * PURPOSE
 *   The crypto-price-fetchers repo's Sheets scripts price crypto tokens in
 *   Google Sheets, Google's spreadsheet app, as Apps Script, Google's
 *   platform for scripts that run inside its apps. Its build step,
 *   `npm run build apps-script` (npm is the package manager of Node, the
 *   program that runs JavaScript outside a browser), joins every Sheets
 *   script of the repo into one file to paste into a spreadsheet's Apps
 *   Script project. This file is that file's first
 *   part: the Crypto Price Fetchers menu, which `onOpen` builds each time
 *   the spreadsheet opens, and what its items do. They run the price cells
 *   again, clear cells stuck on #ERROR!, a busy message or the daily
 *   quota's message, freeze
 *   historical prices, keep a timer that runs busy cells again, and show
 *   the User Manual, a page the build makes from the help section below and
 *   those of the other scripts' headers, and Help, a page of questions and
 *   answers.
 *
 * <!-- HELP START -->
 * ## The Crypto Price Fetchers menu
 *
 * The menu appears each time the spreadsheet opens. Its items run again
 * the cells that call this file's price functions: `dexToolsGetTokenPrice`
 * and `dexToolsGetTokenFDV`, a token's price and fully diluted value now,
 * from DexTools, a service that prices tokens from the pools of
 * decentralized exchanges, or from x1.ninja, which does the same for X1;
 * `getTokenCurrentPrice` and `getTokenCurrentFDV`, the same from the price
 * services in the order of priority for current values;
 * `getCryptoPrice`, a token's price at a past time, from centralized
 * exchanges; and the `DEX_SCREENER_` functions of DEX Screener, a service
 * that lists the pairs of decentralized exchanges with their prices, when
 * the file includes them. When an item ends, a message at the bottom right
 * of the sheet says what it did.
 *
 * - Clean up errors: runs again every cell, in every tab, whose own formula
 *   calls `dexToolsGetTokenPrice`, `dexToolsGetTokenFDV`,
 *   `getTokenCurrentPrice`, `getTokenCurrentFDV`, `getCryptoPrice` or a
 *   `DEX_SCREENER_` function, and that shows `#ERROR!`, a busy message,
 *   such as `⌛ Busy: Clean up errors`, or the daily quota's message, such
 *   as `⌛ Daily request quota used up: Clean up errors later`. A cell that shows `#ERROR!`
 *   only because it reads such a cell clears once that cell has run again.
 * - Refresh: runs again every cell, in every tab, that calls
 *   `dexToolsGetTokenPrice`, `dexToolsGetTokenFDV`, `getTokenCurrentPrice`,
 *   `getTokenCurrentFDV` or a `DEX_SCREENER_` function. The scripts keep some answers for a time and give them
 *   again when asked within it: a current price or FDV above 0, from any
 *   service, for 5 minutes, as the script is written, or for the seconds the
 *   cell's fourth argument gives; a 0, an error or a busy message is asked
 *   for again. So such a cell shows a value at most that old. Cells that
 *   call `getCryptoPrice`, a price at a past time, are left as they are.
 * - Refresh & freeze historical prices (this tab): on the tab you are on,
 *   runs every cell that calls `getCryptoPrice` again, then replaces each
 *   formula that gave a number with that number. A cell that gave a
 *   message or an error keeps its formula, for another run.
 * - Retry busy cells by itself is 🟢 ON (turn off), or is 🔴 OFF (turn on): the
 *   item says whether its timer is on, and choosing it changes that. While
 *   the timer is on, every 5 minutes it does what Clean up errors does,
 *   with no one choosing anything, and a busy cell shows
 *   `⌛ Busy: retrying by itself` until then. The timer goes on by itself
 *   the first time you choose any item, once you have approved what the
 *   script may do.
 * - User Manual: shows this page.
 * - How To Get Started: shows what to do once for a spreadsheet. Until it
 *   has been shown once, each opening of the spreadsheet shows it, or a
 *   message at the bottom right that names it.
 * - Help: shows questions and their answers.
 *
 * The first time you choose an item, you are asked to approve what the
 * script may do: approve once.
 *
 * ### Why a cell shows #ERROR! and how it clears
 *
 * Clean up errors and Refresh run a cell again by editing its formula: each
 * adds a `!` to the end of the formula, and a second later puts back the
 * formula as you typed it. They work on 20 cells at a time, and wait for
 * those results before the next 20. A cell whose formula changes while they
 * run, for example because you sort the tab, is left alone and named in the
 * message.
 * <!-- HELP END -->
 *
 * HOW THE ITEMS WORK
 *
 *   - Each item finds its cells by reading each tab's formulas in one call
 *     (`getFormulas`), and, for Clean up errors, the displayed values of
 *     the tabs that hold calls (`getDisplayValues`). A formula counts when
 *     it calls one of `PRICE_CALLS`' functions, whatever the case of its
 *     name.
 *   - Clean up errors takes the cells that show `#ERROR!`, a busy message
 *     or the daily quota's message. Those messages are the other scripts'
 *     own constants, `DEXTOOLS_BUSY_MESSAGES`, `EXCHANGE_BUSY_MESSAGES`,
 *     `DEXTOOLS_QUOTA_MESSAGES` and `EXCHANGE_QUOTA_MESSAGES`, which the built
 *     file declares after this part, so they are read when the item runs
 *     (`stuckDisplays_`), never as this file loads, with the two a cell
 *     of an earlier build can still show (`EARLIER_BUSY_MESSAGES`).
 *   - Retry busy cells by itself keeps a timer, a time-driven trigger of
 *     the project, that runs `retryBusyCells` every `RETRY_EVERY_MINUTES`:
 *     what Clean up errors does, with its message in the log only, save
 *     while the price scripts keep Apps Script's refusal for its daily
 *     quota of requests (`EXCHANGE_QUOTA_CACHE_KEY`, in the script cache):
 *     the timer then runs no cell until the refusal is no longer kept. While the
 *     timer is on, the script property `RETRY_PROPERTY` is "on", which the
 *     price scripts read to choose their busy and quota messages.
 *   - A cell runs again when its formula is broken and put back
 *     (`rerunInBlocks_`), in blocks of `MENU_CONFIG.BLOCK_SIZE`. Before each
 *     write, the cell's formula is read again, so a cell that changed, as
 *     when a sort moves the rows, is skipped and reported, never written
 *     into. After a block's formulas are back, the item waits while any of
 *     its cells shows `MENU_CONFIG.LOADING_TEXT`, Sheets' text for a custom
 *     function still running. That text is English as written here; a
 *     spreadsheet set to another language shows its own, which goes in that
 *     field instead, or no block waits for its cells.
 *   - Refresh & freeze historical prices freezes each block's numbers as
 *     soon as the block has run again, so the freeze, too, falls inside the
 *     run's time.
 *   - Every item starts and ends by putting back each formula of these
 *     functions that a stopped run left with a `!` at its end
 *     (`restoreLeftovers_`), on the tabs it runs on: every tab, but for
 *     the freeze, which runs on the tab that is open.
 *   - No item starts a new block after `MENU_CONFIG.RUN_BUDGET_MS`; the
 *     message counts the cells left, for another run.
 *
 * WHY THIS FILE HOLDS onOpen
 *
 *   A function named onOpen runs on its own when the spreadsheet opens, and
 *   builds the menu without a trigger set up by hand. All files of an Apps
 *   Script project share one global scope, so the project holds one onOpen,
 *   this one, with every script's menu items in it.
 *
 * NODE
 *
 *   No Node version of the scripts loads this file, since nothing here
 *   gives a price. The repo's tests load it, with the scripts whose busy
 *   and daily quota messages it reads, against a stand-in of the spreadsheet
 *   (`test/helpers/stand-in-spreadsheet.js`).
 *
 * PROJECT & LICENSE INFORMATION
 *
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License. Use at your own risk.
 */

// Declared in crypto-price-fetchers.gs and
// getPriceOfAnyCryptoAtAnyTime-requests.gs, which the built file holds
// after this part:
/* global DEXTOOLS_BUSY_MESSAGES, EXCHANGE_BUSY_MESSAGES, DEXTOOLS_QUOTA_MESSAGES, EXCHANGE_QUOTA_MESSAGES, EXCHANGE_QUOTA_CACHE_KEY */

/* ─────────────────────────────────────────────────────────────────────────────
   SETTINGS
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * @typedef {Object} MenuConfig
 * @property {number} BLOCK_SIZE     Cells run again together
 * @property {number} PAUSE_MS       How long a formula stays broken, so Sheets saves the edit
 * @property {number} BLOCK_WAIT_MS  The longest wait for a block's cells to finish
 * @property {number} POLL_MS        How often a block's cells are looked at while they run
 * @property {number} RUN_BUDGET_MS  No new block starts after this long
 * @property {string} LOADING_TEXT   The text the menu takes for a cell whose custom function is still running, in the spreadsheet's language
 */
const MENU_CONFIG = {
  BLOCK_SIZE: 20,
  PAUSE_MS: 1000,
  BLOCK_WAIT_MS: 30000,
  POLL_MS: 1000,
  RUN_BUDGET_MS: 300000,
  LOADING_TEXT: "Loading...",
};

/** What the User Manual and Help items show in a copy pasted without the build. */
const UNBUILT_PAGE_HTML =
  '<!DOCTYPE html><html><body style="font-family:Arial,sans-serif">' +
  "<p>This copy of the script was pasted as committed, without the build " +
  "step, so it holds no help page and no api keys.</p>" +
  "<p>Install it as the README of crypto-price-fetchers says, under " +
  '<a href="https://github.com/nottoseethesun/crypto-price-fetchers#install" ' +
  'target="_blank">Install</a>: <code>npm run build apps-script</code> gives ' +
  "the one file to paste.</p></body></html>";

/**
 * The page the User Manual item shows. The build sets `HTML` from the help
 * sections of the scripts' headers.
 *
 * @type {{HTML: string}}
 */
const USER_MANUAL_PAGE = { HTML: UNBUILT_PAGE_HTML };

/**
 * The page the Help item shows. The build sets `HTML` from
 * `build/tools/apps-script-build/help-faq.md`.
 *
 * @type {{HTML: string}}
 */
const HELP_PAGE = { HTML: UNBUILT_PAGE_HTML };

/**
 * The script property that is "on" while the timer of Retry busy cells by
 * itself is on. The price scripts read it to choose their busy and daily
 * quota messages.
 */
const RETRY_PROPERTY = "retryBusyCells";

/** What the menu's item of Retry busy cells by itself reads, by whether its timer is on. */
const RETRY_ITEM = Object.freeze({
  ON: "Retry busy cells by itself is 🟢 ON (turn off)",
  OFF: "Retry busy cells by itself is 🔴 OFF (turn on)",
});

/**
 * The page the How To Get Started item shows. The build sets `HTML` from
 * `build/tools/apps-script-build/help-get-started.md`.
 *
 * @type {{HTML: string}}
 */
const GET_STARTED_PAGE = { HTML: UNBUILT_PAGE_HTML };

/** The script property that is "yes" once How To Get Started has been shown. */
const GET_STARTED_PROPERTY = "getStartedShown";

/** How often the timer of Retry busy cells by itself runs, in minutes. */
const RETRY_EVERY_MINUTES = 5;

/** The function the timer runs. */
const RETRY_FUNCTION = "retryBusyCells";

/** The busy messages a cell of an earlier build can still show. */
const EARLIER_BUSY_MESSAGES = Object.freeze([
  "⌛ Rate limit / busy – retry soon",
  "Rate limit busy - retry later",
]);

/** A call of a function that gives a current value. */
const CURRENT_CALLS =
  /\b(?:dexToolsGetTokenPrice|dexToolsGetTokenFDV|getTokenCurrentPrice|getTokenCurrentFDV|DEX_SCREENER_\w*)\s*\(/i;

/** A call of the function that gives a price at a past time. */
const HISTORICAL_CALLS = /\bgetCryptoPrice\s*\(/i;

/**
 * The calls the items look for: current values, past prices, and either,
 * each with the `test` of a regular expression.
 */
const PRICE_CALLS = Object.freeze({
  current: CURRENT_CALLS,
  historical: HISTORICAL_CALLS,
  any: Object.freeze({
    test: (formula) =>
      CURRENT_CALLS.test(formula) || HISTORICAL_CALLS.test(formula),
  }),
});

/** The text the menu takes for a cell whose custom function failed. */
const ERROR_DISPLAY = "#ERROR!";

/* ─────────────────────────────────────────────────────────────────────────────
   THE MENU
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Builds the Crypto Price Fetchers menu when the spreadsheet opens, and,
 * the first time, shows How To Get Started.
 *
 * @return {void}
 */
function onOpen() {
  buildMenu_();
  showGetStartedOnce_();
}

/**
 * Builds the menu. The item of Retry busy cells by itself says whether its
 * timer is on.
 *
 * @return {void}
 */
function buildMenu_() {
  const retrying =
    PropertiesService.getScriptProperties().getProperty(RETRY_PROPERTY) ===
    "on";
  SpreadsheetApp.getUi()
    .createMenu("Crypto Price Fetchers")
    .addItem("Clean up errors", "cleanUpErrors")
    .addItem("Refresh", "refreshCurrentPrices")
    .addItem(
      "Refresh & freeze historical prices (this tab)",
      "freezeHistoricalPrices",
    )
    .addItem(retrying ? RETRY_ITEM.ON : RETRY_ITEM.OFF, "toggleRetryBusyCells")
    .addSeparator()
    .addItem("User Manual", "showCryptoPriceFetchersUserManual")
    .addItem("How To Get Started", "showCryptoPriceFetchersGetStarted")
    .addItem("Help", "showCryptoPriceFetchersHelp")
    .addToUi();
}

/**
 * Shows How To Get Started the first time the spreadsheet opens with this
 * script. Where the page cannot be shown yet, a message at the bottom
 * right names the item that shows it.
 *
 * @return {void}
 */
function showGetStartedOnce_() {
  const shown =
    PropertiesService.getScriptProperties().getProperty(GET_STARTED_PROPERTY);
  if (shown === "yes") return;
  try {
    showCryptoPriceFetchersGetStarted();
  } catch {
    try {
      SpreadsheetApp.getActiveSpreadsheet().toast(
        "First, choose Crypto Price Fetchers > How To Get Started.",
        "Crypto Price Fetchers",
        30,
      );
    } catch {
      // Nothing more to try: the item is in the menu
    }
  }
}

/**
 * The User Manual item: shows how to use each function and each item.
 *
 * @return {void}
 */
function showCryptoPriceFetchersUserManual() {
  startRetryTimerOnce_();
  showPage_(USER_MANUAL_PAGE.HTML, "Crypto Price Fetchers – User Manual");
}

/**
 * The How To Get Started item: shows what to do once for a spreadsheet,
 * and notes that it has been shown.
 *
 * @return {void}
 */
function showCryptoPriceFetchersGetStarted() {
  startRetryTimerOnce_();
  showPage_(
    GET_STARTED_PAGE.HTML,
    "Crypto Price Fetchers – How To Get Started",
  );
  PropertiesService.getScriptProperties().setProperty(
    GET_STARTED_PROPERTY,
    "yes",
  );
}

/**
 * The Help item: shows questions and their answers.
 *
 * @return {void}
 */
function showCryptoPriceFetchersHelp() {
  startRetryTimerOnce_();
  showPage_(HELP_PAGE.HTML, "Crypto Price Fetchers – Help");
}

/**
 * Shows a page in a dialog, with the sheet usable behind it.
 *
 * @param {string} html - The page
 * @param {string} title - The dialog's title
 * @return {void}
 */
function showPage_(html, title) {
  const page = HtmlService.createHtmlOutput(html).setWidth(760).setHeight(620);
  SpreadsheetApp.getUi().showModelessDialog(page, title);
}

/**
 * The Retry busy cells by itself item: turns its timer on, or off when it
 * is on, and says which, in the item itself and in a message.
 *
 * @return {void}
 */
function toggleRetryBusyCells() {
  const on =
    PropertiesService.getScriptProperties().getProperty(RETRY_PROPERTY) !==
    "on";
  setRetryTimer_(on);
  buildMenu_();
  SpreadsheetApp.getActiveSpreadsheet().toast(
    on
      ? `On. Every ${RETRY_EVERY_MINUTES} minutes, each cell that shows a busy message, the daily quota's message or #ERROR! runs again; no cell runs in the hour after Apps Script's refusal for its daily quota.`
      : "Off. A busy cell waits for Clean up errors.",
    "Retry busy cells by itself",
    10,
  );
}

/**
 * Sets the timer of Retry busy cells by itself: removes the one there is,
 * makes one when it is to be on, and keeps which in `RETRY_PROPERTY`.
 *
 * @param {boolean} on - Whether the timer is to be on
 * @return {void}
 */
function setRetryTimer_(on) {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === RETRY_FUNCTION)
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  if (on) {
    ScriptApp.newTrigger(RETRY_FUNCTION)
      .timeBased()
      .everyMinutes(RETRY_EVERY_MINUTES)
      .create();
  }
  PropertiesService.getScriptProperties().setProperty(
    RETRY_PROPERTY,
    on ? "on" : "off",
  );
}

/**
 * Turns the timer of Retry busy cells by itself on the first time a menu
 * item runs, unless it has been turned on or off before, and builds the
 * menu again so its item says so. Where a timer cannot be made, as when
 * the spreadsheet opens, it does nothing, and a later item does it.
 *
 * @return {void}
 */
function startRetryTimerOnce_() {
  try {
    const state =
      PropertiesService.getScriptProperties().getProperty(RETRY_PROPERTY);
    if (state === "on" || state === "off") return;
    setRetryTimer_(true);
    buildMenu_();
  } catch {
    // No timer can be made here: a later item makes it
  }
}

/**
 * What the timer of Retry busy cells by itself runs: what Clean up errors
 * does, with its message in the log only; nothing while the price scripts
 * keep Apps Script's refusal for its daily quota.
 *
 * @return {void}
 */
function retryBusyCells() {
  if (CacheService.getScriptCache().get(EXCHANGE_QUOTA_CACHE_KEY) !== null) {
    console.log(
      "Retry busy cells by itself: the price scripts keep Apps Script's refusal for its daily quota, so no cell runs again this time",
    );
    return;
  }
  const sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  const stuck = stuckDisplays_();
  runItem_(null, "Retry busy cells by itself", sheets, () =>
    findCalls_(sheets, PRICE_CALLS.any, stuck),
  );
}

/**
 * The Clean up errors item: runs again every cell, in every tab, that
 * calls one of the price functions and shows #ERROR!, a busy message or
 * the daily quota's message.
 *
 * @return {void}
 */
function cleanUpErrors() {
  startRetryTimerOnce_();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets();
  const stuck = stuckDisplays_();
  runItem_(spreadsheet, "Clean up errors", sheets, () =>
    findCalls_(sheets, PRICE_CALLS.any, stuck),
  );
}

/**
 * The Refresh item: runs again every cell, in every tab, that calls a
 * current-value function.
 *
 * @return {void}
 */
function refreshCurrentPrices() {
  startRetryTimerOnce_();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets();
  runItem_(spreadsheet, "Refresh", sheets, () =>
    findCalls_(sheets, PRICE_CALLS.current, null),
  );
}

/**
 * The Refresh & freeze historical prices item: on the active tab, runs
 * every getCryptoPrice cell again, then keeps each price it gave as a
 * plain number.
 *
 * @return {void}
 */
function freezeHistoricalPrices() {
  startRetryTimerOnce_();
  const ui = SpreadsheetApp.getUi();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getActiveSheet();
  const answer = ui.alert(
    "Refresh & freeze historical prices?",
    `Every getCryptoPrice cell on the tab "${sheet.getName()}" runs again, ` +
      "then each one that gives a number keeps it as a plain number, " +
      "without its formula. Continue?",
    ui.ButtonSet.YES_NO,
  );
  if (answer !== ui.Button.YES) return;
  runItem_(
    spreadsheet,
    "Refresh & freeze historical prices",
    [sheet],
    () => findCalls_([sheet], PRICE_CALLS.historical, null),
    { eachBlock: freezeNumbers_, notes: freezeNotes_ },
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   INTERNAL – FINDING AND RUNNING CELLS AGAIN
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * One cell that holds a call.
 *
 * @typedef {Object} CallCell
 * @property {Object} sheet    The tab
 * @property {number} row      Its row, from 1
 * @property {number} column   Its column, from 1
 * @property {string} formula  Its formula, as read before the run
 */

/**
 * What an item does after each block, beside running its cells again.
 *
 * @typedef {Object} BlockStep
 * @property {function(CallCell[]): Object} eachBlock  Takes the block's cells once they have run again; gives what it did
 * @property {function(Object[]): string[]} notes      What the message says of what `eachBlock` gave, block by block
 */

/**
 * What a run did.
 *
 * @typedef {Object} RunResult
 * @property {CallCell[]} reran    The cells run again
 * @property {CallCell[]} skipped  The cells left alone, since their formulas changed during the run
 * @property {CallCell[]} left     The cells no block reached within the run's time
 * @property {Object[]} outcomes   What the item's step gave for each block, in order
 */

/**
 * What a cell shows when it needs to run again: Sheets' error, or one of
 * the price scripts' busy messages or daily quota's messages.
 *
 * @return {string[]} The texts
 */
function stuckDisplays_() {
  return [
    ERROR_DISPLAY,
    ...Object.values(DEXTOOLS_BUSY_MESSAGES),
    ...Object.values(EXCHANGE_BUSY_MESSAGES),
    ...Object.values(DEXTOOLS_QUOTA_MESSAGES),
    ...Object.values(EXCHANGE_QUOTA_MESSAGES),
    ...EARLIER_BUSY_MESSAGES,
  ];
}

/**
 * Runs one item: puts back broken formulas left behind, finds the cells,
 * runs them again, a block at a time with the item's step after each, puts
 * back any broken formula left again, and reports.
 *
 * @param {?Object} spreadsheet - The spreadsheet to show the message in, or null to write it in the log only
 * @param {string} title - The item's name, for the message
 * @param {Object[]} sheets - The tabs it works on
 * @param {function(): CallCell[]} find - Finds the cells to run again
 * @param {BlockStep} [step] - What it does after each block
 * @return {void}
 */
function runItem_(spreadsheet, title, sheets, find, step) {
  const startedAt = Date.now();
  const repairedBefore = restoreLeftovers_(sheets);
  const eachBlock = step === undefined ? undefined : step.eachBlock;
  const run = rerunInBlocks_(find(), startedAt, eachBlock);
  const repaired = repairedBefore + restoreLeftovers_(sheets);
  const notes = step === undefined ? [] : step.notes(run.outcomes);
  report_(spreadsheet, title, run, notes, repaired);
}

/**
 * Finds the cells whose formula calls one of the functions a pattern
 * names.
 *
 * @param {Object[]} sheets - The tabs to look in
 * @param {{test: function(string): boolean}} pattern - Tells whether a formula holds a call, as `PRICE_CALLS`' members do
 * @param {?string[]} shownAs - The displayed texts a cell must show to count, or null for any
 * @return {CallCell[]} The cells, tab by tab, row by row
 */
function findCalls_(sheets, pattern, shownAs) {
  const cells = [];
  for (const sheet of sheets) {
    const range = sheet.getDataRange();
    const hits = [];
    range.getFormulas().forEach((row, r) =>
      row.forEach((formula, c) => {
        if (formula !== "" && pattern.test(formula)) {
          hits.push({ r, c, formula });
        }
      }),
    );
    if (hits.length === 0) continue;
    const displays = shownAs === null ? null : range.getDisplayValues();
    for (const hit of hits) {
      if (shownAs !== null && !shownAs.includes(displays[hit.r][hit.c])) {
        continue;
      }
      cells.push({
        sheet,
        row: range.getRow() + hit.r,
        column: range.getColumn() + hit.c,
        formula: hit.formula,
      });
    }
  }
  return cells;
}

/**
 * Puts back each formula that calls one of the price functions and ends
 * with the `!` a stopped run left, wherever that formula now is.
 *
 * @param {Object[]} sheets - The tabs to look in
 * @return {number} How many formulas it put back
 */
function restoreLeftovers_(sheets) {
  let restored = 0;
  for (const sheet of sheets) {
    const range = sheet.getDataRange();
    range.getFormulas().forEach((row, r) =>
      row.forEach((formula, c) => {
        if (!formula.endsWith("!")) return;
        const typed = formula.slice(0, -1);
        if (!PRICE_CALLS.any.test(typed)) return;
        sheet
          .getRange(range.getRow() + r, range.getColumn() + c)
          .setFormula(typed);
        restored += 1;
      }),
    );
  }
  if (restored > 0) SpreadsheetApp.flush();
  return restored;
}

/**
 * Runs the cells again, a block at a time: breaks each formula, pauses so
 * Sheets saves the edit, puts each formula back, waits for the block's
 * cells to finish, and hands them to the item's step, before the next
 * block.
 *
 * @param {CallCell[]} cells - The cells
 * @param {number} startedAt - When the run started, in ms since 1970
 * @param {function(CallCell[]): Object} [eachBlock] - The item's step after each block
 * @return {RunResult} What the run did
 */
function rerunInBlocks_(cells, startedAt, eachBlock) {
  const reran = [];
  const skipped = [];
  const outcomes = [];
  for (let start = 0; start < cells.length; start += MENU_CONFIG.BLOCK_SIZE) {
    if (Date.now() - startedAt > MENU_CONFIG.RUN_BUDGET_MS) {
      return { reran, skipped, left: cells.slice(start), outcomes };
    }
    const block = cells.slice(start, start + MENU_CONFIG.BLOCK_SIZE);
    const broke = breakFormulas_(block);
    SpreadsheetApp.flush();
    Utilities.sleep(MENU_CONFIG.PAUSE_MS);
    const put = restoreFormulas_(broke.broken);
    SpreadsheetApp.flush();
    waitForCells_(put.restored);
    if (eachBlock !== undefined) outcomes.push(eachBlock(put.restored));
    reran.push(...put.restored);
    skipped.push(...broke.changed, ...put.changed);
  }
  return { reran, skipped, left: [], outcomes };
}

/**
 * Appends `!` to the formula of each cell whose formula still reads as it
 * did when the run found it.
 *
 * @param {CallCell[]} block - The cells
 * @return {{broken: CallCell[], changed: CallCell[]}} The cells broken, and those whose formula had changed
 */
function breakFormulas_(block) {
  const broken = [];
  const changed = [];
  for (const cell of block) {
    const range = cell.sheet.getRange(cell.row, cell.column);
    if (range.getFormula() !== cell.formula) {
      changed.push(cell);
      continue;
    }
    range.setFormula(`${cell.formula}!`);
    broken.push(cell);
  }
  return { broken, changed };
}

/**
 * Puts back each broken formula that is still where it was broken.
 *
 * @param {CallCell[]} broken - The cells broken
 * @return {{restored: CallCell[], changed: CallCell[]}} The cells put back, and those whose formula had changed
 */
function restoreFormulas_(broken) {
  const restored = [];
  const changed = [];
  for (const cell of broken) {
    const range = cell.sheet.getRange(cell.row, cell.column);
    if (range.getFormula() !== `${cell.formula}!`) {
      changed.push(cell);
      continue;
    }
    range.setFormula(cell.formula);
    restored.push(cell);
  }
  return { restored, changed };
}

/**
 * Waits until no cell shows `MENU_CONFIG.LOADING_TEXT`, or until
 * `MENU_CONFIG.BLOCK_WAIT_MS` has passed.
 *
 * @param {CallCell[]} cells - The cells
 * @return {void}
 */
function waitForCells_(cells) {
  const deadline = Date.now() + MENU_CONFIG.BLOCK_WAIT_MS;
  while (Date.now() < deadline) {
    const running = cells.some(
      (cell) =>
        cell.sheet.getRange(cell.row, cell.column).getDisplayValue() ===
        MENU_CONFIG.LOADING_TEXT,
    );
    if (!running) return;
    Utilities.sleep(MENU_CONFIG.POLL_MS);
  }
}

/**
 * Refresh & freeze historical prices' step after each block: replaces the
 * formula of each cell that gave a number with that number.
 *
 * @param {CallCell[]} cells - The block's cells, run again
 * @return {{frozen: number, kept: number}} How many it froze, and how many formulas it kept
 */
function freezeNumbers_(cells) {
  let frozen = 0;
  for (const cell of cells) {
    const range = cell.sheet.getRange(cell.row, cell.column);
    const value = range.getValue();
    if (typeof value === "number" && range.getFormula() === cell.formula) {
      range.setValue(value);
      frozen += 1;
    }
  }
  SpreadsheetApp.flush();
  return { frozen, kept: cells.length - frozen };
}

/**
 * What the message of Refresh & freeze historical prices says of its
 * blocks.
 *
 * @param {Array<{frozen: number, kept: number}>} outcomes - What `freezeNumbers_` gave, block by block
 * @return {string[]} The notes
 */
function freezeNotes_(outcomes) {
  const frozen = outcomes.reduce((sum, outcome) => sum + outcome.frozen, 0);
  const kept = outcomes.reduce((sum, outcome) => sum + outcome.kept, 0);
  const notes = [`froze ${counted_(frozen, "price")}`];
  if (kept > 0) {
    notes.push(`kept ${counted_(kept, "formula")} that gave no number`);
  }
  return notes;
}

/**
 * Says what an item did, in a message at the bottom right of the sheet and
 * in the log.
 *
 * @param {?Object} spreadsheet - The spreadsheet to show the message in, or null to write it in the log only
 * @param {string} title - The item's name
 * @param {RunResult} run - What the run did
 * @param {string[]} notes - What the item's step adds
 * @param {number} repaired - How many broken formulas it put back, left by an earlier run or by this one
 * @return {void}
 */
function report_(spreadsheet, title, run, notes, repaired) {
  const where = (cell) =>
    `${cell.sheet.getName()}!${cell.sheet.getRange(cell.row, cell.column).getA1Notation()}`;
  const parts = [`ran ${counted_(run.reran.length, "cell")} again`, ...notes];
  if (run.skipped.length > 0) {
    parts.push(
      `left ${counted_(run.skipped.length, "cell")} alone, since the formulas changed during the run: ${run.skipped.map(where).join(", ")}`,
    );
  }
  if (run.left.length > 0) {
    parts.push(
      `${counted_(run.left.length, "more cell")} did not fit in Google's time for one run; choose the item again for them`,
    );
  }
  if (repaired > 0) {
    parts.push(`put back ${counted_(repaired, "broken formula")}`);
  }
  const message = `${parts.join("; ")}.`;
  console.log(`${title}: ${message}`);
  if (spreadsheet !== null) spreadsheet.toast(message, title, 10);
}

/**
 * A count with its noun, the noun ending in s for any count but 1.
 *
 * @param {number} count - The count
 * @param {string} noun - The noun, for one
 * @return {string} Such as "1 cell" or "3 cells"
 */
function counted_(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
