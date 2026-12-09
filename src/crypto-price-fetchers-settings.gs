/**
 * Crypto Price Fetchers – the Settings dialog, and what its settings do
 *
 * PURPOSE
 *   The second part of the one file the build step gives, after the menu's
 *   file, `crypto-price-fetchers-menu.gs`: the Settings dialog, which the
 *   menu's ⚙️ Settings item shows, and what its settings do. Refresh on
 *   Open refreshes the prices now as the spreadsheet opens, when they are
 *   old enough; Auto-refresh refreshes them on a timer; each does what the
 *   menu's Refresh does. Last Good Price keeps each row's last good price
 *   in a column, which the cell function `useBestPrice` falls back on.
 *
 * <!-- HELP START -->
 * ## Refresh on Open and Auto-refresh
 *
 * Apps Script, Google's platform that runs this script, has a daily quota.
 * The quota is small for refreshing many coins often. A sheet that
 * refreshes more than fifty coins every five minutes uses it up fast.
 * Then its cells show the daily quota's message instead of prices.
 *
 * So the script refreshes the prices now by itself only as its settings
 * say. Choose Crypto Price Fetchers > ⚙️ Settings to set how. Each refresh
 * does what the menu's Refresh does, so neither runs a cell that asks for
 * a past price.
 *
 * ### Refresh on Open
 *
 * As the spreadsheet opens, Refresh on Open checks how old the prices now
 * are. If they are as old as the age you chose, or older, it refreshes
 * them. A message at the bottom right says what it did.
 *
 * The ages are 5 minutes, 10 minutes, 1 hour, 6 hours and 12 hours. The
 * prices' age is the time since the last round of refreshes that reached
 * every cell began: Refresh, Refresh on Open or Auto-refresh. A run cut
 * short by Google's time for one run is continued, from the first cell it
 * left to the last, by the next Refresh, Refresh on Open or Auto-refresh.
 * The refresh after that starts at the first cell.
 *
 * Refresh on Open is on as shipped, at 12 hours. It starts working once
 * you have approved what the script may do and chosen any item of the
 * menu.
 *
 * ### Auto-refresh
 *
 * Auto-refresh refreshes the prices now on a timer, even while the
 * spreadsheet is closed. Its intervals are 5 minutes, 10 minutes, 1 hour
 * and 12 hours. Its message goes to the script's log only. It runs no
 * cell while the prices are younger than its interval less a minute, as
 * after a Refresh.
 *
 * Auto-refresh is off as shipped. When you turn it on, 12 hours is chosen
 * until you pick another interval.
 *
 * ### When neither refreshes
 *
 * In the hour after Apps Script refuses a request for its daily quota,
 * neither refresh runs a cell. Once the hour is over, Clean up errors runs
 * again the cells that show the quota's message. While Refresh on Open or
 * Auto-refresh runs, the other runs no cell.
 *
 * ## Last Good Price
 *
 * Last Good Price keeps each row's last good price in a column of its
 * own, for useBestPrice (below). In ⚙️ Settings, check it, then choose
 * its tab and its column, J as shipped.
 *
 * After each refresh or Clean up errors, the script copies each row's
 * current price into that column: the number, not the formula. Only
 * numbers above 0 are copied. The run's message counts them.
 *
 * A row's current price is its cell that calls getTokenCurrentPrice. A
 * row with two such cells copies neither. A number already in that column
 * is replaced; a formula or text is never touched.
 *
 * ## Best price: useBestPrice
 *
 * `useBestPrice(currentPrice, lastGoodPrice)` gives the price to use. The
 * point of useBestPrice is to be able to have a column of prices that are
 * either the latest price or, failing that (e.g., an error aka #ERROR!, or
 * some status message), a price from the last point in time that the
 * Sheet had a good price for that row. Its arguments are a current
 * price, such as a cell that calls getTokenCurrentPrice, and its last
 * good price, such as its row's cell in the Last Good Price column.
 *
 * ```text
 * =useBestPrice(H2, J2)
 * ```
 *
 * - the current price is a number above 0: the current price
 * - else, the last good price is a number above 0: the last good price
 * - else: the current price, as it is, such as a busy message
 *
 * A current price that shows #ERROR! gives the last good price too when
 * it is wrapped in IFERROR:
 *
 * ```text
 * =useBestPrice(IFERROR(H2, ""), J2)
 * ```
 * <!-- HELP END -->
 *
 * HOW IT WORKS
 *
 *   - The settings are JSON in the script property `SETTINGS_PROPERTY`,
 *     laid over the shipped ones (`SETTINGS_SPEC`) as they are read
 *     (`readSettings_`). A saved value a setting does not take, as from
 *     another build, is passed over, and the log names it.
 *   - The dialog is a page, `settingsPage_`, in the next part,
 *     `crypto-price-fetchers-settings-page.gs`, with each setting's value
 *     written in. Its Save button hands the settings to
 *     `saveCryptoPriceFetchersSettings` through `google.script.run`, Apps
 *     Script's call from a page to the script. That function first lists
 *     every problem (`settingsProblems_`): a setting the script does not
 *     read, one missing, a value the setting does not take, and, while Last
 *     Good Price is on, a tab the spreadsheet does not have or no column.
 *     It throws them all at once, changing nothing, and the page shows
 *     them. Else it saves the settings, sets the triggers by them, and the
 *     page closes. A column's letters are kept in upper case.
 *   - Two triggers of the person who runs a menu item follow the settings
 *     (`setTriggers_`): Refresh on Open's, an installable trigger that
 *     runs `refreshOnOpen` as the spreadsheet opens, and Auto-refresh's
 *     timer, a time-driven trigger that runs `autoRefresh` at its
 *     interval. Every menu item first calls `syncTriggers_`, which makes
 *     or removes them, and does nothing where none can be made, as when
 *     the spreadsheet opens. It keeps one of each, and makes the timer
 *     again when the interval this person's last timer was made at
 *     (`TIMER_MINUTES_PROPERTY`, a user property) is not the settings'.
 *   - The menu's `refreshPrices_` does each refresh. A run cut short keeps
 *     where it stopped, and the next one runs from there to the last cell;
 *     once a round of runs has reached every cell, it keeps when the round
 *     began
 *     (`REFRESHED_PROPERTY`), which both refreshes read as the prices'
 *     age. Refresh on Open and Auto-refresh each hold the spreadsheet's
 *     document lock while they run (`whileAlone_`), so two people's
 *     triggers never refresh at once; the menu's Refresh holds none.
 *   - Neither refresh runs a cell while the price scripts keep Apps
 *     Script's refusal for its daily quota of requests
 *     (`EXCHANGE_QUOTA_CACHE_KEY`, in the script cache).
 *   - Each run of the menu's `runItem_` ends with `lastGoodPriceNote_`:
 *     while Last Good Price is on, `keepLastGoodPrices_` copies each good
 *     price now on its tab into the row's cell of its column, reading each
 *     column in one call, and the run's message counts them, or says why
 *     none could be kept. A good price is a number above 0
 *     (`isGoodPrice_`), which `useBestPrice` reads too.
 *   - Earlier builds kept a timer that ran `retryBusyCells` every 5
 *     minutes. The function stays under that name, and sets the triggers by
 *     the settings, which removes that timer, so its first run after the
 *     paste is its last.
 *
 * NODE
 *
 *   No Node version of the scripts loads this file, since nothing here
 *   gives a price. The repo's tests load it with the menu's file and the
 *   price scripts' files, against a stand-in of the spreadsheet.
 *
 * PROJECT & LICENSE INFORMATION
 *
 *   Part of https://github.com/nottoseethesun/crypto-price-fetchers, under
 *   the Apache 2.0 License. Use at your own risk.
 */

// Declared in crypto-price-fetchers-menu.gs, which the built file holds
// before this part, and in crypto-price-fetchers-settings-page.gs and
// getPriceOfAnyCryptoAtAnyTime-requests.gs, which it holds after it:
/* global counted_, refreshPrices_, settingsPage_, REFRESHED_PROPERTY, EXCHANGE_QUOTA_CACHE_KEY */

/* ─────────────────────────────────────────────────────────────────────────────
   SETTINGS
   ───────────────────────────────────────────────────────────────────────────── */

/** The script property that holds the settings saved from the dialog, as JSON. */
const SETTINGS_PROPERTY = "settings";

/** Refresh on Open's ages, in minutes, each a choice in the dialog. */
const AGE_MINUTES = Object.freeze([5, 10, 60, 360, 720]);

/** Auto-refresh's intervals, in minutes, each a choice in the dialog. */
const INTERVAL_MINUTES = Object.freeze([5, 10, 60, 720]);

/** The values of a setting that is on or off. */
const ON_OR_OFF = Object.freeze([true, false]);

/** A column's letters, from A to ZZZ, or nothing. */
const COLUMN_LETTERS = /^[A-Z]{0,3}$/;

/**
 * One setting of the dialog: its value until one is saved, and either the
 * values it takes or its own check, with the words a refusal uses.
 *
 * @typedef {Object} SettingSpec
 * @property {(boolean|number|string)} shipped  Its value until one is saved
 * @property {Array<(boolean|number)>} [takes]  The values it takes
 * @property {function(*): boolean} [test]  Whether it takes a value, for a setting without `takes`
 * @property {string} [words]  What it takes, in words, for a setting without `takes`
 */

/**
 * Each setting of the dialog, by its name, in the dialog's order: Refresh
 * on Open, on or off, and its age; Last Good Price, on or off, its tab
 * and its column; Auto-refresh, on or off, and its interval.
 *
 * @type {Object<string, SettingSpec>}
 */
const SETTINGS_SPEC = Object.freeze({
  refreshOnOpen: Object.freeze({ shipped: true, takes: ON_OR_OFF }),
  refreshOnOpenMinutes: Object.freeze({ shipped: 720, takes: AGE_MINUTES }),
  lastGoodPrice: Object.freeze({ shipped: false, takes: ON_OR_OFF }),
  lastGoodPriceTab: Object.freeze({
    shipped: "",
    test: (value) => typeof value === "string",
    words: "a tab's name",
  }),
  lastGoodPriceColumn: Object.freeze({
    shipped: "J",
    test: (value) => typeof value === "string" && COLUMN_LETTERS.test(value),
    words: "a column's letters, from A to ZZZ, or nothing",
  }),
  autoRefresh: Object.freeze({ shipped: false, takes: ON_OR_OFF }),
  autoRefreshMinutes: Object.freeze({ shipped: 720, takes: INTERVAL_MINUTES }),
});

/** A call of a function that gives a price now: its price, not its FDV. */
const PRICE_NOW_CALLS =
  /\b(?:dexToolsGetTokenPrice|getTokenCurrentPrice)\s*\(/i;

/** The function Refresh on Open's trigger runs. */
const OPEN_FUNCTION = "refreshOnOpen";

/** The function Auto-refresh's timer runs. */
const TIMER_FUNCTION = "autoRefresh";

/** The function the timer of earlier builds runs, which `setTriggers_` removes. */
const EARLIER_TIMER_FUNCTION = "retryBusyCells";

/**
 * The user property that holds the interval, in minutes, of the
 * Auto-refresh timer this person's runs last made, which `setTriggers_`
 * compares with the settings.
 */
const TIMER_MINUTES_PROPERTY = "autoRefreshTimerMinutes";

/** The dialog's width and height, in pixels. */
const SETTINGS_DIALOG_SIZE = Object.freeze({ WIDTH: 480, HEIGHT: 620 });

/* ─────────────────────────────────────────────────────────────────────────────
   THE DIALOG
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * The ⚙️ Settings item: shows the dialog, with each setting as it is now.
 * The sheet waits behind it until it closes.
 *
 * @return {void}
 */
function showCryptoPriceFetchersSettings() {
  syncTriggers_();
  const page = HtmlService.createHtmlOutput(
    settingsPage_(readSettings_(), tabNames_()),
  )
    .setWidth(SETTINGS_DIALOG_SIZE.WIDTH)
    .setHeight(SETTINGS_DIALOG_SIZE.HEIGHT);
  SpreadsheetApp.getUi().showModalDialog(
    page,
    "Crypto Price Fetchers – Settings",
  );
}

/**
 * What the dialog's Save button runs, through `google.script.run`: refuses
 * settings that have a problem, naming every one and changing nothing;
 * else saves them, sets the triggers by them, and says at the bottom right
 * of the sheet what is on.
 *
 * @param {Object} settings - The settings, as the dialog shows them, by name (`SETTINGS_SPEC`)
 * @return {void}
 * @throws {Error} When the settings have a problem (`settingsProblems_`), one line each
 */
function saveCryptoPriceFetchersSettings(settings) {
  const given = withColumnInUpperCase_(settings);
  const problems = settingsProblems_(given, tabNames_());
  if (problems.length > 0) throw new Error(problems.join("\n"));
  const saved = Object.fromEntries(
    Object.keys(SETTINGS_SPEC).map((name) => [name, given[name]]),
  );
  PropertiesService.getScriptProperties().setProperty(
    SETTINGS_PROPERTY,
    JSON.stringify(saved),
  );
  setTriggers_(saved);
  SpreadsheetApp.getActiveSpreadsheet().toast(
    settingsSummary_(saved),
    "Settings saved",
    10,
  );
}

/**
 * Whether a value is an object of settings: an object, but no list.
 *
 * @param {*} settings - The value
 * @return {boolean} True for an object of settings
 */
function isSettingsObject_(settings) {
  return (
    settings !== null &&
    typeof settings === "object" &&
    !Array.isArray(settings)
  );
}

/**
 * The settings the dialog hands the script, with the column of Last Good
 * Price in upper case when it is written in letters, as it is kept.
 *
 * @param {*} settings - What the dialog handed it
 * @return {*} The settings, the column's letters in upper case
 */
function withColumnInUpperCase_(settings) {
  if (!isSettingsObject_(settings)) return settings;
  const column = settings.lastGoodPriceColumn;
  if (typeof column !== "string" || !/^[A-Za-z]*$/.test(column)) {
    return settings;
  }
  return { ...settings, lastGoodPriceColumn: column.toUpperCase() };
}

/**
 * The problems of the settings the dialog hands the script: a setting the
 * script does not read, one missing, a value the setting does not take,
 * and, while Last Good Price is on, a tab the spreadsheet does not have or
 * no column.
 *
 * @param {*} settings - What the dialog handed it
 * @param {string[]} tabs - The names of the spreadsheet's tabs
 * @return {string[]} The problems, one line each; none when the settings have none
 */
function settingsProblems_(settings, tabs) {
  if (!isSettingsObject_(settings)) {
    return ["The settings must be an object of settings"];
  }
  const unread = Object.keys(settings)
    .filter((name) => !Object.hasOwn(SETTINGS_SPEC, name))
    .map((name) => `${name} is not a setting the script reads`);
  const wrong = Object.entries(SETTINGS_SPEC).flatMap(([name, spec]) => {
    if (!Object.hasOwn(settings, name)) return [`${name} is missing`];
    if (takesValue_(spec, settings[name])) return [];
    return [
      `${name} must be ${takenWords_(spec)}; it is ${JSON.stringify(settings[name])}`,
    ];
  });
  return [...unread, ...wrong, ...lastGoodPriceProblems_(settings, tabs)];
}

/**
 * The problems of Last Good Price's tab and column while it is on: a tab
 * the spreadsheet does not have, and no column.
 *
 * @param {Object} settings - The settings the dialog handed the script
 * @param {string[]} tabs - The names of the spreadsheet's tabs
 * @return {string[]} The problems; none while it is off
 */
function lastGoodPriceProblems_(settings, tabs) {
  if (settings.lastGoodPrice !== true) return [];
  const problems = [];
  const tab = settings.lastGoodPriceTab;
  if (typeof tab === "string" && !tabs.includes(tab)) {
    problems.push(
      `lastGoodPriceTab must name a tab of this spreadsheet while lastGoodPrice is true; it is ${JSON.stringify(tab)}`,
    );
  }
  if (settings.lastGoodPriceColumn === "") {
    problems.push(
      "lastGoodPriceColumn must name a column while lastGoodPrice is true",
    );
  }
  return problems;
}

/**
 * Whether a setting takes a value.
 *
 * @param {SettingSpec} spec - The setting
 * @param {*} value - The value
 * @return {boolean} True when it takes it
 */
function takesValue_(spec, value) {
  return spec.takes === undefined
    ? spec.test(value)
    : spec.takes.includes(value);
}

/**
 * What a setting takes, in words.
 *
 * @param {SettingSpec} spec - The setting
 * @return {string} Such as "true or false"
 */
function takenWords_(spec) {
  return spec.takes === undefined ? spec.words : choiceWords_(spec.takes);
}

/**
 * The names of the spreadsheet's tabs, in order.
 *
 * @return {string[]} The names
 */
function tabNames_() {
  return SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .map((sheet) => sheet.getName());
}

/**
 * The values a setting takes, in words.
 *
 * @param {Array<(boolean|number)>} values - The values
 * @return {string} Such as "true or false", or "5, 10, 60 or 720"
 */
function choiceWords_(values) {
  const words = values.map(String);
  return `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

/**
 * The settings: those saved from the dialog, laid over the shipped ones. A
 * saved value a setting does not take, as from another build, is passed
 * over, and the log names it; a saved name the script does not read is
 * left unread.
 *
 * @return {{refreshOnOpen: boolean, refreshOnOpenMinutes: number, lastGoodPrice: boolean, lastGoodPriceTab: string, lastGoodPriceColumn: string, autoRefresh: boolean, autoRefreshMinutes: number}} The settings
 */
function readSettings_() {
  const saved = savedSettings_();
  const settings = {};
  for (const [name, spec] of Object.entries(SETTINGS_SPEC)) {
    const value = Object.hasOwn(saved, name) ? saved[name] : spec.shipped;
    if (takesValue_(spec, value)) {
      settings[name] = value;
      continue;
    }
    console.log(
      `Settings: the saved ${name}, ${JSON.stringify(value)}, is not a value it takes, so the shipped ${JSON.stringify(spec.shipped)} stands`,
    );
    settings[name] = spec.shipped;
  }
  return settings;
}

/**
 * The settings saved from the dialog, as saved.
 *
 * @return {Object} The saved settings, by name; none when none are saved, or when what is saved is not a JSON object, which the log names
 */
function savedSettings_() {
  const text =
    PropertiesService.getScriptProperties().getProperty(SETTINGS_PROPERTY);
  if (text === null) return {};
  try {
    const saved = JSON.parse(text);
    if (isSettingsObject_(saved)) return saved;
  } catch {
    // Not JSON: the log says so below
  }
  console.log(
    "Settings: what is saved is not a JSON object of settings, so the shipped settings stand",
  );
  return {};
}

/**
 * What the message of a save says: whether each setting is on, and how.
 *
 * @param {Object} settings - The settings saved
 * @return {string} Such as "Refresh on Open: on, for prices 12 hours old or more. Last Good Price: off. Auto-refresh: off."
 */
function settingsSummary_(settings) {
  const open = settings.refreshOnOpen
    ? `on, for prices ${durationWords_(settings.refreshOnOpenMinutes)} old or more`
    : "off";
  const kept = settings.lastGoodPrice
    ? `column ${settings.lastGoodPriceColumn} of the tab "${settings.lastGoodPriceTab}"`
    : "off";
  const auto = settings.autoRefresh
    ? `every ${durationWords_(settings.autoRefreshMinutes)}`
    : "off";
  return `Refresh on Open: ${open}. Last Good Price: ${kept}. Auto-refresh: ${auto}.`;
}

/**
 * A number of minutes in words, in hours from an hour up.
 *
 * @param {number} minutes - The minutes: under 60, or whole hours
 * @return {string} Such as "5 minutes", "1 hour" or "12 hours"
 */
function durationWords_(minutes) {
  return minutes < 60
    ? counted_(minutes, "minute")
    : counted_(minutes / 60, "hour");
}

/* ─────────────────────────────────────────────────────────────────────────────
   LAST GOOD PRICE
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * The best price to use: the price now when it is a number above 0, else
 * the last good price when it is, else the price now as it is.
 *
 * @param {*} currentPrice - The price now, such as a cell that calls getTokenCurrentPrice
 * @param {*} lastGoodPrice - Its last good price, such as its row's cell of the Last Good Price column
 * @return {*} The best price
 * @customfunction
 */
function useBestPrice(currentPrice, lastGoodPrice) {
  if (isGoodPrice_(currentPrice)) return currentPrice;
  if (isGoodPrice_(lastGoodPrice)) return lastGoodPrice;
  return currentPrice;
}

/**
 * Whether a value is a good price: a number above 0.
 *
 * @param {*} value - The value
 * @return {boolean} True for a good price
 */
function isGoodPrice_(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * What a run's message says of Last Good Price, while it is on: how many
 * prices it kept, or why it kept none. The menu's `runItem_` calls it as
 * each run ends.
 *
 * @return {?string} The note, or null when there is nothing to say
 */
function lastGoodPriceNote_() {
  const settings = readSettings_();
  if (!settings.lastGoodPrice) return null;
  try {
    const kept = keepLastGoodPrices_(settings);
    return kept === 0 ? null : `kept ${counted_(kept, "last good price")}`;
  } catch (error) {
    const problem =
      error !== null && typeof error.message === "string"
        ? error.message
        : String(error);
    return `kept no last good price: ${problem}`;
  }
}

/**
 * Copies each good price now on Last Good Price's tab into its row's cell
 * of Last Good Price's column: where the row has one cell whose formula
 * calls a price-now function, and the column's cell holds no formula and
 * is empty or holds another number.
 *
 * @param {Object} settings - The settings (`readSettings_`), Last Good Price on
 * @return {number} How many prices it wrote
 * @throws {Error} When the spreadsheet has no such tab
 */
function keepLastGoodPrices_(settings) {
  const tab = settings.lastGoodPriceTab;
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (sheet === null) {
    throw new Error(`the spreadsheet has no tab named "${tab}"`);
  }
  const column = columnNumber_(settings.lastGoodPriceColumn);
  let kept = 0;
  for (const row of lastGoodPriceRows_(sheet, settings.lastGoodPriceColumn)) {
    const writable =
      row.heldFormula === "" &&
      (row.held === "" || typeof row.held === "number");
    if (!isGoodPrice_(row.price) || !writable || row.held === row.price) {
      continue;
    }
    sheet.getRange(row.row, column).setValue(row.price);
    kept += 1;
  }
  return kept;
}

/**
 * The rows of a tab that Last Good Price's copy writes: those with one
 * cell whose formula calls a price-now function, each with that cell's
 * value and what Last Good Price's column holds beside it. Each column is
 * read in one call.
 *
 * @param {Object} sheet - The tab
 * @param {string} letters - Last Good Price's column, such as "J"
 * @return {Array<{row: number, price: *, held: *, heldFormula: string}>} The rows, each with its number, from 1
 */
function lastGoodPriceRows_(sheet, letters) {
  const range = sheet.getDataRange();
  const formulas = range.getFormulas();
  const values = range.getValues();
  const top = range.getRow();
  const target = sheet.getRange(
    top,
    columnNumber_(letters),
    formulas.length,
    1,
  );
  const heldFormulas = target.getFormulas();
  const held = target.getValues();
  return formulas.flatMap((row, r) => {
    const priced = row.flatMap((formula, c) =>
      PRICE_NOW_CALLS.test(formula) ? [c] : [],
    );
    if (priced.length !== 1) return [];
    return [
      {
        row: top + r,
        price: values[r][priced[0]],
        held: held[r][0],
        heldFormula: heldFormulas[r][0],
      },
    ];
  });
}

/**
 * A column's number, from its letters.
 *
 * @param {string} letters - The letters, in upper case, such as "J"
 * @return {number} The number, from 1, such as 10
 */
function columnNumber_(letters) {
  return [...letters].reduce(
    (number, letter) => number * 26 + letter.charCodeAt(0) - 64,
    0,
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   THE TRIGGERS AND THE REFRESHES
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Sets the triggers by the settings, where a trigger can be made: each
 * menu item calls it first. Where none can be made, as when the
 * spreadsheet opens, it does nothing, and a later item does it.
 *
 * @return {void}
 */
function syncTriggers_() {
  try {
    setTriggers_(readSettings_());
  } catch {
    // No trigger can be made here: a later item makes it
  }
}

/**
 * Makes the triggers of the person running it follow the settings: one
 * trigger of Refresh on Open while it is on, and one Auto-refresh timer,
 * at its interval, while it is on, made again when the interval this
 * person's last timer was made at (`TIMER_MINUTES_PROPERTY`) is not the
 * settings'. Removes the timer of earlier builds.
 *
 * @param {Object} settings - The settings (`readSettings_`)
 * @return {void}
 */
function setTriggers_(settings) {
  const triggers = ScriptApp.getProjectTriggers();
  const of = (handler) =>
    triggers.filter((trigger) => trigger.getHandlerFunction() === handler);
  const remove = (found) =>
    found.forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  remove(of(EARLIER_TIMER_FUNCTION));
  const opens = of(OPEN_FUNCTION);
  if (opens.length !== (settings.refreshOnOpen ? 1 : 0)) {
    remove(opens);
    if (settings.refreshOnOpen) {
      ScriptApp.newTrigger(OPEN_FUNCTION)
        .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet())
        .onOpen()
        .create();
    }
  }
  const timers = of(TIMER_FUNCTION);
  const mine = PropertiesService.getUserProperties();
  const madeEvery = Number(mine.getProperty(TIMER_MINUTES_PROPERTY));
  const wanted = settings.autoRefresh ? 1 : 0;
  const stale = wanted === 1 && madeEvery !== settings.autoRefreshMinutes;
  if (timers.length !== wanted || stale) {
    remove(timers);
    if (settings.autoRefresh) {
      makeTimer_(settings.autoRefreshMinutes);
      mine.setProperty(
        TIMER_MINUTES_PROPERTY,
        String(settings.autoRefreshMinutes),
      );
    }
  }
}

/**
 * Makes Auto-refresh's timer.
 *
 * @param {number} minutes - Its interval: under 60, or whole hours
 * @return {void}
 */
function makeTimer_(minutes) {
  const builder = ScriptApp.newTrigger(TIMER_FUNCTION).timeBased();
  const timer =
    minutes < 60
      ? builder.everyMinutes(minutes)
      : builder.everyHours(minutes / 60);
  timer.create();
}

/**
 * What Refresh on Open's trigger runs as the spreadsheet opens: refreshes
 * the prices now when they are as old as the age chosen, or older, and
 * says what it did at the bottom right; nothing while another Refresh on
 * Open or an Auto-refresh runs (`whileAlone_`).
 *
 * @return {void}
 */
function refreshOnOpen() {
  const settings = readSettings_();
  if (!settings.refreshOnOpen || quotaRefusalKept_("Refresh on Open")) return;
  if (pricesYoungerThan_(settings.refreshOnOpenMinutes)) return;
  whileAlone_("Refresh on Open", () =>
    refreshPrices_(SpreadsheetApp.getActiveSpreadsheet(), "Refresh on Open"),
  );
}

/**
 * What Auto-refresh's timer runs: refreshes the prices now, with its
 * message in the log only; nothing while the prices are younger than its
 * interval less a minute, as after a Refresh, or while a Refresh on Open
 * or another Auto-refresh runs (`whileAlone_`).
 *
 * @return {void}
 */
function autoRefresh() {
  const settings = readSettings_();
  if (!settings.autoRefresh || quotaRefusalKept_("Auto-refresh")) return;
  if (pricesYoungerThan_(settings.autoRefreshMinutes - 1)) return;
  whileAlone_("Auto-refresh", () => refreshPrices_(null, "Auto-refresh"));
}

/**
 * Whether the prices are younger than a number of minutes: whether the
 * last round of refreshes that reached every cell began within them
 * (`REFRESHED_PROPERTY`).
 *
 * @param {number} minutes - The minutes
 * @return {boolean} True when they are younger; false when no age is kept
 */
function pricesYoungerThan_(minutes) {
  const refreshedAt = Number(
    PropertiesService.getScriptProperties().getProperty(REFRESHED_PROPERTY),
  );
  return Date.now() - refreshedAt < minutes * 60000;
}

/**
 * Runs a refresh while it holds the spreadsheet's document lock, so two
 * refreshes of Refresh on Open and Auto-refresh, of one person or of two,
 * never run at once; when another holds it, logs that and runs nothing.
 *
 * @param {string} title - The refresh, for the log
 * @param {function(): void} refresh - The refresh
 * @return {void}
 */
function whileAlone_(title, refresh) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(0)) {
    console.log(
      `${title}: another refresh is running, so no cell runs again this time`,
    );
    return;
  }
  try {
    refresh();
  } finally {
    lock.releaseLock();
  }
}

/**
 * What the timer of earlier builds runs, until its first run after the
 * paste: sets the triggers by the settings, which removes that timer.
 *
 * @return {void}
 */
function retryBusyCells() {
  syncTriggers_();
}

/**
 * Whether the price scripts keep Apps Script's refusal for its daily
 * quota, which the log then names, so a refresh runs no cell.
 *
 * @param {string} title - The refresh, for the log
 * @return {boolean} True while the refusal is kept
 */
function quotaRefusalKept_(title) {
  if (CacheService.getScriptCache().get(EXCHANGE_QUOTA_CACHE_KEY) === null) {
    return false;
  }
  console.log(
    `${title}: the price scripts keep Apps Script's refusal for its daily quota, so no cell runs again this time`,
  );
  return true;
}
