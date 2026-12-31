/**
 * The days on which a run priced a token far apart, for the warning both
 * fillers print once every price is asked.
 * @module utils/far-apart-prices
 *
 * What: two prices a run gives one token on one day can lie far apart
 * though the token's price moved little, when they come from different
 * sources or pools, as when one is the close of a pool's candle at its
 * time and another the mean of another pool's nearest candles, one of
 * them days away. `farApartDays` finds each token's UTC days on which its
 * highest price is at least the setting's number of times its lowest,
 * and `farApartWarning` gives the warning: a line for each such day, with
 * its lowest and highest prices, the time of each, where the file holds
 * it and the source that gave it, for `printWarning`
 * (`lib/terminal-colors.js`) to print.
 *
 * Fit: crypto-price-filler's `index.js` checks its rows' prices against
 * its setting `FAR_APART_PRICES_RATIO`, and the Summ price filler
 * (`summ-price-filler/command-line.js`) its lookups' against its setting
 * `farApartPricesRatio`.
 */

import { plainNumberText } from "../../../summ-csv/values.js";

/**
 * A price a run gave a token at a time.
 *
 * @typedef {Object} PricedTime
 * @property {string} token - The token, by its key in supported-tokens.json
 * @property {string} time - The time priced, in UTC, written YYYY-MM-DD HH:mm:ss
 * @property {?number} price - The price in USD, or null for none
 * @property {?string} source - The source that gave it, or null when the run did not keep it
 * @property {string} where - Where the file holds the price, such as "row 3" or "line 4"
 */

/**
 * A token's day whose prices lie far apart.
 *
 * @typedef {Object} FarApartDay
 * @property {string} token - The token
 * @property {string} day - The UTC day, written YYYY-MM-DD
 * @property {PricedTime} lowest - The day's lowest price
 * @property {PricedTime} highest - The day's highest price
 */

/**
 * Each token's UTC days on which its highest price is at least `ratio`
 * times its lowest, in the order the days first appear among the prices.
 *
 * @param {PricedTime[]} priced - The prices the run gave; one of null is passed over
 * @param {number} ratio - The setting: how many times the lowest price the highest must be, a number above 1
 * @returns {FarApartDay[]} The days, each with its lowest and highest price
 */
export function farApartDays(priced, ratio) {
  const days = new Map();
  for (const one of priced) {
    if (typeof one.price !== "number" || !(one.price > 0)) continue;
    const day = one.time.slice(0, 10);
    const key = `${one.token} ${day}`;
    const found = days.get(key);
    if (found === undefined) {
      days.set(key, { token: one.token, day, lowest: one, highest: one });
      continue;
    }
    if (one.price < found.lowest.price) found.lowest = one;
    if (one.price > found.highest.price) found.highest = one;
  }
  return [...days.values()].filter(
    ({ lowest, highest }) => highest.price >= ratio * lowest.price,
  );
}

/**
 * A price of the warning: its amount, written in plain decimals, as
 * summ-csv writes a number, its time of day, where the file holds it and,
 * when the run kept it, its source.
 *
 * @param {PricedTime} one - The price
 * @returns {string} The words
 */
function pricedWords({ price, time, where, source }) {
  const from = source === null ? "" : `, from ${source}`;
  return `$${plainNumberText(price)} at ${time.slice(11)}, ${where}${from}`;
}

/**
 * The warning of the days whose prices lie far apart.
 *
 * @param {FarApartDay[]} days - The days (`farApartDays`)
 * @param {Object} setting - The setting the days were found by
 * @param {number} setting.ratio - Its value
 * @param {string} setting.name - Its name in the settings, such as `FAR_APART_PRICES_RATIO`
 * @returns {?string} The warning, a line for each day after the first, or null when no day is far apart
 */
export function farApartWarning(days, { ratio, name }) {
  if (days.length === 0) return null;
  const count = days.length === 1 ? "1 day" : `${days.length} days`;
  return [
    `Warning: on ${count}, a token's highest price was ${ratio} or more times its lowest of the same UTC day (${name} in the settings). ` +
      "Prices that far apart on one day can come from sources or pools that disagree, so check them before you use the file:",
    ...days.map(({ token, day, lowest, highest }) => {
      const times = Number((highest.price / lowest.price).toPrecision(3));
      return `${token} on ${day}: ${pricedWords(lowest)}; ${pricedWords(highest)}, ${times} times as much`;
    }),
  ].join("\n");
}
