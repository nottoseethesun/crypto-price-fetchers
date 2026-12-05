/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * GeckoTerminal's source runs with the shared client for real against a
 * stand-in fetch (`helpers/stand-in-fetch.js`), with no waits and a record
 * of requests of its own, on the committed settings, as the regression
 * tests run it.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { getPriceFromGeckoTerminal } from "../sources/geckoterminal.js";
import { clearCache } from "../utils/cache.js";
import { answerWith } from "./helpers/stand-in-fetch.js";

// The shared GeckoTerminal client, asking the stand-in fetch and waiting for nothing
vi.mock("../../../dex-prices/geckoterminal.js", async (importOriginal) => {
  const real = await importOriginal();
  const { standInFetch } = await import("./helpers/stand-in-fetch.js");
  return {
    ...real,
    geckoTerminalSettings: (settings = {}) =>
      real.geckoTerminalSettings({
        ...settings,
        fetch: standInFetch,
        sleep: async () => {},
        requestLog: [],
      }),
  };
});

// The committed settings, read afresh for this file, whatever a config.json holds
vi.mock("../config.js", async () => {
  const { readFileSync } = await import("node:fs");
  const committed = JSON.parse(
    readFileSync(new URL("../config-example.json", import.meta.url), "utf8"),
  );
  return { loadConfig: () => committed };
});

/** A token that trades in pools on PulseChain: made up. */
const TOKEN = {
  contract: "0x8080808080808080808080808080808080808080",
  network: "pulsechain",
  moralisChain: null,
};

/** 12:00:30 UTC on 2026-10-01: in the minute that opens at 12:00:00. */
const TIME_MS = Date.UTC(2026, 9, 1, 12, 0, 30);

/** The open of that minute, in unix seconds. */
const MINUTE_OPEN = Math.floor(TIME_MS / 60000) * 60;

/**
 * A pool of the token as the stand-in GeckoTerminal lists it, with the
 * token on its base side.
 *
 * @param {string} address - The pool's address
 * @param {number} liquidity - The value it holds today, in USD
 * @param {number} volume - What traded in it over the last day, in USD
 * @returns {Object} The pool
 */
function pool(address, liquidity, volume) {
  return {
    attributes: {
      address,
      name: "TOKEN / OTHER",
      reserve_in_usd: String(liquidity),
      volume_usd: { h24: String(volume) },
    },
    relationships: {
      base_token: { data: { id: `pulsechain_${TOKEN.contract}` } },
      quote_token: { data: { id: "pulsechain_0xother" } },
    },
  };
}

/**
 * Answers as a stand-in GeckoTerminal: the pools given, and, for the pool
 * that has one, the minute's candle of the row's time, closing at 0.25;
 * any other pool has no candle then.
 *
 * @param {Array<Object>} pools - The token's pools, as `pool` makes them
 * @param {string} withCandle - The address of the pool that has a candle then
 * @returns {function(string): *} The answer function
 */
function geckoAnswering(pools, withCandle) {
  return (url) => {
    if (url.includes(`/tokens/${TOKEN.contract}/pools`)) return { data: pools };
    const candles = /\/pools\/(0x[0-9a-f]+)\/ohlcv\//.exec(url);
    if (candles === null) return null;
    const list =
      candles[1] === withCandle
        ? [[MINUTE_OPEN, 0.24, 0.26, 0.23, 0.25, 100]]
        : [];
    return {
      data: { attributes: { ohlcv_list: list } },
      meta: { base: { address: TOKEN.contract }, quote: { address: "0x0" } },
    };
  };
}

beforeEach(() => {
  clearCache();
  answerWith(() => null);
});

describe("GeckoTerminal's choice of pool, for a price at a past time", () => {
  it.fails(
    "reads it from a pool that has a candle then, though none of the token's pools traded in the last day",
    async () => {
      const deep = "0x1111111111111111111111111111111111111111";
      answerWith(
        geckoAnswering(
          [pool(deep, 35334, 0), pool(`0x${"2".repeat(40)}`, 8586, 0)],
          deep,
        ),
      );

      expect(await getPriceFromGeckoTerminal(TOKEN, TIME_MS, "close")).toBe(
        0.25,
      );
    },
  );

  it.fails(
    "reads it from a deeper pool that has a candle then, though a shallower pool traded in the last day and has none",
    async () => {
      const deep = "0x3333333333333333333333333333333333333333";
      answerWith(
        geckoAnswering(
          [pool(`0x${"4".repeat(40)}`, 518, 1.05), pool(deep, 4852, 0)],
          deep,
        ),
      );

      expect(await getPriceFromGeckoTerminal(TOKEN, TIME_MS, "close")).toBe(
        0.25,
      );
    },
  );
});
