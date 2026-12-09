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
 *   historical prices, and show the Settings dialog, which the file's
 *   second part, `crypto-price-fetchers-settings.gs`, holds; the User
 *   Manual, a page the build makes from the help section below and those
 *   of the other scripts' headers; and Help, a page of questions and
 *   answers.
 *
 * <!-- HELP START -->
 * ## The Crypto Price Fetchers menu
 *
 * The menu appears each time the spreadsheet opens. Its items run the
 * script's cells again: the cells whose formula calls one of these.
 *
 * - `getTokenCurrentPrice` or `getTokenCurrentFDV`: a token's price or
 *   fully diluted value (FDV) now, from the first of the price services,
 *   in your order of priority, that has it.
 * - `getCryptoPrice`: a coin's price at a past time.
 * - A `DEX_SCREENER_` function, when the file includes DEX Screener's
 *   functions.
 *
 * When an item ends, a message at the bottom right of the sheet says what
 * it did. The first time you choose an item, you are asked to approve
 * what the script may do: approve it once.
 *
 * ### The items
 *
 * - Clean up errors: runs again each of those cells, in every tab, that
 *   shows `#ERROR!`, a busy message (`⌛ Busy: …`) or the daily quota's
 *   message (`⌛ Daily request quota used up: …`). A cell that shows
 *   `#ERROR!` only because it reads such a cell clears once that cell has
 *   run again.
 * - Refresh: runs again each cell, in every tab, that asks for a price now
 *   or calls a `DEX_SCREENER_` function. The script keeps a price or FDV
 *   now above 0 for 5 minutes as shipped (the CACHE_SECONDS setting), or
 *   for the seconds the cell's fourth argument gives, and gives it again
 *   when asked within that time; a 0 or a message is asked for again. So a
 *   refreshed price-now cell shows a value at most that old. Cells that call `getCryptoPrice` are left as they are.
 *   A run cut short by Google's time for one run is continued, from the
 *   first cell it left to the last, by the next Refresh. The Refresh after
 *   that starts at the first cell.
 * - Refresh & freeze historical prices (this tab): on the tab you are on,
 *   runs again each cell that calls `getCryptoPrice`, then replaces each
 *   formula that gave a number with that number. A cell that gave a
 *   message or an error keeps its formula. Refresh & freeze, under Past
 *   prices, says when a tab is ready for it.
 * - ⚙️ Settings: shows the settings, each as it is now: Refresh on Open
 *   and Auto-refresh, which refresh the prices now by themselves, and Last
 *   Good Price, which keeps each row's last good price for useBestPrice
 *   (each below). Change one, then choose Save, which keeps them and says
 *   at the bottom right what is on; Cancel leaves them as they were.
 * - User Manual: shows this page.
 * - How To Get Started: shows what to do once for a spreadsheet. Until it
 *   has been shown once, the spreadsheet shows it, or a message that names
 *   it, each time it opens.
 * - Help: shows questions and their answers.
 *
 * ### How a cell runs again
 *
 * Clean up errors and Refresh run a cell again by editing its formula. Each
 * adds a `!` to the end of the formula, which breaks it, and a second later
 * puts back the formula as you typed it.
 * They work on 20 cells at a time, and wait for those results before the
 * next 20. A cell whose formula changes while they run, as when you sort
 * the tab, is left alone and named in the message.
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
 *     (`stuckDisplays_`), never as this file loads, with those a cell of an
 *     earlier build can still show (`EARLIER_BUSY_MESSAGES`).
 *   - Every item first calls `syncTriggers_`, of the settings' file, which
 *     makes the triggers of the person who runs the item follow the
 *     settings where a trigger can be made; ⚙️ Settings then shows the
 *     dialog.
 *   - Every run ends with the settings' `lastGoodPriceNote_`, which keeps
 *     the last good prices while Last Good Price is on, and whose note the
 *     message adds.
 *   - Refresh runs through `refreshPrices_`, as Refresh on Open and
 *     Auto-refresh do. A run cut short keeps where it stopped
 *     (`REFRESH_RESUME_PROPERTY`), and the next run takes only the cells
 *     from there to the last. Once a round has reached the last cell, it
 *     keeps the time the round began in the script property
 *     `REFRESHED_PROPERTY`: the prices' age, which Refresh on Open and
 *     Auto-refresh read; the next run starts at the first cell.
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
 *   gives a price. The repo's tests load it, with the settings' file and the
 *   scripts whose busy and daily quota messages it reads, against a
 *   stand-in of the spreadsheet (`test/helpers/stand-in-spreadsheet.js`).
 *
 * PROJECT & LICENSE INFORMATION
 *
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License. Use at your own risk.
 */

// Declared in crypto-price-fetchers-settings.gs, crypto-price-fetchers.gs
// and getPriceOfAnyCryptoAtAnyTime-requests.gs, which the built file holds
// after this part:
/* global syncTriggers_, lastGoodPriceNote_, DEXTOOLS_BUSY_MESSAGES, EXCHANGE_BUSY_MESSAGES, DEXTOOLS_QUOTA_MESSAGES, EXCHANGE_QUOTA_MESSAGES */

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
 * The script property that holds when the last round of refreshes that
 * reached every cell began, in milliseconds since 1970: the prices' age,
 * which Refresh on Open and Auto-refresh read.
 */
const REFRESHED_PROPERTY = "pricesRefreshedAt";

/**
 * The script property that holds, as JSON, where the last refresh cut
 * short stopped: the key of the first cell it left (`cellKey_`), and when
 * the round of runs it is part of began.
 */
const REFRESH_RESUME_PROPERTY = "pricesRefreshResume";

/**
 * The page the How To Get Started item shows. The build sets `HTML` from
 * `build/tools/apps-script-build/help-get-started.md`.
 *
 * @type {{HTML: string}}
 */
const GET_STARTED_PAGE = { HTML: UNBUILT_PAGE_HTML };

/** The script property that is "yes" once How To Get Started has been shown. */
const GET_STARTED_PROPERTY = "getStartedShown";

/**
 * The busy and daily quota messages a cell of an earlier build can still
 * show: the last two from the builds whose timer retried busy cells.
 */
const EARLIER_BUSY_MESSAGES = Object.freeze([
  "⌛ Rate limit / busy – retry soon",
  "Rate limit busy - retry later",
  "⌛ Busy: retrying by itself",
  "⌛ Daily request quota used up: retrying by itself",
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
 * Builds the menu: the items that run cells again, then ⚙️ Settings, last
 * before the pages, then the pages.
 *
 * @return {void}
 */
function buildMenu_() {
  SpreadsheetApp.getUi()
    .createMenu("Crypto Price Fetchers")
    .addItem("Clean up errors", "cleanUpErrors")
    .addItem("Refresh", "refreshCurrentPrices")
    .addItem(
      "Refresh & freeze historical prices (this tab)",
      "freezeHistoricalPrices",
    )
    .addItem("⚙️ Settings", "showCryptoPriceFetchersSettings")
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
  syncTriggers_();
  showPage_(USER_MANUAL_PAGE.HTML, "Crypto Price Fetchers – User Manual");
}

/**
 * The How To Get Started item: shows what to do once for a spreadsheet,
 * and notes that it has been shown.
 *
 * @return {void}
 */
function showCryptoPriceFetchersGetStarted() {
  syncTriggers_();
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
  syncTriggers_();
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
 * The Clean up errors item: runs again every cell, in every tab, that
 * calls one of the price functions and shows #ERROR!, a busy message or
 * the daily quota's message.
 *
 * @return {void}
 */
function cleanUpErrors() {
  syncTriggers_();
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
  syncTriggers_();
  refreshPrices_(SpreadsheetApp.getActiveSpreadsheet(), "Refresh");
}

/**
 * Runs again every cell, in every tab, that calls a current-value
 * function, for Refresh, Refresh on Open and Auto-refresh. After a run cut
 * short, the next run takes only the cells from the first one it left
 * (`REFRESH_RESUME_PROPERTY`) to the last. Once a round of runs has
 * reached the last cell, it keeps the time the round began
 * (`REFRESHED_PROPERTY`): the prices' age; the next run starts at the
 * first cell.
 *
 * @param {?Object} spreadsheet - The spreadsheet to show the message in, or null to write it in the log only
 * @param {string} title - What runs it, for the message
 * @return {void}
 */
function refreshPrices_(spreadsheet, title) {
  const startedAt = Date.now();
  const properties = PropertiesService.getScriptProperties();
  const round = refreshRound_(properties);
  const sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  let resumed = false;
  const run = runItem_(spreadsheet, title, sheets, () => {
    const cells = findCalls_(sheets, PRICE_CALLS.current, null);
    const at =
      round === null
        ? -1
        : cells.findIndex((cell) => cellKey_(cell) === round.at);
    if (at < 0) return cells;
    resumed = true;
    return cells.slice(at);
  });
  const since = resumed ? round.since : startedAt;
  if (run.left.length > 0) {
    properties.setProperty(
      REFRESH_RESUME_PROPERTY,
      JSON.stringify({ at: cellKey_(run.left[0]), since }),
    );
    return;
  }
  properties.deleteProperty(REFRESH_RESUME_PROPERTY);
  properties.setProperty(REFRESHED_PROPERTY, String(since));
}

/**
 * Where the last refresh cut short stopped, as `REFRESH_RESUME_PROPERTY`
 * holds it.
 *
 * @param {Object} properties - The script's properties
 * @return {?{at: string, since: number}} The first cell left, and when its round began; null when no refresh was cut short, or what is kept cannot be read
 */
function refreshRound_(properties) {
  const text = properties.getProperty(REFRESH_RESUME_PROPERTY);
  if (text === null) return null;
  try {
    const round = JSON.parse(text);
    const readable =
      typeof round?.at === "string" && Number.isFinite(round.since);
    return readable ? round : null;
  } catch {
    return null;
  }
}

/**
 * A cell's key: its tab, row and column.
 *
 * @param {CallCell} cell - The cell
 * @return {string} Such as "Prices!2:3"
 */
function cellKey_(cell) {
  return `${cell.sheet.getName()}!${cell.row}:${cell.column}`;
}

/**
 * The Refresh & freeze historical prices item: on the active tab, runs
 * every getCryptoPrice cell again, then keeps each price it gave as a
 * plain number.
 *
 * @return {void}
 */
function freezeHistoricalPrices() {
  syncTriggers_();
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
 * back any broken formula left again, keeps the last good prices, and
 * reports.
 *
 * @param {?Object} spreadsheet - The spreadsheet to show the message in, or null to write it in the log only
 * @param {string} title - The item's name, for the message
 * @param {Object[]} sheets - The tabs it works on
 * @param {function(): CallCell[]} find - Finds the cells to run again
 * @param {BlockStep} [step] - What it does after each block
 * @return {RunResult} What the run did
 */
function runItem_(spreadsheet, title, sheets, find, step) {
  const startedAt = Date.now();
  const repairedBefore = restoreLeftovers_(sheets);
  const eachBlock = step === undefined ? undefined : step.eachBlock;
  const run = rerunInBlocks_(find(), startedAt, eachBlock);
  const repaired = repairedBefore + restoreLeftovers_(sheets);
  const notes = step === undefined ? [] : step.notes(run.outcomes);
  const kept = lastGoodPriceNote_();
  if (kept !== null) notes.push(kept);
  report_(spreadsheet, title, run, notes, repaired);
  return run;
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
