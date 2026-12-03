/**
 * Tests of the file backfill writes, `backfill.js`: whole or not at all,
 * and otherwise what the file was.
 * @module tests/backfill-file.test
 *
 * Each test backfills a CSV in a temp folder of its own. Backfill's
 * command line, `bin/end-user/backfill.js`, runs in a child process with a
 * settings file of the test's own, through the repo's shared preload of
 * stand-in settings (`lib/stand-in-settings.js`): with its standard output a pipe
 * closed before it prints, as a program that stops reading its lines
 * leaves it, and with a full disk, through `helpers/full-disk-preload.js`.
 * `runBackfill` runs in the test's thread for a file it cannot write, a
 * new file, and the permissions, the cells and the link of a file written
 * over.
 */

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as csvParse } from "csv-parse/sync";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runBackfill } from "../backfill.js";
import { logLines } from "./helpers/log-lines.js";
import {
  BACKFILL_COMMAND_LINE,
  backfillIn,
  CSV_WITH_A_GAP,
  FILLER_CONFIG,
} from "./helpers/regression-runs.js";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../../../lib/stand-in-settings.js";

/** The settings backfill reads in place of the tool's `config.json`: none, so it runs on the committed settings. */
const NO_OWN_SETTINGS = standInSettings({ [FILLER_CONFIG]: "{}" });

/** The preload that makes each write fail as on a full disk. */
const FULL_DISK_PRELOAD = new URL(
  "./helpers/full-disk-preload.js",
  import.meta.url,
).href;

/** Settings that choose no backfill, so the option given decides, with the columns a file needs as committed. */
const NO_BACKFILL_SET = {
  BACKFILL_HIGHEST: false,
  BACKFILL_LOWEST: false,
  INPUT_COLUMNS: {
    DATES: { NAME_HOLDS: "date", PREFERRED_NAME_HOLDS: "UTC" },
    AMOUNTS: { NAME_HOLDS: "amount" },
  },
};

/** The row of `CSV_WITH_A_GAP` marked `Error`, filled with the higher price. */
const FILLED_ROW = "2024-01-02 12:00:00,20,200,";

/** Permissions no new file gets, whatever the computer's umask: its owner may run it. */
const OWNER_ALONE = 0o700;

let folder;
let input;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "backfill-file-"));
  input = path.join(folder, "prices.csv");
  fs.writeFileSync(input, CSV_WITH_A_GAP);
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * Runs backfill's command line on the test's CSV, its standard output a
 * pipe closed before it prints.
 *
 * @param {string[]} args - The arguments after `--input`
 * @returns {Promise<{status: number, stderr: string}>} How it ended, and what it wrote to stderr
 */
function backfillIntoClosedPipe(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        BACKFILL_COMMAND_LINE,
        `--input=${input}`,
        ...args,
      ],
      {
        env: { ...process.env, ...NO_OWN_SETTINGS },
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 30000,
      },
    );
    child.stdout.destroy();
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

describe("backfill's file, when the program reading its lines has stopped reading", () => {
  it.each([[["--backfill-highest"]], [["--backfill-highest", "--verbose"]]])(
    "is written whole, with exit code 0 and nothing on stderr, run with %j",
    async (args) => {
      const whole = backfillIn(folder, args, "{}").left;
      expect(whole).toContain(FILLED_ROW);
      fs.writeFileSync(input, CSV_WITH_A_GAP);

      const run = await backfillIntoClosedPipe(args);

      expect(fs.readFileSync(input, "utf8")).toBe(whole);
      expect(run).toEqual({ status: 0, stderr: "" });
      expect(fs.readdirSync(folder)).toEqual(["prices.csv"]);
    },
  );
});

describe("backfill's file, when it cannot be written", () => {
  it("is left as it was on a full disk, the error naming it, with exit code 1 and no stack trace", () => {
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        "--import",
        FULL_DISK_PRELOAD,
        BACKFILL_COMMAND_LINE,
        `--input=${input}`,
        "--backfill-highest",
      ],
      {
        env: { ...process.env, ...NO_OWN_SETTINGS },
        encoding: "utf8",
        timeout: 30000,
      },
    );

    expect(run.stderr).toContain(
      `Error: ${input} could not be written: ENOSPC: no space left on device, write '`,
    );
    expect(run.stderr).not.toMatch(/\n\s+at /);
    expect(run.status).toBe(1);
    expect(fs.readFileSync(input, "utf8")).toBe(CSV_WITH_A_GAP);
    expect(fs.readdirSync(folder)).toEqual(["prices.csv"]);
  });

  it("names the file and the error, and leaves no file of its own behind, when its folder does not exist", async () => {
    const output = path.join(folder, "no-such-folder", "filled.csv");
    logLines();

    await expect(
      runBackfill({ input, output, backfillHighest: true }, NO_BACKFILL_SET),
    ).rejects.toThrow(`${output} could not be written: ENOENT`);

    expect(fs.readFileSync(input, "utf8")).toBe(CSV_WITH_A_GAP);
    expect(fs.readdirSync(folder)).toEqual(["prices.csv"]);
  });
});

describe("backfill's file, once written", () => {
  it("is a new file for --output, with the input left as it was", async () => {
    const output = path.join(folder, "filled.csv");
    logLines();

    await runBackfill(
      { input, output, backfillHighest: true },
      NO_BACKFILL_SET,
    );

    expect(fs.readFileSync(output, "utf8")).toContain(FILLED_ROW);
    expect(fs.readFileSync(input, "utf8")).toBe(CSV_WITH_A_GAP);
    expect(fs.readdirSync(folder).sort()).toEqual(["filled.csv", "prices.csv"]);
  });

  it("keeps the permissions the file had", async () => {
    fs.chmodSync(input, OWNER_ALONE);
    logLines();

    await runBackfill({ input, backfillHighest: true }, NO_BACKFILL_SET);

    expect(fs.readFileSync(input, "utf8")).toContain(FILLED_ROW);
    // Windows keeps no such permissions for a file
    if (process.platform !== "win32")
      expect(fs.statSync(input).mode & 0o777).toBe(OWNER_ALONE);
  });

  it("keeps a cell that holds a comma, a quote and a line break as it was", async () => {
    const note = 'a, "quoted" note\nover two lines';
    fs.writeFileSync(
      input,
      [
        '"date (UTC)","amount","note","$usd price","$usd amount","grand total ($usd)"',
        '"2024-01-01 12:00:00","10","plain","100","1000","1000"',
        `"2024-01-02 12:00:00","20","${note.replaceAll('"', '""')}","Error","","1000"`,
        '"2024-01-03 12:00:00","15","plain","200","3000","4000"',
        "",
      ].join("\n"),
    );
    logLines();

    await runBackfill({ input, backfillHighest: true }, NO_BACKFILL_SET);

    const rows = csvParse(fs.readFileSync(input, "utf8"), { columns: true });
    expect(rows.map((row) => row.note)).toEqual(["plain", note, "plain"]);
    expect(rows[1]["$usd price"]).toBe("200");
  });

  it.skipIf(process.platform === "win32")(
    "is written where a link leads, and the link is left a link",
    async () => {
      const link = path.join(folder, "link.csv");
      fs.symlinkSync(input, link);
      logLines();

      await runBackfill(
        { input: link, backfillHighest: true },
        NO_BACKFILL_SET,
      );

      expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
      expect(fs.readFileSync(input, "utf8")).toContain(FILLED_ROW);
      expect(fs.readdirSync(folder).sort()).toEqual(["link.csv", "prices.csv"]);
    },
  );
});
