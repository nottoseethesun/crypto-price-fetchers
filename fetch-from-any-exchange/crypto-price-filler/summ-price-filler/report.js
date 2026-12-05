/**
 * The report the Summ price filler prints once its file is written.
 * @module summ-price-filler/report
 *
 * What: `reportLines` gives the report's lines, from each row's outcome
 * (`applyPrices`, `price-plan.js`):
 *
 * 1. The rows read, and how many of them were to be priced: those priced,
 *    those turned into USD and those this run gave no price.
 * 2. The rows priced, counted by the source that gave each price; then
 *    each row priced by the mean of the nearest candles before and after
 *    its time (`NEAREST_CANDLES_SOURCE`), by its line, since its price is
 *    one near its time rather than one at it.
 * 3. The reference prices turned into USD, counted by their currency and
 *    the source of its price.
 * 4. Each row this run gave no price, by its line in the file, with why.
 *    A row to be priced by its own token keeps the reference price it
 *    had, none or, with `--overwrite`, the USD one given; a reference
 *    price in another currency that could not be turned into USD is left
 *    out, and the line says what it was.
 * 5. The rows kept as they were, counted by why: a type the settings do
 *    not price, a reference price given already, or a reference price the
 *    run cannot read, which summ-csv's check refuses before any price is
 *    asked.
 *
 * A part with no row is left out.
 *
 * Fit: the command line (`command-line.js`) prints the lines, then where
 * it wrote the file.
 */

import { NEAREST_CANDLES_SOURCE } from "../sources/geckoterminal.js";

/** Each reason a row is kept as it was, in the report's words. */
const KEPT_BECAUSE = Object.freeze({
  type: "of a type the settings do not price",
  priced: "with a reference price already",
  unreadable: "with a reference price the run cannot read",
});

/**
 * A count of rows, in words.
 *
 * @param {number} count - The count
 * @returns {string} Such as '1 row' or '3 rows'
 */
function rows(count) {
  return count === 1 ? "1 row" : `${count} rows`;
}

/**
 * The outcomes counted by a name each gives, one indented line for each
 * name, in the order the names first come.
 *
 * @param {Array<Object>} outcomes - The outcomes
 * @param {function(Object): string} nameOf - The name an outcome is counted under
 * @returns {string[]} The lines
 */
function countsBy(outcomes, nameOf) {
  const counts = new Map();
  for (const outcome of outcomes) {
    const name = nameOf(outcome);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => `  ${name}: ${count}`);
}

/**
 * The report's lines.
 *
 * @param {Array<import('./price-plan.js').RowOutcome>} outcomes - Each row's outcome, in the file's order
 * @returns {string[]} The lines
 */
export function reportLines(outcomes) {
  const of = (result) => outcomes.filter((one) => one.result === result);
  const priced = of("priced");
  const converted = of("converted");
  const unpriced = of("unpriced");
  const kept = of("kept");
  const lines = [
    `Read ${rows(outcomes.length)}, ${rows(priced.length + converted.length + unpriced.length)} of them to price.`,
  ];
  if (priced.length > 0)
    lines.push(
      `Priced: ${rows(priced.length)}, by source:`,
      ...countsBy(priced, (one) => one.source),
    );
  const nearest = priced.filter((one) => one.source === NEAREST_CANDLES_SOURCE);
  if (nearest.length > 0)
    lines.push(
      `Priced by the mean of the nearest candles before and after their time, not by one at it: ${rows(nearest.length)}:`,
      ...nearest.map((one) => `  line ${one.line}`),
    );
  if (converted.length > 0)
    lines.push(
      `Reference prices turned into USD: ${rows(converted.length)}, by currency and source:`,
      ...countsBy(converted, (one) => `${one.currency}, by ${one.source}`),
    );
  if (unpriced.length > 0)
    lines.push(
      `Given no price by this run: ${rows(unpriced.length)}:`,
      ...unpriced.map((one) => `  line ${one.line}: ${one.problem}`),
    );
  if (kept.length > 0)
    lines.push(
      `Kept as they were: ${rows(kept.length)}:`,
      ...countsBy(kept, (one) => KEPT_BECAUSE[one.why]),
    );
  return lines;
}
