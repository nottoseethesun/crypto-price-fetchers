/**
 * migrate-to-current-price-functions.gs: renames, in every formula of a
 * spreadsheet, each call of dexToolsGetTokenPrice and dexToolsGetTokenFDV
 * to getTokenCurrentPrice and getTokenCurrentFDV, which take the same
 * arguments and ask the price services in the order of priority for
 * current values. The arguments stay as they are.
 *
 * It is no part of the file the build step gives. Paste it into the
 * spreadsheet's project in Apps Script, beside crypto-price-fetchers, as a
 * file of its own; run previewCurrentPriceMigration from the editor to
 * see what would change, then migrateToCurrentPriceFunctions to change it; about
 * a minute later, the preview again, and the migration once more when it
 * still counts a formula, since a first run in Sheets has missed a cell. A
 * second run renames only what is left. The file may be deleted
 * afterwards. The README of the repo's crypto-price-fetchers/ folder, in
 * its section Install in Google Sheets, gives the steps.
 *
 * How:
 *
 * - A call is either function's name, in any letter case, that is not the
 *   end of a longer name, followed by `(`. Text between double quotes in a
 *   formula is left as it is.
 * - Each tab's formulas are read at once, and only a formula that changes
 *   is written back to its cell, which then runs again; no other cell is
 *   written.
 * - When it ends, it says in the log, and at the bottom right of the
 *   sheet, how many formulas of each tab it changed, or would change.
 * - No top-level name here is a name of the pasted file, whose project
 *   this file joins. The repo's tests load the two together, and a name
 *   they shared would stop the load.
 *
 * @see https://github.com/nottoseethesun/crypto-price-fetchers
 */

/**
 * The new name of each old function, by the old name in lowercase. Not a
 * setting.
 */
const CURRENT_PRICE_FUNCTION_NAMES = Object.freeze({
  dextoolsgettokenprice: "getTokenCurrentPrice",
  dextoolsgettokenfdv: "getTokenCurrentFDV",
});

/**
 * A call of either old function: its name, in any letter case, with no
 * letter, digit, `_` or `.` before it, and a `(` after it, which the match
 * leaves out.
 */
const RANKED_FUNCTION_OLD_CALL =
  /(?<![A-Za-z0-9_.])dexToolsGetToken(?:Price|FDV)(?=\s*\()/gi;

/**
 * Says, in the log and at the bottom right of the sheet, how many formulas
 * of each tab migrateToCurrentPriceFunctions would change, writing nothing.
 *
 * @return {string} What it says
 */
function previewCurrentPriceMigration() {
  return currentPriceMigration_(false);
}

/**
 * Renames each call of dexToolsGetTokenPrice and dexToolsGetTokenFDV in
 * every formula of every tab, and says, in the log and at the bottom right
 * of the sheet, how many formulas of each tab it changed.
 *
 * @return {string} What it says
 */
function migrateToCurrentPriceFunctions() {
  return currentPriceMigration_(true);
}

/**
 * A formula with each call of an old function renamed; text between double
 * quotes, where `""` stands for one quote, stays as it is.
 *
 * @param {string} formula - The formula
 * @return {string} The formula, its calls renamed
 */
function currentPriceFunctionRenamed_(formula) {
  return formula
    .split(/("(?:[^"]|"")*")/)
    .map((part, at) =>
      at % 2 === 1
        ? part
        : part.replace(
            RANKED_FUNCTION_OLD_CALL,
            (name) => CURRENT_PRICE_FUNCTION_NAMES[name.toLowerCase()],
          ),
    )
    .join("");
}

/**
 * Renames the calls in every tab's formulas, or only counts the formulas
 * that would change, and says how many of each tab.
 *
 * @param {boolean} write - Whether to write the renamed formulas
 * @return {string} What it says
 */
function currentPriceMigration_(write) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const counts = [];
  let total = 0;
  for (const sheet of spreadsheet.getSheets()) {
    const range = sheet.getDataRange();
    let changed = 0;
    range.getFormulas().forEach((row, r) =>
      row.forEach((formula, c) => {
        const renamed = currentPriceFunctionRenamed_(formula);
        if (renamed === formula) return;
        changed += 1;
        if (write) {
          sheet
            .getRange(range.getRow() + r, range.getColumn() + c)
            .setFormula(renamed);
        }
      }),
    );
    if (changed > 0) counts.push(`${sheet.getName()}: ${changed}`);
    total += changed;
  }
  const said =
    total === 0
      ? "No formula calls dexToolsGetTokenPrice or dexToolsGetTokenFDV."
      : `${write ? "Renamed" : "Would rename"} the calls in ${total} formula${total === 1 ? "" : "s"}: ${counts.join(", ")}.`;
  console.log(said);
  spreadsheet.toast(said, "Migration to the current-price functions", 10);
  return said;
}
