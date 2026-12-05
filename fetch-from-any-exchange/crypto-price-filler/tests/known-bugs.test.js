/**
 * The known bugs of crypto-price-filler and the code it shares: each test
 * states the behavior the code is meant to have, and is declared with
 * `it.fails`, so it passes while its bug is present. Its fix makes it fail;
 * the change that fixes the bug declares it with `it` and moves it to the
 * regression tests of its area (the repo's `CLAUDE.md`, Known Bugs).
 * @module tests/known-bugs.test
 *
 * The Summ price filler's command line, `bin/end-user/summ-price-filler.js`,
 * runs in a child process, with settings files of the test's own
 * (`lib/stand-in-settings.js`), on a file of one row of a type its
 * settings do not price, so it asks no service and opens no key.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../../../lib/stand-in-settings.js";
import {
  EXCHANGE_CONFIG,
  FILLER_CONFIG,
  FILLER_DIR,
  KEY_RUN_TIMEOUT_MS,
  SUMM_TEMPLATE,
} from "./helpers/regression-runs.js";

/** The command line, as its owner runs it. */
const COMMAND_LINE = fileURLToPath(
  new URL("../../../bin/end-user/summ-price-filler.js", import.meta.url),
);

/** The Summ price filler's own settings file, the owner's, which git ignores. */
const SUMM_FILLER_CONFIG = path.join(
  FILLER_DIR,
  "summ-price-filler",
  "config.json",
);

/** HEX sent from a made-up pool to a made-up wallet: a type the settings do not price. */
const SEND_ROW = [
  "2026-11-20 12:00:30",
  "send",
  "HEX",
  "1",
  "",
  "",
  "",
  "",
  "0x2222222222222222222222222222222222222222",
  "0x1111111111111111111111111111111111111111",
  "pulsechain",
  `0x${"a".repeat(64)}`,
  "",
  "",
  "",
  "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
].join(",");

/** The temp folders the tests made. */
const folders = [];

afterEach(() => {
  for (const folder of folders.splice(0))
    fs.rmSync(folder, { recursive: true, force: true });
});

describe("the Summ price filler's command line", () => {
  it.fails("says it wrote 1 row, not 1 rows, for a file of one row", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "summ-one-row-"));
    folders.push(folder);
    const input = path.join(folder, "in.csv");
    const output = path.join(folder, "out.csv");
    const header = fs.readFileSync(SUMM_TEMPLATE, "utf8").split("\n")[0];
    fs.writeFileSync(input, `${header}\n${SEND_ROW}\n`);
    const ended = spawnSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        COMMAND_LINE,
        "--input",
        input,
        "--output",
        output,
      ],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          ...standInSettings({
            [SUMM_FILLER_CONFIG]: "{}",
            [FILLER_CONFIG]: "{}",
            [EXCHANGE_CONFIG]: "{}",
          }),
        },
        encoding: "utf8",
        timeout: KEY_RUN_TIMEOUT_MS,
      },
    );
    expect(ended.status).toBe(0);
    expect(ended.stdout).toContain(`Wrote 1 row to ${output}.`);
  });
});
