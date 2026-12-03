/**
 * Tests of the bugs known: each shows a bug still in the code, declared
 * with `it.fails`, so it passes while the bug is there and fails once the
 * bug is fixed. The fix declares its test with `it` and moves it to the
 * regression tests of its area, which the repo's `docs/engineering.md`
 * (Known Bugs) lists; the repo's `CLAUDE.md` (Known Bugs) lists the bugs
 * known.
 * @module tests/known-bugs.test
 *
 * The test of the runner starts a program in a child process, which asks
 * the runner to open two scripts it refuses, and gives the program a few
 * seconds to end once it has the two refusals.
 */

import { describe, it, expect } from "vitest";
import { spawnSync } from "child_process";
import path from "path";
import { pathToFileURL } from "url";
import { FILLER_DIR } from "./helpers/regression-runs.js";

/** How long the program may take to end, in milliseconds: far longer than it takes to start, ask and print. */
const END_TIMEOUT_MS = 5000;

describe("the runner, when it refuses to open a script", () => {
  it.fails(
    "lets the program that asked end, once the program's own work is done",
    () => {
      const runner = pathToFileURL(
        path.join(FILLER_DIR, "../../apps-script-runner/run-apps-script.js"),
      ).href;
      const script = path.join(
        FILLER_DIR,
        "../../test/fixtures/runner-check.gs",
      );
      const program = `
        const { openAppsScript } = await import(${JSON.stringify(runner)});
        const opens = [
          () => openAppsScript(new URL("https://example.invalid/script.gs")),
          () =>
            openAppsScript(${JSON.stringify(script)}, {
              config: { CONFIG: { KEY: () => "no setting" } },
            }),
        ];
        for (const open of opens) {
          await open().then(
            () => console.log("opened"),
            (error) => console.log(error.message),
          );
        }
      `;
      const run = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", program],
        { encoding: "utf8", timeout: END_TIMEOUT_MS },
      );
      expect(run.stdout).toMatch(
        /^The URL must be of scheme file\n.*could not be cloned\.\n$/,
      );
      expect(run.signal).toBe(null);
      expect(run.status).toBe(0);
    },
    END_TIMEOUT_MS * 3,
  );
});
