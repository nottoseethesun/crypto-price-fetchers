/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * The tests drive the real code, with the price services standing in at
 * the http layer, as the regression tests do (`regressions.test.js`): the
 * Sheets script's sources run in a worker thread against a stand-in fetch
 * (`helpers/stand-in-fetch.js`), and GeckoTerminal's source runs with the
 * shared client for real against the same stand-in fetch, with no waits
 * and a record of requests of its own, on the committed settings.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getCryptoPrice } from "../sources/price.js";
import { closeExchangeSources } from "../sources/exchange.js";
import { clearCache } from "../utils/cache.js";
import { answerWith } from "./helpers/stand-in-fetch.js";
import { ROW_UTC_MS } from "./helpers/regression-runs.js";

// The Sheets script, opened by its Node version with the stand-in fetch
vi.mock(
  "../../../bin/end-user/getPriceOfAnyCryptoAtAnyTime.js",
  async (importOriginal) => {
    const { withStandInFetch } = await import("./helpers/stand-in-fetch.js");
    return withStandInFetch(await importOriginal());
  },
);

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

/** HEX's contract on PulseChain, the `phex` entry of the token list. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** A pool of HEX: made up. */
const POOL = "0x2222222222222222222222222222222222222222";

/** The open of the minute that holds the row's time, in unix seconds. */
const MINUTE_OPEN = Math.floor(ROW_UTC_MS / 60000) * 60;

/**
 * Answers as a stand-in web for HEX on PulseChain: GeckoTerminal lists one
 * pool, whose minute candle has a low of 0 and a close of 0.004, and
 * CoinGecko's hourly prices of the 24 hours around the time are 0.0035 and
 * 0.0036; anything else reads as a 404.
 *
 * @param {string} url - The requested url
 * @returns {*} The json body, or null for a 404
 */
function hexWithALowOfZero(url) {
  if (url.includes(`/tokens/${HEX}/pools`)) {
    const hex = { data: { id: `pulsechain_${HEX.toLowerCase()}` } };
    const other = { data: { id: "pulsechain_0xother" } };
    return {
      data: [
        {
          attributes: {
            address: POOL,
            name: "HEX / WPLS",
            reserve_in_usd: "1000000",
            volume_usd: { h24: "5000" },
          },
          relationships: { base_token: hex, quote_token: other },
        },
      ],
    };
  }
  if (url.includes("/ohlcv/minute"))
    return {
      data: {
        attributes: {
          ohlcv_list: [[MINUTE_OPEN, 0.004, 0.0045, 0, 0.004, 100]],
        },
      },
      meta: { base: { address: HEX }, quote: { address: "0xother" } },
    };
  if (url.includes("/market_chart/range"))
    return {
      prices: [
        [ROW_UTC_MS - 3600000, 0.0035],
        [ROW_UTC_MS, 0.0036],
      ],
    };
  return null;
}

beforeEach(() => {
  clearCache();
  answerWith(() => null);
});

afterEach(async () => {
  await closeExchangeSources();
});

describe("getCryptoPrice", () => {
  it.fails(
    "passes over a source's answer of 0, which is no price, and takes the next source's",
    async () => {
      answerWith(hexWithALowOfZero);
      const at = new Date(ROW_UTC_MS)
        .toISOString()
        .slice(0, 19)
        .replace("T", " ");

      expect(await getCryptoPrice("phex", at, "UTC", "low")).toBe(0.0035);
    },
  );
});
