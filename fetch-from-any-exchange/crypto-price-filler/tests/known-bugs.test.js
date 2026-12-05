/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * The any-time script runs unchanged in the test's thread, with its
 * in-editor tests, as the build joins them (`helpers/sheets-script.js`),
 * against a stand-in UrlFetchApp that throws Apps Script's error for its
 * daily quota on every request, and a stand-in console that keeps each
 * line the tests print.
 */

import { describe, it, expect } from "vitest";
import { fileURLToPath } from "url";
import { loadSheetsScript } from "./helpers/sheets-script.js";
import { SHEETS_SCRIPT_PATH } from "./helpers/regression-runs.js";

/** The any-time script's files, with its in-editor tests, as the build joins them. */
const WITH_EDITOR_TESTS = [
  ...SHEETS_SCRIPT_PATH,
  fileURLToPath(
    new URL("../../src/getPriceOfAnyCryptoAtAnyTime-tests.gs", import.meta.url),
  ),
];

describe("the any-time script's in-editor tests", () => {
  it.fails(
    "count the invalid token as failed when getCryptoPrice gives no answer of no data, as when Apps Script refuses every request for its daily quota",
    () => {
      const lines = [];
      const script = loadSheetsScript(
        WITH_EDITOR_TESTS,
        () => {
          throw new Error(
            "Service invoked too many times for one day: urlfetch.",
          );
        },
        {
          services: {
            console: {
              log: (line) => lines.push(String(line)),
              warn: () => {},
              error: () => {},
            },
          },
        },
      );
      script.testGetCryptoPrice();
      expect(lines).toContain("│   - Invalid token");
    },
  );
});
