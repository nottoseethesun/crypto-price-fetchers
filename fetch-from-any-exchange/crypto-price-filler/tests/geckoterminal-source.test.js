/**
 * Tests of `sources/geckoterminal.js`: a token that trades in pools, priced
 * from the GeckoTerminal candle that holds a row's time.
 * @module tests/geckoterminal-source.test
 *
 * The shared GeckoTerminal client (`dex-prices/geckoterminal.js`) runs for
 * real against a stand-in fetch (`helpers/stand-in-fetch.js`), with no
 * waits and a budget of its own for each lookup; the settings are the
 * committed ones, whatever a `config.json` holds.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getPriceFromGeckoTerminal,
  getPriceFromNearestCandles,
} from "../sources/geckoterminal.js";
import { setApiKey } from "../../../api-key-store/index.js";
import {
  COINGECKO_ONCHAIN_API_URL,
  COINGECKO_PRO_KEY_HEADER,
  GECKO_TERMINAL_API_URL,
} from "../../../dex-prices/geckoterminal.js";
import { clearCache } from "../utils/cache.js";
import { answerWith, requests } from "./helpers/stand-in-fetch.js";
import { reply } from "./helpers/sheets-script.js";
import { logLines } from "./helpers/log-lines.js";

// The shared client, asking the stand-in fetch and waiting for nothing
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

// The committed settings, whatever a config.json holds
vi.mock("../config.js", async () => {
  const { readFileSync } = await import("node:fs");
  const committed = JSON.parse(
    readFileSync(new URL("../config-example.json", import.meta.url), "utf8"),
  );
  return { loadConfig: () => committed };
});

const CONTRACT = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";
const PHEX = {
  contract: CONTRACT,
  network: "pulsechain",
  moralisChain: "0x171",
};
const DEEP_IDLE_POOL = "0x1111111111111111111111111111111111111111";
const TRADING_POOL = "0x2222222222222222222222222222222222222222";

/** 12:00:30 UTC on 2026-10-01: in the minute that opens at 12:00:00. */
const TIME_MS = Date.UTC(2026, 9, 1, 12, 0, 30);
const MINUTE_OPEN = Math.floor(TIME_MS / 1000) - 30;
const HOUR_OPEN = MINUTE_OPEN;

/**
 * A pool as the stand-in GeckoTerminal lists it.
 *
 * @param {string} address - The pool's address
 * @param {number} liquidity - Its value, in USD
 * @param {number} volume - What traded in it over the last day, in USD
 * @param {string} side - The side pHEX is on: 'base' or 'quote'
 * @returns {Object} The pool
 */
function pool(address, liquidity, volume, side) {
  const phex = { data: { id: `pulsechain_${CONTRACT.toLowerCase()}` } };
  const other = {
    data: { id: "pulsechain_0xa1077a294dde1b09bb078844df40758a5d0f9a27" },
  };
  return {
    attributes: {
      address,
      name: "HEX / WPLS",
      reserve_in_usd: String(liquidity),
      volume_usd: { h24: String(volume) },
    },
    relationships: {
      base_token: side === "base" ? phex : other,
      quote_token: side === "base" ? other : phex,
    },
  };
}

/**
 * Answers as a stand-in GeckoTerminal: two pools for pHEX, the deeper one idle
 * for a day, and the candles of either from `candles`.
 *
 * @param {function(string): Array} candles - The ohlcv list for a candle url, which names its pool and its timeframe
 * @param {string} [side='base'] - The side pHEX is on in both pools
 * @returns {function(string): *} The answer function
 */
function geckoAnswering(candles, side = "base") {
  return (url) => {
    if (url.includes(`/tokens/${CONTRACT.toLowerCase()}/pools`)) {
      return {
        data: [
          pool(DEEP_IDLE_POOL, 9000000, 0, side),
          pool(TRADING_POOL, 3000000, 25000, side),
        ],
      };
    }
    if (url.includes("/ohlcv/")) {
      return {
        data: { attributes: { ohlcv_list: candles(url) } },
        meta: { base: { address: CONTRACT }, quote: { address: "0xa1" } },
      };
    }
    return null;
  };
}

/**
 * The candle requests made so far, each as its pool's address and its
 * timeframe, such as `0x11…11/ohlcv/minute`.
 *
 * @returns {string[]} The requests, in the order made
 */
function candleRequests() {
  return requests
    .filter((request) => request.url.includes("/ohlcv/"))
    .map((request) =>
      new URL(request.url).pathname.split("/").slice(6).join("/"),
    );
}

/** The minute's candle: open 0.0040, high 0.0045, low 0.0038, close 0.0042. */
const MINUTE_CANDLE = [MINUTE_OPEN, 0.004, 0.0045, 0.0038, 0.0042, 100];

beforeEach(() => {
  clearCache();
  answerWith(() => null);
});

describe("getPriceFromGeckoTerminal", () => {
  it("reads the minute's candle of the deepest pool, whatever it traded in the last day, from pHEX's side, asked as the newest that opened before the minute's last second", async () => {
    answerWith(geckoAnswering(() => [MINUTE_CANDLE]));
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0042,
    );
    const candleRequest = new URL(
      requests.find((request) => request.url.includes("/ohlcv/")).url,
    );
    expect(candleRequest.pathname).toBe(
      `/api/v2/networks/pulsechain/pools/${DEEP_IDLE_POOL}/ohlcv/minute`,
    );
    expect(candleRequest.searchParams.get("before_timestamp")).toBe(
      String(MINUTE_OPEN + 59),
    );
    expect(candleRequest.searchParams.get("currency")).toBe("usd");
    expect(candleRequest.searchParams.get("token")).toBe("base");
  });

  it("gives the candle's high or low for those targets, and asks for the pool once a run", async () => {
    answerWith(geckoAnswering(() => [MINUTE_CANDLE]));
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "high")).toBe(0.0045);
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "low")).toBe(0.0038);
    expect(
      requests.filter((request) => request.url.includes("/pools?")),
    ).toHaveLength(1);
  });

  it("reads the quote side when pHEX is the pool's quote token", async () => {
    answerWith(geckoAnswering(() => [MINUTE_CANDLE], "quote"));
    await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close");
    const candleRequest = new URL(
      requests.find((request) => request.url.includes("/ohlcv/")).url,
    );
    expect(candleRequest.searchParams.get("token")).toBe("quote");
  });

  it("reads the hour's candle when nothing traded in the minute", async () => {
    answerWith(
      geckoAnswering((url) =>
        url.includes("/ohlcv/minute")
          ? [[MINUTE_OPEN - 600, 1, 1, 1, 1, 1]]
          : [[HOUR_OPEN, 0.004, 0.0047, 0.0036, 0.0043, 900]],
      ),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "high")).toBe(0.0047);
  });

  it("gives null when neither the minute nor the hour has a candle", async () => {
    answerWith(geckoAnswering(() => []));
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBeNull();
  });

  it("passes over a pool that refuses the candle request with a 401, asking it for no hour, and reads the next pool's candle", async () => {
    answerWith((url) =>
      url.includes(`${DEEP_IDLE_POOL}/ohlcv/`)
        ? reply(401, { errors: [{ title: "only the past 180 days" }] })
        : geckoAnswering(() => [MINUTE_CANDLE])(url),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0042,
    );
    expect(candleRequests()).toEqual([
      `${DEEP_IDLE_POOL}/ohlcv/minute`,
      `${TRADING_POOL}/ohlcv/minute`,
    ]);
  });

  it("gives null only once the last pool fails too, when every pool refuses the candle request with a 401, asking each once and none for its hour", async () => {
    answerWith((url) =>
      url.includes("/ohlcv/")
        ? reply(401, { errors: [{ title: "only the past 180 days" }] })
        : geckoAnswering(() => [])(url),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBeNull();
    expect(candleRequests()).toEqual([
      `${DEEP_IDLE_POOL}/ohlcv/minute`,
      `${TRADING_POOL}/ohlcv/minute`,
    ]);
  });

  it("tries the next pool, deepest first, when the deepest has no candle for the time, neither the minute's nor the hour's", async () => {
    answerWith(
      geckoAnswering((url) =>
        url.includes(TRADING_POOL) ? [MINUTE_CANDLE] : [],
      ),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0042,
    );
    expect(candleRequests()).toEqual([
      `${DEEP_IDLE_POOL}/ohlcv/minute`,
      `${DEEP_IDLE_POOL}/ohlcv/hour`,
      `${TRADING_POOL}/ohlcv/minute`,
    ]);
  });

  it("reads the deepest pool's hour candle when nothing traded in it in the minute, before asking the next pool", async () => {
    answerWith(
      geckoAnswering((url) => {
        if (url.includes(TRADING_POOL))
          return url.includes("/ohlcv/minute") ? [MINUTE_CANDLE] : [];
        return url.includes("/ohlcv/hour")
          ? [[HOUR_OPEN, 0.004, 0.0047, 0.0036, 0.0043, 900]]
          : [];
      }),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0043,
    );
    expect(
      requests.some((request) => request.url.includes(`${TRADING_POOL}/ohlcv`)),
    ).toBe(false);
  });

  it("gives null, and keeps that answer for the run, when no pool holds pHEX on either side", async () => {
    const neither = pool(DEEP_IDLE_POOL, 9000000, 25000, "base");
    neither.relationships.base_token = { data: { id: "pulsechain_0xother" } };
    answerWith((url) => (url.includes("/pools?") ? { data: [neither] } : null));
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBeNull();
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBeNull();
    expect(requests).toHaveLength(1);
  });

  describe("with the run's CoinGecko key", () => {
    /** A made-up key, which no service takes. */
    const MADE_UP_KEY = "made-up-key-for-a-test";

    afterEach(() => {
      setApiKey("coingecko", null);
    });

    it("asks CoinGecko's Pro api, with the key in its header and never in a url, when the key is a paid plan's", async () => {
      setApiKey("coingecko", MADE_UP_KEY, "paid");
      answerWith(geckoAnswering(() => [MINUTE_CANDLE]));
      expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
        0.0042,
      );
      expect(requests).toHaveLength(2);
      for (const request of requests) {
        expect(request.url.startsWith(`${COINGECKO_ONCHAIN_API_URL}/`)).toBe(
          true,
        );
        expect(request.headers[COINGECKO_PRO_KEY_HEADER]).toBe(MADE_UP_KEY);
        expect(request.url.includes(MADE_UP_KEY)).toBe(false);
      }
    });

    it("asks GeckoTerminal's own api, without the key, when the key is a Demo key", async () => {
      setApiKey("coingecko", MADE_UP_KEY, "demo");
      answerWith(geckoAnswering(() => [MINUTE_CANDLE]));
      expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
        0.0042,
      );
      for (const request of requests) {
        expect(request.url.startsWith(`${GECKO_TERMINAL_API_URL}/`)).toBe(true);
        expect(request.headers[COINGECKO_PRO_KEY_HEADER]).toBeUndefined();
      }
    });

    it("names CoinGecko's Pro api when verbose, as the api that refused a candle out of reach", async () => {
      setApiKey("coingecko", MADE_UP_KEY, "paid");
      answerWith((url) =>
        url.includes("/ohlcv/")
          ? reply(401, {})
          : geckoAnswering(() => [])(url),
      );
      const printed = logLines();
      expect(
        await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close", true),
      ).toBeNull();
      expect(printed.mock.calls.map(([line]) => line)).toContain(
        `[VERBOSE:1] GeckoTerminal: pool ${TRADING_POOL}'s candle request failed: CoinGecko's Pro api refused it (401)`,
      );
    });

    it("asks, as committed, each of the first 20 pools GeckoTerminal lists, so the last of them prices the row when no deeper pool has its candle", async () => {
      setApiKey("coingecko", MADE_UP_KEY, "paid");
      const listed = Array.from(
        { length: 20 },
        (_, index) => `0x${String(index + 1).padStart(40, "0")}`,
      );
      const lastListed = listed[listed.length - 1];
      answerWith((url) =>
        url.includes(`/tokens/${CONTRACT.toLowerCase()}/pools`)
          ? {
              data: listed.map((address, index) =>
                pool(address, 9000000 - index * 1000, 0, "base"),
              ),
            }
          : geckoAnswering((candleUrl) =>
              candleUrl.includes(`${lastListed}/ohlcv/`) ? [MINUTE_CANDLE] : [],
            )(url),
      );
      expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
        0.0042,
      );
      expect(requests.at(-1).url).toContain(
        `/pools/${lastListed}/ohlcv/minute`,
      );
    });
  });

  it("passes over a pool whose candle request fails with another error, such as a 500, asking it for no hour, and reads the next pool's candle", async () => {
    answerWith((url) =>
      url.includes(`${DEEP_IDLE_POOL}/ohlcv/`)
        ? reply(500, { errors: [{ title: "Internal Server Error" }] })
        : geckoAnswering(() => [MINUTE_CANDLE])(url),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0042,
    );
    expect(candleRequests()).toEqual([
      `${DEEP_IDLE_POOL}/ohlcv/minute`,
      `${TRADING_POOL}/ohlcv/minute`,
    ]);
  });

  it("passes over a pool whose answer holds no candle list", async () => {
    answerWith((url) =>
      url.includes(`${DEEP_IDLE_POOL}/ohlcv/`)
        ? { data: {} }
        : geckoAnswering(() => [MINUTE_CANDLE])(url),
    );
    expect(await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close")).toBe(
      0.0042,
    );
  });

  it("gives null, and says when verbose that each pool's request failed, when every pool's candle request fails", async () => {
    answerWith((url) =>
      url.includes("/ohlcv/") ? reply(500, {}) : geckoAnswering(() => [])(url),
    );
    const printed = logLines();
    expect(
      await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close", true),
    ).toBeNull();
    const lines = printed.mock.calls.map(([line]) => line);
    const failedLine = (address) =>
      lines.find((line) =>
        line.startsWith(
          `[VERBOSE:1] GeckoTerminal: pool ${address}'s candle request failed: GeckoTerminal answered 500 for `,
        ),
      );
    expect(failedLine(DEEP_IDLE_POOL)).toMatch(/; asking the next pool$/);
    expect(failedLine(TRADING_POOL)).not.toMatch(/; asking the next pool$/);
    expect(lines).toContain(
      `[VERBOSE:1] GeckoTerminal has no candle for ${CONTRACT} then, in any of its 2 pools, 2 of whose candle requests failed`,
    );
    expect(candleRequests()).toHaveLength(2);
  });

  it("gives null, and says why when verbose, when the stand-in GeckoTerminal answers with an error", async () => {
    answerWith(() => reply(500, {}));
    const printed = logLines();
    expect(
      await getPriceFromGeckoTerminal(PHEX, TIME_MS, "close", true),
    ).toBeNull();
    expect(
      printed.mock.calls.some(([line]) =>
        line.startsWith("[VERBOSE:1] GeckoTerminal failed:"),
      ),
    ).toBe(true);
  });
});

describe("getPriceFromNearestCandles", () => {
  /**
   * A minute candle that opened some minutes from the time's minute.
   * @param {number} minutes - Minutes from MINUTE_OPEN, before it when below 0
   * @param {number} close - Its close
   * @returns {number[]} The candle
   */
  const candle = (minutes, close) => [
    MINUTE_OPEN + minutes * 60,
    close,
    close,
    close,
    close,
    1,
  ];

  /**
   * Answers each pool's candle requests from its own minute candles, as
   * GeckoTerminal pages them: the newest `limit` that opened before
   * `before_timestamp`, newest first.
   * @param {Object<string, Array<number[]>>} byPool - Each pool's candles, oldest first, by its address
   * @returns {function(string): Array} The ohlcv list for a candle url
   */
  const pagesOf = (byPool) => (url) => {
    const { pathname, searchParams } = new URL(url);
    const before = Number(searchParams.get("before_timestamp"));
    const limit = Number(searchParams.get("limit"));
    return (byPool[pathname.split("/")[6]] ?? [])
      .filter(([open]) => open < before)
      .slice(-limit)
      .reverse();
  };

  /** The deep pool's candles: one 120 minutes before the time, one 90 after. */
  const BOTH = [candle(-120, 0.25), candle(90, 0.75)];

  it("gives the mean of the closes of the nearest candles before and after the time, of the deepest pool that has both, and says so when verbose", async () => {
    answerWith(
      geckoAnswering(pagesOf({ [DEEP_IDLE_POOL]: BOTH, [TRADING_POOL]: [] })),
    );
    const printed = logLines();
    expect(await getPriceFromNearestCandles(PHEX, TIME_MS, true)).toBe(0.5);
    expect(printed.mock.calls.map(([line]) => line)).toContain(
      `[VERBOSE:1] GeckoTerminal nearest candles: pool ${DEEP_IDLE_POOL} gives 0.5, the mean of the close 0.25 of the candle that opened at 2026-10-01 10:00 UTC, 120 minutes before the time's minute, and the close 0.75 of the one that opened at 2026-10-01 13:30 UTC, 90 minutes after it`,
    );
    expect(
      candleRequests().every((one) => one.startsWith(DEEP_IDLE_POOL)),
    ).toBe(true);
  });

  it("passes over a deeper pool whose candle before opened more than the setting's 4320 minutes before, saying how far, for the next pool that has both", async () => {
    answerWith(
      geckoAnswering(
        pagesOf({
          [DEEP_IDLE_POOL]: [candle(-4321, 0.1), candle(90, 0.9)],
          [TRADING_POOL]: [candle(-4320, 0.25), candle(4320, 0.75)],
        }),
      ),
    );
    const printed = logLines();
    expect(await getPriceFromNearestCandles(PHEX, TIME_MS, true)).toBe(0.5);
    expect(printed.mock.calls.map(([line]) => line)).toContain(
      `[VERBOSE:1] GeckoTerminal nearest candles: pool ${DEEP_IDLE_POOL}'s nearest candle before the time opened 4321 minutes before its minute, more than the 4320 allowed`,
    );
  });

  it("passes over a deeper pool with no candle after the time within the setting, or whose request fails, for the next pool", async () => {
    answerWith(
      geckoAnswering(
        pagesOf({
          [DEEP_IDLE_POOL]: [candle(-120, 0.1)],
          [TRADING_POOL]: BOTH,
        }),
      ),
    );
    expect(await getPriceFromNearestCandles(PHEX, TIME_MS)).toBe(0.5);
    clearCache();
    answerWith((url) =>
      url.includes(`/pools/${DEEP_IDLE_POOL}/ohlcv/`)
        ? reply(500, {})
        : geckoAnswering(pagesOf({ [TRADING_POOL]: BOTH }))(url),
    );
    const printed = logLines();
    expect(await getPriceFromNearestCandles(PHEX, TIME_MS, true)).toBe(0.5);
    expect(
      printed.mock.calls.some(([line]) =>
        line.startsWith(
          `[VERBOSE:1] GeckoTerminal nearest candles: pool ${DEEP_IDLE_POOL}'s request failed: GeckoTerminal answered 500 for `,
        ),
      ),
    ).toBe(true);
  });

  it("gives null, saying so when verbose, when no pool has both candles", async () => {
    answerWith(
      geckoAnswering(
        pagesOf({
          [DEEP_IDLE_POOL]: [candle(-120, 0.1)],
          [TRADING_POOL]: [candle(90, 0.9)],
        }),
      ),
    );
    const printed = logLines();
    expect(await getPriceFromNearestCandles(PHEX, TIME_MS, true)).toBeNull();
    const lines = printed.mock.calls.map(([line]) => line);
    expect(lines).toContain(
      `[VERBOSE:1] GeckoTerminal nearest candles: pool ${DEEP_IDLE_POOL}'s nearest candle before the time opened 120 minutes before its minute, but none within 4320 minutes after it`,
    );
    expect(lines).toContain(
      `[VERBOSE:1] GeckoTerminal nearest candles: pool ${TRADING_POOL} has no candle before the time`,
    );
    expect(lines).toContain(
      `[VERBOSE:1] GeckoTerminal nearest candles: none of the 2 pools that hold ${CONTRACT} has a candle within 4320 minutes before the time and one after it`,
    );
  });
});
