/**
 * Tests of the bugs known in the repo's code, each declared with `it.fails`.
 * @module tests/known-bugs.test
 *
 * Each test checks the behavior the code should have, so it fails while
 * the bug is there, and `it.fails` turns that failure into a pass. A fix
 * makes the test pass, so `it.fails` fails it: the same change declares the
 * test with `it` and moves it to the regression file of its area, as the
 * repo's `docs/engineering.md` (Known Bugs) lists them, and removes the
 * bug's row from the table in the repo's CLAUDE.md, which lists each test
 * here.
 *
 * The key manager runs in the test's thread, with stand-in prompts and a
 * key file of the test's own in a temp folder. `fetchWithinTimeLimit` is
 * handed a fetch that never answers. The GeckoTerminal client asks the
 * stand-in of `test/helpers/gecko-terminal-stand-in.js`, and the Summ csv
 * utility is given the rows of `test/helpers/summ-csv-rows.js`, both at
 * the repo's top.
 */

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { saveEncryptedKey } from "../../../api-key-store/key-file.js";
import { runKeyManager } from "../../../api-key-store/key-manager.js";
import { tokenInfo, tokenPools } from "../../../dex-prices/geckoterminal.js";
import { fetchWithinTimeLimit } from "../../../lib/time-limited-fetch.js";
import { summCsvText } from "../../../summ-csv/index.js";
import { standIn } from "../../../test/helpers/gecko-terminal-stand-in.js";
import {
  HASH,
  OTHER_HASH,
  summHeader,
  testSettings,
  tokenRow,
} from "../../../test/helpers/summ-csv-rows.js";

/** A run of the key manager opens a key at 600,000 rounds of PBKDF2, so it gets more than vitest's 5 seconds. */
const KEY_RUN_TIMEOUT_MS = 30000;

describe("the key manager, once the password is refused", () => {
  it.fails(
    "asks for no order of priority once the password is refused",
    async () => {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), "key-manager-"));
      try {
        fs.writeFileSync(
          path.join(folder, "config.json"),
          JSON.stringify({ apiKeys: ["alpha", "beta"] }),
        );
        const keyFile = path.join(folder, "api-keys.json");
        await saveEncryptedKey(
          keyFile,
          "beta",
          "made-up-key-for-the-test",
          "test-password",
        );
        const check = async () => "valid";
        const ranked = [];
        const exitCode = await runKeyManager(
          ["node", "bin/end-user/manage-api-keys.js"],
          {
            projectTop: folder,
            known: {
              alpha: { service: "alpha", name: "Alpha", check },
              beta: { service: "beta", name: "Beta", check },
            },
          },
          {
            env: { API_KEYS_FILE_PATH: keyFile },
            ask: async (prompt) =>
              prompt.startsWith("Password")
                ? "another-password"
                : "made-up-key-for-the-test",
            askLine: async (prompt) => {
              ranked.push(prompt);
              return null;
            },
            stdout: { write: () => true },
            stderr: { write: () => true },
          },
        );
        expect(ranked).toEqual([]);
        expect(exitCode).toBe(1);
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    },
    KEY_RUN_TIMEOUT_MS,
  );
});

describe("a request with a time limit (lib/time-limited-fetch.js)", () => {
  it.fails(
    "fetchWithinTimeLimit passes on a caller's own time limit as the caller's error, not as its own limit",
    async () => {
      const neverAnswers = (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        });
      const failure = await fetchWithinTimeLimit(
        "http://localhost/",
        { signal: AbortSignal.timeout(20) },
        { timeoutMs: 60000, name: "The service", fetch: neverAnswers },
      ).then(
        () => null,
        (error) => error,
      );
      expect(failure.name).toBe("TimeoutError");
      expect(failure.message).not.toMatch(/gave no answer within/);
    },
  );
});

describe("the GeckoTerminal client's lookups (dex-prices/geckoterminal.js)", () => {
  it.fails(
    "tokenInfo and tokenPools throw on a 401, which only a request for candles takes as none",
    async () => {
      const query = { network: "pulsechain", token: "0xt" };
      const refused = () => standIn(() => ({ status: 401, text: "{}" }));
      await expect(tokenInfo(query, refused().settings)).rejects.toThrow(
        /GeckoTerminal answered 401/,
      );
      await expect(tokenPools(query, refused().settings)).rejects.toThrow(
        /GeckoTerminal answered 401/,
      );
    },
  );
});

describe("the Summ csv utility's problems", () => {
  it.fails(
    "summCsvText lists the gas of one transaction on a second row with the other rules' problems, in one run",
    () => {
      const gas = { feeCurrency: "PLS", feeAmount: "1.5" };
      let problems = [];
      try {
        summCsvText(
          [
            tokenRow({ id: OTHER_HASH, type: "recieve" }),
            tokenRow(gas),
            tokenRow(gas),
          ],
          summHeader(),
          testSettings(),
        );
      } catch (thrown) {
        problems = thrown.problems;
      }
      expect(problems).toHaveLength(2);
      expect(problems[0]).toMatch(/^row 1: type "recieve"/);
      expect(problems[1]).toBe(
        `row 3: transaction ${HASH} already carries its gas on row 2, and gas goes on one row of a transaction`,
      );
    },
  );
});
