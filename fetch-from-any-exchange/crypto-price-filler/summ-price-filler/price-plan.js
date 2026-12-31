/**
 * What each row of a file for Summ gets from the Summ price filler: a
 * price of its token, its reference price turned into USD, or nothing;
 * the prices that asks for, each once; and the rows once priced.
 * @module summ-price-filler/price-plan
 *
 * What: `planRow` decides each row's plan from the settings and the
 * row's cells, in this order:
 *
 * 1. A reference price stated in a currency summ-csv's settings do not
 *    take (`referencePriceCurrencies`, USD alone as shipped), such as the
 *    owner's `25` `DAI`, is turned into USD, whatever the row's type: the
 *    plan asks the price of the token that prices the currency
 *    (`tokenOfCurrency`), at the row's time, by which the amount is
 *    multiplied. One whose currency has no such token is left out, since
 *    summ-csv refuses a reference price in such a currency, and the report
 *    names it, with what it was. One with no amount above zero is kept,
 *    for summ-csv's check to refuse.
 * 2. A row of a type the settings do not price is kept as it is.
 * 3. A row with a reference price already is kept as it is, unless the
 *    run replaces those (`--overwrite`).
 * 4. Any other row asks the price of its token (`tokenOfRow`), at its
 *    time; a row whose token is not found gets no price, with the reason.
 *
 * `rowsForCheck` gives the rows as they will be written, but for the
 * prices asked, for summ-csv's check before any price is asked.
 * `lookupsOf` gives each token and time the plans ask for, once each,
 * with the lines of the rows that ask it, which the warning of prices far
 * apart names.
 * `applyPrices` writes each price into its row, in USD, as a number,
 * which summ-csv writes as plain decimal text, never in exponent form
 * (`plainNumberText`), and gives each row's outcome for the report. A row
 * to be priced by its own token whose price no source gave keeps its
 * reference price: an empty one, or, run with `--overwrite`, the one it
 * had; a reference price in another currency whose token no source priced
 * is left out.
 *
 * Fit: the command line (`command-line.js`) plans the rows, asks the
 * prices with `getCryptoPriceAndSource` (`sources/price.js`), and writes
 * the rows through summ-csv's `writeSummCsv`.
 */

import { isBlank, isDecimalAboveZero } from "../../../summ-csv/values.js";
import { tokenOfCurrency, tokenOfRow } from "./token-match.js";

/** The currency of every price the sources give, as a reference price names it. */
export const PRICE_CURRENCY = "USD";

/**
 * The significant digits a reference price turned into USD keeps: enough
 * for any price the sources give, and too few to hold the error a product
 * of two JavaScript numbers can add in its last digits.
 */
const PRODUCT_DIGITS = 15;

/**
 * A row's plan.
 *
 * @typedef {Object} RowPlan
 * @property {string} action - "keep", "price", "convert" or "unpriced"
 * @property {string} [why] - For "keep", why: "type", "priced" or "unreadable"
 * @property {string} [token] - For "price" and "convert", the token whose price is asked, by its key in the token list
 * @property {string} [amount] - For "convert", the reference price, in the other currency
 * @property {string} [currency] - For "convert", that currency
 * @property {string} [problem] - For "unpriced", why the row gets no price
 * @property {boolean} [clear] - For "unpriced", whether its reference price is left out
 */

/**
 * What a plan reads besides the row.
 *
 * @typedef {Object} PlanContext
 * @property {string[]} pricedTypes - The types of rows that get a price
 * @property {boolean} overwrite - Whether a reference price already given is replaced
 * @property {string[]} fiat - The currencies summ-csv takes a reference price in
 * @property {Object<string, Object>} chains - summ-csv's chains, by Summ's name
 * @property {Map<string, string>} index - The tokens' keys, by network and contract (`tokenIndex`)
 * @property {Object<string, Object>} tokens - The token list's tokens, by key
 */

/**
 * The plan of a row whose reference price is stated in a currency
 * summ-csv does not take.
 *
 * @param {Object<string, string>} row - The row
 * @param {string} currency - The currency
 * @param {PlanContext} context - What the plan reads
 * @returns {RowPlan} The plan
 */
function conversionPlan(row, currency, context) {
  const amount = row.referencePrice;
  if (typeof amount !== "string" || !isDecimalAboveZero(amount))
    return { action: "keep", why: "unreadable" };
  const match = tokenOfCurrency(currency, row, context);
  if ("token" in match)
    return {
      action: "convert",
      token: match.token,
      amount: row.referencePrice,
      currency,
    };
  return {
    action: "unpriced",
    problem: `${match.problem}; its reference price, ${row.referencePrice} ${currency}, is left out`,
    clear: true,
  };
}

/**
 * Decides what a row gets.
 *
 * @param {Object<string, string>} row - The row, by the Summ CSV writer's keys
 * @param {PlanContext} context - What the plan reads
 * @returns {RowPlan} The plan
 */
export function planRow(row, context) {
  const currency = row.referencePriceCurrency;
  if (!isBlank(currency) && !context.fiat.includes(currency))
    return conversionPlan(row, currency, context);
  if (!context.pricedTypes.includes(row.type))
    return { action: "keep", why: "type" };
  if (!isBlank(row.referencePrice) && !context.overwrite)
    return { action: "keep", why: "priced" };
  const match = tokenOfRow(row, context);
  if ("token" in match) return { action: "price", token: match.token };
  return { action: "unpriced", problem: match.problem, clear: false };
}

/**
 * The rows as they will be written, but for the prices asked: a reference
 * price to turn into USD stated in USD already, and one to leave out left
 * out, so summ-csv's check of them finds what would stop the file being
 * written before any price is asked.
 *
 * @param {Array<{row: Object<string, string>}>} entries - The rows, as `readSummFile` gives them
 * @param {RowPlan[]} plans - Each row's plan
 * @returns {Array<Object<string, string>>} The rows to check
 */
export function rowsForCheck(entries, plans) {
  return entries.map(({ row }, at) => {
    const plan = plans[at];
    if (plan.action === "convert")
      return { ...row, referencePriceCurrency: PRICE_CURRENCY };
    if (plan.action === "unpriced" && plan.clear)
      return { ...row, referencePrice: "", referencePriceCurrency: "" };
    return row;
  });
}

/**
 * The key of a token's price at a time.
 *
 * @param {string} token - The token's key in the list
 * @param {string} timestamp - The time, as Summ's `YYYY-MM-DD HH:MM:SS`, in UTC
 * @returns {string} The key
 */
export function lookupKey(token, timestamp) {
  return `${token} ${timestamp}`;
}

/**
 * Each token and time the plans ask a price for, once each, with the
 * lines of the rows whose plans ask it.
 *
 * @param {Array<{line: number, row: Object<string, string>}>} entries - The rows
 * @param {RowPlan[]} plans - Each row's plan
 * @returns {Map<string, {token: string, timestamp: string, lines: number[]}>} The lookups, by `lookupKey`
 */
export function lookupsOf(entries, plans) {
  const lookups = new Map();
  entries.forEach(({ line, row }, at) => {
    const { action, token } = plans[at];
    if (action !== "price" && action !== "convert") return;
    const key = lookupKey(token, row.timestamp);
    const found = lookups.get(key);
    if (found === undefined)
      lookups.set(key, { token, timestamp: row.timestamp, lines: [line] });
    else found.lines.push(line);
  });
  return lookups;
}

/**
 * A row's reference price left out.
 *
 * @param {Object<string, string>} row - The row
 * @returns {Object<string, string>} The row, without a reference price
 */
function withoutReference(row) {
  return { ...row, referencePrice: "", referencePriceCurrency: "" };
}

/**
 * A row as its plan and the prices make it, and its outcome.
 *
 * @param {Object<string, string>} row - The row
 * @param {RowPlan} plan - Its plan
 * @param {Map<string, {price: ?number, source: ?string}>} prices - The prices asked, by `lookupKey`
 * @returns {Array} The row as written, and its outcome
 */
function applyPlan(row, plan, prices) {
  if (plan.action === "keep") return [row, { result: "kept", why: plan.why }];
  if (plan.action === "unpriced")
    return [
      plan.clear ? withoutReference(row) : row,
      { result: "unpriced", problem: plan.problem },
    ];
  const { price, source } = prices.get(lookupKey(plan.token, row.timestamp));
  const at = `${row.timestamp} UTC`;
  if (plan.action === "price") {
    if (price === null)
      return [
        row,
        {
          result: "unpriced",
          problem: isBlank(row.referencePrice)
            ? `no source gave a price above zero for ${plan.token} at ${at}`
            : `no source gave a price above zero for ${plan.token} at ${at}; it keeps the reference price it had, ${row.referencePrice} ${row.referencePriceCurrency}`,
        },
      ];
    const priced = {
      ...row,
      referencePrice: price,
      referencePriceCurrency: PRICE_CURRENCY,
    };
    return [priced, { result: "priced", source }];
  }
  if (price === null)
    return [
      withoutReference(row),
      {
        result: "unpriced",
        problem: `no source gave a price above zero for ${plan.token}, which prices ${plan.currency}, at ${at}; its reference price, ${plan.amount} ${plan.currency}, is left out`,
      },
    ];
  const product = Number(plan.amount) * price;
  const converted = {
    ...row,
    referencePrice: Number(product.toPrecision(PRODUCT_DIGITS)),
    referencePriceCurrency: PRICE_CURRENCY,
  };
  return [converted, { result: "converted", source, currency: plan.currency }];
}

/**
 * The outcome of a row, for the report.
 *
 * @typedef {Object} RowOutcome
 * @property {number} line - The row's line in the file
 * @property {string} result - "kept", "priced", "converted" or "unpriced"
 * @property {string} [why] - For "kept", why (`RowPlan`)
 * @property {string} [source] - For "priced" and "converted", the source that gave the price
 * @property {string} [currency] - For "converted", the currency turned into USD
 * @property {string} [problem] - For "unpriced", why the row has no price
 */

/**
 * Writes each price into its row, as its plan says.
 *
 * @param {Array<{line: number, row: Object<string, string>}>} entries - The rows, as `readSummFile` gives them
 * @param {RowPlan[]} plans - Each row's plan
 * @param {Map<string, {price: ?number, source: ?string}>} prices - The price of each lookup, by `lookupKey`
 * @returns {{rows: Array<Object<string, *>>, outcomes: RowOutcome[]}} The rows as they are to be written, and each row's outcome
 */
export function applyPrices(entries, plans, prices) {
  const rows = [];
  const outcomes = [];
  entries.forEach(({ line, row }, at) => {
    const [written, outcome] = applyPlan(row, plans[at], prices);
    rows.push(written);
    outcomes.push({ line, ...outcome });
  });
  return { rows, outcomes };
}
