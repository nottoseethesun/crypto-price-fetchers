/**
 * The columns of the CSV files crypto-price-filler and its backfill read,
 * and the check that a file has those a tool needs.
 * @module utils/columns
 *
 * What: a CSV file's first line names its columns. The file given to
 * crypto-price-filler needs two: a column of dates and a column of
 * amounts, the number of tokens in each row. The settings name them, in
 * `INPUT_COLUMNS` (`config-example.json`, checked against
 * `SETTINGS_SCHEMA` in `config.js`): each by the text its name holds, in
 * any letter case, and, where more than one column's name holds it, by a
 * text the one to take also holds. crypto-price-filler adds three columns
 * of its own, `ADDED_COLUMNS`. Backfill reads a file crypto-price-filler
 * wrote, so it needs that file's column of amounts and those three.
 *
 * `fillerColumns` and `backfillColumns` find the columns a tool needs in
 * a file's names, or throw an error that lists each one the file lacks,
 * the columns it has, and where the repo's README lists the columns a
 * file needs.
 *
 * Fit: `index.js` and `backfill.js` check their file with these as soon
 * as they have read its first line, before anything else is done with it.
 */

/** The three columns crypto-price-filler adds to a file, by what each holds. */
export const ADDED_COLUMNS = Object.freeze({
  price: "$usd price",
  usdAmount: "$usd amount",
  grandTotal: "grand total ($usd)",
});

/** The heading of the README's section that lists the columns each tool's file needs. */
const USAGE = Object.freeze({
  filler: "Usage of crypto-price-filler.js",
  backfill: "Usage of backfill.js",
});

/**
 * The column of a file that the settings name: the first whose name holds
 * the column's `NAME_HOLDS`, in any letter case; or, when the column has a
 * `PREFERRED_NAME_HOLDS`, the first of those whose name also holds that
 * text, as written, when there is one. The tool's own `$usd amount` is
 * passed over, since its name holds "amount" and it is no column of the
 * file's amounts.
 *
 * @param {string[]} headers - The file's columns, as its first line names them
 * @param {{NAME_HOLDS: string, PREFERRED_NAME_HOLDS: (string|undefined)}} column - The column, as `INPUT_COLUMNS` names it
 * @returns {(string|undefined)} The column's name in the file, or undefined when the file has none
 */
function columnNamed(headers, column) {
  const holds = column.NAME_HOLDS.toLowerCase();
  const named = headers.filter(
    (header) =>
      header.toLowerCase().includes(holds) &&
      !header.includes(ADDED_COLUMNS.usdAmount),
  );
  const preferred = column.PREFERRED_NAME_HOLDS;
  if (preferred === undefined) return named[0];
  return named.find((header) => header.includes(preferred)) ?? named[0];
}

/**
 * The words for a column the settings name, in a refusal.
 *
 * @param {string} what - What the column holds, such as "amounts"
 * @param {{NAME_HOLDS: string}} column - The column, as `INPUT_COLUMNS` names it
 * @returns {string} Such as `a column of amounts, one whose name holds "amount"`
 */
function settingsColumn(what, column) {
  return `a column of ${what}, one whose name holds ${JSON.stringify(column.NAME_HOLDS)}`;
}

/**
 * The error a tool stops with when its file lacks a column it needs.
 *
 * @param {string} file - The file
 * @param {string[]} headers - The file's columns, as its first line names them
 * @param {string[]} lacking - Each column it lacks, in words
 * @param {string} usage - The heading of the README's section that lists the columns the tool's file needs
 * @returns {Error} The error, whose message names the file, each column it lacks, the columns it has, and the README's section
 */
function refusal(file, headers, lacking, usage) {
  return new Error(
    [
      `${file} lacks ${lacking.length === 1 ? "a column" : "columns"} it needs:`,
      ...lacking.map((column) => `  - ${column}`),
      `Its columns are: ${headers.join(", ")}`,
      `The columns a file needs are listed in the repo's README.md, under "${usage}".`,
    ].join("\n"),
  );
}

/**
 * Finds the columns crypto-price-filler needs in the file it is given:
 * its column of dates and its column of amounts.
 *
 * @param {string} file - The file
 * @param {string[]} headers - The file's columns, as its first line names them
 * @param {{DATES: Object, AMOUNTS: Object}} inputColumns - The settings' `INPUT_COLUMNS`
 * @returns {{date: string, amount: string}} The name of each column in the file
 * @throws {Error} When the file lacks either, listing each one lacking, the columns it has, and where the README lists the columns it needs
 */
export function fillerColumns(file, headers, inputColumns) {
  const date = columnNamed(headers, inputColumns.DATES);
  const amount = columnNamed(headers, inputColumns.AMOUNTS);
  const lacking = [];
  if (date === undefined)
    lacking.push(settingsColumn("dates", inputColumns.DATES));
  if (amount === undefined)
    lacking.push(settingsColumn("amounts", inputColumns.AMOUNTS));
  if (lacking.length > 0) throw refusal(file, headers, lacking, USAGE.filler);
  return { date, amount };
}

/**
 * Finds the columns backfill needs in a file crypto-price-filler wrote:
 * its column of amounts and the three crypto-price-filler added, each of
 * the three by the name crypto-price-filler gives it, or by a name that
 * holds it.
 *
 * @param {string} file - The file
 * @param {string[]} headers - The file's columns, as its first line names them
 * @param {{AMOUNTS: Object}} inputColumns - The settings' `INPUT_COLUMNS`
 * @returns {{priceColName: string, amountColName: string, usdAmountColName: string, grandTotalColName: string}} The name of each column in the file
 * @throws {Error} When the file lacks one, listing each one lacking, the columns it has, and where the README lists the columns it needs
 */
export function backfillColumns(file, headers, inputColumns) {
  const added = (name) => headers.find((header) => header.includes(name));
  const columns = {
    priceColName: added(ADDED_COLUMNS.price),
    amountColName: columnNamed(headers, inputColumns.AMOUNTS),
    usdAmountColName: added(ADDED_COLUMNS.usdAmount),
    grandTotalColName: added("grand total"),
  };
  const words = {
    priceColName: `the column ${JSON.stringify(ADDED_COLUMNS.price)}`,
    amountColName: settingsColumn("amounts", inputColumns.AMOUNTS),
    usdAmountColName: `the column ${JSON.stringify(ADDED_COLUMNS.usdAmount)}`,
    grandTotalColName: `the column ${JSON.stringify(ADDED_COLUMNS.grandTotal)}`,
  };
  const lacking = Object.keys(columns)
    .filter((column) => columns[column] === undefined)
    .map((column) => words[column]);
  if (lacking.length > 0) throw refusal(file, headers, lacking, USAGE.backfill);
  return columns;
}
