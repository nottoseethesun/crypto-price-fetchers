/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * The current-price script's two files run unchanged in the test's thread
 * (`helpers/sheets-script.js`), with the address checks of
 * `lib/address-styles.js` as the runner hands them, against a stand-in
 * CoinGecko or DexTools.
 */

import { describe, it, expect } from "vitest";
import { loadSheetsScript } from "./helpers/sheets-script.js";
import { CURRENT_PRICE_SCRIPTS } from "./helpers/regression-runs.js";
import { isEvmAddress, isSvmAddress } from "../../../lib/address-styles.js";

/** The address checks the script reads, as the runner hands them. */
const ADDRESS_CHECKS = Object.freeze({ isEvmAddress, isSvmAddress });

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** HEX's contract, the same on Ethereum and on PulseChain, which began as a copy of Ethereum's state. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

describe("getTokenCurrentPrice and getTokenCurrentFDV", () => {
  it.fails(
    "take the ids of the token list's entry for the chain the cell names, when an address is on two chains",
    () => {
      const script = loadSheetsScript(
        CURRENT_PRICE_SCRIPTS,
        (url) => {
          const ids = new URL(url).searchParams.get("ids");
          return [{ current_price: ids === "hex" ? 0.002 : 0.0009 }];
        },
        {
          config: {
            CURRENT_CONFIG: {
              PRIORITY: ["coingecko"],
              SUPPORTED_TOKENS: {
                phex: {
                  name: "HEX on PulseChain",
                  coingecko_id: "hex-pulsechain",
                  coinpaprika_id: null,
                  contract: HEX,
                  geckoterminal_network: "pulsechain",
                },
                hex: {
                  name: "HEX on Ethereum",
                  coingecko_id: "hex",
                  coinpaprika_id: null,
                  contract: HEX,
                  geckoterminal_network: "eth",
                },
              },
            },
          },
          services: { ADDRESS_CHECKS },
        },
      );
      expect(script.getTokenCurrentPrice("pulse", HEX)).toBe(0.0009);
      expect(script.getTokenCurrentPrice("ether", HEX)).toBe(0.002);
    },
  );

  it.fails(
    "read DexTools' FDV from every field dexToolsGetTokenFDV reads, its metrics' among them",
    () => {
      const script = loadSheetsScript(
        CURRENT_PRICE_SCRIPTS,
        (url) =>
          url.endsWith("/info")
            ? { data: { metrics: { fdv: 5000000 } } }
            : null,
        {
          config: { CURRENT_CONFIG: { PRIORITY: ["dextools"] } },
          services: { ADDRESS_CHECKS },
        },
      );
      expect(script.dexToolsGetTokenFDV("ether", USDC)).toBe(5000000);
      expect(script.getTokenCurrentFDV("ether", USDC)).toBe(5000000);
    },
  );
});
