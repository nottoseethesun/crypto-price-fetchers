/**
 * Tests that guard fixed bugs in crypto-price-filler's GeckoTerminal
 * source (`sources/geckoterminal.js`): the period whose candle prices a
 * time, which must be over, and the pools a past price is read from,
 * chosen by what they hold, not by what they traded in the last day.
 * @module tests/regressions-geckoterminal.test
 *
 * The source runs with the shared client for real against a stand-in
 * fetch (`helpers/stand-in-fetch.js`), with no waits, a record of requests
 * of its own, and the test's present as the client's clock when a test
 * sets one, on the committed settings. A bug found later gets its test in
 * `known-bugs.test.js`, declared with `it.fails` while the bug is there;
 * its fix declares the test with `it` and moves it to the regression file
 * of its area (the repo's `docs/engineering.md`, Known Bugs).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { getPriceFromGeckoTerminal } from "../sources/geckoterminal.js";
import { clearCache } from "../utils/cache.js";
import { answerWith, requests } from "./helpers/stand-in-fetch.js";

// The present of the GeckoTerminal client's clock, when a test sets one
const geckoTerminalClock = vi.hoisted(() => ({ nowMs: null }));

/*-
 *  The shared GeckoTerminal client, asking the stand-in fetch, waiting for
 *  nothing, and reading the test's present when it sets one
 */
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
        now: () => geckoTerminalClock.nowMs ?? Date.now(),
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

beforeEach(() => {
  clearCache();
  answerWith(() => null);
});

describe("crypto-price-filler's GeckoTerminal source", () => {
  const contract = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";
  const nowMs = Date.UTC(2026, 10, 24, 13, 30, 20);

  /**
   * The source's price at a time, at the test's present, from the one
   * trading pool the stand-in GeckoTerminal lists for the token, whose candles of each
   * timeframe `candles` gives.
   *
   * @param {number} utcMs - The time, in UTC milliseconds
   * @param {{minute: Array, hour: Array}} candles - The ohlcv list of each timeframe; none where it gives none
   * @returns {Promise<number|null>} The price, or null when the source gives none
   */
  async function priceAt(utcMs, candles) {
    clearCache();
    answerWith((url) => {
      if (url.includes(`/tokens/${contract}/pools`)) {
        const side = (id) => ({ data: { id: `pulsechain_${id}` } });
        return {
          data: [
            {
              attributes: {
                address: "0x2222222222222222222222222222222222222222",
                name: "HEX / WPLS",
                reserve_in_usd: "3000000",
                volume_usd: { h24: "25000" },
              },
              relationships: {
                base_token: side(contract.toLowerCase()),
                quote_token: side(`0x${"a1".repeat(20)}`),
              },
            },
          ],
        };
      }
      const timeframe = /\/ohlcv\/(minute|hour)/.exec(url)?.[1];
      if (timeframe === undefined) return null;
      return {
        data: { attributes: { ohlcv_list: candles[timeframe] ?? [] } },
        meta: { base: { address: contract }, quote: { address: "0xa1" } },
      };
    });
    geckoTerminalClock.nowMs = nowMs;
    try {
      return await getPriceFromGeckoTerminal(
        { contract, network: "pulsechain", moralisChain: "0x171" },
        utcMs,
        "close",
      );
    } finally {
      geckoTerminalClock.nowMs = null;
      answerWith(() => null);
    }
  }

  it("gives no price from the minute not yet over", async () => {
    const minuteOpen = Math.floor(nowMs / 60000) * 60;
    expect(
      await priceAt(nowMs - 10000, {
        minute: [[minuteOpen, 0.004, 0.0045, 0.0038, 0.0042, 100]],
      }),
    ).toBeNull();
  });

  it("gives no price from the hour not yet over, for a minute in which nothing traded", async () => {
    const hourOpen = Math.floor(nowMs / 3600000) * 3600;
    expect(
      await priceAt(nowMs - 120000, {
        minute: [],
        hour: [[hourOpen, 0.005, 0.0055, 0.0048, 0.0051, 100]],
      }),
    ).toBeNull();
  });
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

describe("GeckoTerminal's choice of pool, for a price at a past time", () => {
  it("reads it from a pool that has a candle then, though none of the token's pools traded in the last day", async () => {
    const deep = "0x1111111111111111111111111111111111111111";
    answerWith(
      geckoAnswering(
        [pool(deep, 35334, 0), pool(`0x${"2".repeat(40)}`, 8586, 0)],
        deep,
      ),
    );

    expect(await getPriceFromGeckoTerminal(TOKEN, TIME_MS, "close")).toBe(0.25);
  });

  it("reads it from a deeper pool that has a candle then, though a shallower pool traded in the last day and has none", async () => {
    const deep = "0x3333333333333333333333333333333333333333";
    answerWith(
      geckoAnswering(
        [pool(`0x${"4".repeat(40)}`, 518, 1.05), pool(deep, 4852, 0)],
        deep,
      ),
    );

    expect(await getPriceFromGeckoTerminal(TOKEN, TIME_MS, "close")).toBe(0.25);
  });

  it("asks each pool only for its minute while the hour is not over, and reads the next pool's minute candle", async () => {
    const shallow = "0x5555555555555555555555555555555555555555";
    answerWith(
      geckoAnswering(
        [pool(`0x${"6".repeat(40)}`, 9000, 0), pool(shallow, 800, 0)],
        shallow,
      ),
    );
    geckoTerminalClock.nowMs = TIME_MS + 60000;
    try {
      expect(await getPriceFromGeckoTerminal(TOKEN, TIME_MS, "close")).toBe(
        0.25,
      );
    } finally {
      geckoTerminalClock.nowMs = null;
    }
    expect(
      requests.some((request) => request.url.includes("/ohlcv/hour")),
    ).toBe(false);
  });
});
