/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * The current-price script's two files run unchanged in the test's thread
 * (`helpers/sheets-script.js`), without the menu, so a busy message is the
 * one a copy without it gives, with the address checks of
 * `lib/address-styles.js` as the runner hands them, against a stand-in web
 * that refuses every request as one too many (429).
 */

import { describe, it, expect } from "vitest";
import { loadSheetsScript, reply } from "./helpers/sheets-script.js";
import { CURRENT_PRICE_SCRIPTS } from "./helpers/regression-runs.js";
import { isEvmAddress, isSvmAddress } from "../../../lib/address-styles.js";

/** The address checks the script reads, as the runner hands them. */
const ADDRESS_CHECKS = Object.freeze({ isEvmAddress, isSvmAddress });

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** Wrapped XNT's mint on X1, the same as Wrapped SOL's on Solana. */
const WXNT = "So11111111111111111111111111111111111111112";

/** Wrapped XNT's pool with USDC.X on X1. */
const X1_POOL = "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR";

/** What a cell shows, in a copy without the menu, when the script was kept busy. */
const BUSY = "⌛ Busy: ask again later";

/**
 * Loads the script against a stand-in web that refuses every request as
 * one too many.
 *
 * @param {Object<string, *>} [current={}] - Fields of CURRENT_CONFIG
 * @returns {Object} The script
 */
function refusingScript(current = {}) {
  return loadSheetsScript(CURRENT_PRICE_SCRIPTS, () => reply(429, {}), {
    config: { CURRENT_CONFIG: current },
    services: { ADDRESS_CHECKS },
  });
}

describe("the current-price script, when DexTools or x1.ninja refuses a request as one too many (429)", () => {
  it.fails(
    "dexToolsGetTokenPrice and dexToolsGetTokenFDV give the busy message, on X1 too, so the menu's timer runs the cell again",
    () => {
      const script = refusingScript();
      expect(script.dexToolsGetTokenPrice("ether", USDC)).toBe(BUSY);
      expect(script.dexToolsGetTokenFDV("ether", USDC)).toBe(BUSY);
      expect(script.dexToolsGetTokenPrice("x1", WXNT, X1_POOL)).toBe(BUSY);
      expect(script.dexToolsGetTokenFDV("x1", WXNT, X1_POOL)).toBe(BUSY);
    },
  );

  it.fails(
    "getTokenCurrentPrice and getTokenCurrentFDV give the busy message when no other service gives a number",
    () => {
      const script = refusingScript({ PRIORITY: ["dextools"] });
      expect(script.getTokenCurrentPrice("ether", USDC)).toBe(BUSY);
      expect(script.getTokenCurrentFDV("ether", USDC)).toBe(BUSY);
      expect(script.getTokenCurrentPrice("x1", WXNT, X1_POOL)).toBe(BUSY);
    },
  );
});
