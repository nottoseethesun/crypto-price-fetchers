/**
 * Tests of the check of the prices a run gave a token far apart on one
 * UTC day, and of its warning (`utils/far-apart-prices.js`).
 * @module tests/far-apart-prices.test
 *
 * The prices are made up, each as a filler hands it to the check.
 */

import { describe, it, expect } from "vitest";
import { farApartDays, farApartWarning } from "../utils/far-apart-prices.js";

/**
 * A price a run gave, as the fillers hand it to the check.
 *
 * @param {string} time - The time, in UTC, written YYYY-MM-DD HH:mm:ss
 * @param {?number} price - The price, or null for none
 * @param {Object} [more] - The token, the source and where the file holds it
 * @returns {import('../utils/far-apart-prices.js').PricedTime} The price
 */
function priced(time, price, more = {}) {
  return {
    token: "drkr",
    time,
    price,
    source: "GeckoTerminal",
    where: "row 1",
    ...more,
  };
}

describe("farApartDays", () => {
  it("finds a token's UTC day whose highest price is the ratio times its lowest, or more, with the two", () => {
    const low = priced("2025-05-30 03:31:45", 0.00056, { where: "row 2" });
    const high = priced("2025-05-30 11:03:15", 0.29366, { where: "row 1" });
    const between = priced("2025-05-30 20:00:00", 0.01);

    expect(farApartDays([high, low, between], 10)).toEqual([
      { token: "drkr", day: "2025-05-30", lowest: low, highest: high },
    ]);
  });

  it("finds a day whose highest is just the ratio times its lowest, and passes over one below it", () => {
    const at = (price) => priced("2025-05-30 12:00:00", price);

    expect(farApartDays([at(1), at(10)], 10)).toHaveLength(1);
    expect(farApartDays([at(1), at(9.99)], 10)).toEqual([]);
  });

  it("keeps each token and each UTC day apart, and passes over a time no source priced", () => {
    const prices = [
      priced("2025-05-30 23:59:59", 0.001),
      priced("2025-05-31 00:00:00", 1),
      priced("2025-05-30 12:00:00", 1, { token: "pls" }),
      priced("2025-05-30 13:00:00", null),
    ];

    expect(farApartDays(prices, 10)).toEqual([]);
  });
});

describe("farApartWarning", () => {
  it("names the setting and, for each day, its lowest and highest prices in plain decimals, the time of each, where the file holds it, its source, and how many times the lowest the highest is", () => {
    const low = priced("2025-05-30 03:31:45", 5.6e-7, {
      where: "row 2",
      source: "GeckoTerminal nearest candles",
    });
    const high = priced("2025-05-30 11:03:15", 0.00029366, {
      where: "row 1",
    });
    const other = priced("2025-06-01 09:00:00", 0.5, {
      token: "pls",
      where: "lines 4 and 9",
      source: null,
    });
    const otherHigh = priced("2025-06-01 21:00:00", 6, {
      token: "pls",
      where: "line 7",
      source: "CoinGecko",
    });

    expect(
      farApartWarning(
        [
          { token: "drkr", day: "2025-05-30", lowest: low, highest: high },
          {
            token: "pls",
            day: "2025-06-01",
            lowest: other,
            highest: otherHigh,
          },
        ],
        { ratio: 10, name: "FAR_APART_PRICES_RATIO" },
      ),
    ).toBe(
      [
        "Warning: on 2 days, a token's highest price was 10 or more times its lowest of the same UTC day (FAR_APART_PRICES_RATIO in the settings). Prices that far apart on one day can come from sources or pools that disagree, so check them before you use the file:",
        "drkr on 2025-05-30: $0.00000056 at 03:31:45, row 2, from GeckoTerminal nearest candles; $0.00029366 at 11:03:15, row 1, from GeckoTerminal, 524 times as much",
        "pls on 2025-06-01: $0.5 at 09:00:00, lines 4 and 9; $6 at 21:00:00, line 7, from CoinGecko, 12 times as much",
      ].join("\n"),
    );
  });

  it("gives no warning when no day's prices are far apart", () => {
    expect(
      farApartWarning([], { ratio: 10, name: "farApartPricesRatio" }),
    ).toBe(null);
  });
});
