/**
 * Tests of the columns a file needs, which the settings' `INPUT_COLUMNS`
 * name (`utils/columns.js`), and of the check both command lines make of
 * them before anything else.
 * @module tests/columns.test
 *
 * The functions run in the test's thread, on lists of column names, with
 * the committed settings' `INPUT_COLUMNS` or one of the test's own. The
 * command lines run in a child process on a CSV in a temp folder of the
 * test's own, with a settings file of the test's own through the repo's
 * shared preload of stand-in settings (`lib/stand-in-settings.js`):
 * crypto-price-filler's through
 * `runIndexIn` (`helpers/regression-runs.js`), with the stand-in fetch,
 * which writes down each request it is sent, so a test sees that none was;
 * and backfill's, `bin/end-user/backfill.js`.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../config.js";
import {
  ADDED_COLUMNS,
  backfillColumns,
  fillerColumns,
} from "../utils/columns.js";
import {
  BACKFILL_COMMAND_LINE,
  FILLER_CONFIG,
  runIndexIn,
} from "./helpers/regression-runs.js";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../../../lib/stand-in-settings.js";

/** Where the README lists the columns each tool's file needs, as a refusal's last line says it. */
const SEE_FILLER =
  'The columns a file needs are listed in the repo\'s README.md, under "Usage of crypto-price-filler.js".';
const SEE_BACKFILL =
  'The columns a file needs are listed in the repo\'s README.md, under "Usage of backfill.js".';

let folder;
let committed;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "filler-columns-"));
  committed = loadConfig({
    ownFile: path.join(folder, "config.json"),
  }).INPUT_COLUMNS;
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

describe("the columns crypto-price-filler adds", () => {
  it("are $usd price, $usd amount and grand total ($usd)", () => {
    expect(ADDED_COLUMNS).toEqual({
      price: "$usd price",
      usdAmount: "$usd amount",
      grandTotal: "grand total ($usd)",
    });
  });
});

describe("the columns the file given to crypto-price-filler needs", () => {
  it("are, as committed, a column whose name holds date and one whose name holds amount", () => {
    expect(committed).toEqual({
      DATES: { NAME_HOLDS: "date", PREFERRED_NAME_HOLDS: "UTC" },
      AMOUNTS: { NAME_HOLDS: "amount" },
    });
  });

  it("are found by the text each name holds, in any letter case", () => {
    expect(
      fillerColumns(
        "in.csv",
        ["Date", "Amount (tokens)", "description"],
        committed,
      ),
    ).toEqual({ date: "Date", amount: "Amount (tokens)" });
  });

  it("take, of two columns of dates, the one whose name also holds UTC, wherever it stands", () => {
    expect(
      fillerColumns(
        "in.csv",
        ["date (local)", "date (UTC)", "amount"],
        committed,
      ).date,
    ).toBe("date (UTC)");
    expect(
      fillerColumns(
        "in.csv",
        ["date (local)", "date sent", "amount"],
        committed,
      ).date,
    ).toBe("date (local)");
  });

  it("pass over the tool's own $usd amount, taking the file's column of amounts", () => {
    expect(
      fillerColumns(
        "in.csv",
        ["date (UTC)", "$usd price", "$usd amount", "amount"],
        committed,
      ).amount,
    ).toBe("amount");
  });

  it("are refused when the file lacks its column of amounts, with the columns it has and where the README lists those it needs", () => {
    expect(() =>
      fillerColumns("in.csv", ["date (UTC)", "qty", "description"], committed),
    ).toThrow(
      new Error(
        [
          "in.csv lacks a column it needs:",
          '  - a column of amounts, one whose name holds "amount"',
          "Its columns are: date (UTC), qty, description",
          SEE_FILLER,
        ].join("\n"),
      ),
    );
  });

  it("are refused with every column the file lacks, when it lacks both, even with the tool's own columns in it", () => {
    expect(() =>
      fillerColumns("in.csv", ["when", "qty", "$usd amount"], committed),
    ).toThrow(
      new Error(
        [
          "in.csv lacks columns it needs:",
          '  - a column of dates, one whose name holds "date"',
          '  - a column of amounts, one whose name holds "amount"',
          "Its columns are: when, qty, $usd amount",
          SEE_FILLER,
        ].join("\n"),
      ),
    );
  });

  it("are those the settings name, so other settings take other columns", () => {
    const own = {
      DATES: { NAME_HOLDS: "when" },
      AMOUNTS: { NAME_HOLDS: "qty" },
    };
    expect(fillerColumns("in.csv", ["When", "Qty"], own)).toEqual({
      date: "When",
      amount: "Qty",
    });
    expect(() => fillerColumns("in.csv", ["date", "amount"], own)).toThrow(
      'a column of amounts, one whose name holds "qty"',
    );
  });
});

describe("the columns the file given to backfill needs", () => {
  it("are the file's column of amounts and the three crypto-price-filler adds", () => {
    expect(
      backfillColumns(
        "out.csv",
        [
          "date (UTC)",
          "Amount",
          "$usd price",
          "$usd amount",
          "grand total ($usd)",
        ],
        committed,
      ),
    ).toEqual({
      priceColName: "$usd price",
      amountColName: "Amount",
      usdAmountColName: "$usd amount",
      grandTotalColName: "grand total ($usd)",
    });
  });

  it("are refused with every column the file lacks, never taking $usd amount for its column of amounts", () => {
    expect(() =>
      backfillColumns("out.csv", ["date", "qty", "$usd amount"], committed),
    ).toThrow(
      new Error(
        [
          "out.csv lacks columns it needs:",
          '  - the column "$usd price"',
          '  - a column of amounts, one whose name holds "amount"',
          '  - the column "grand total ($usd)"',
          "Its columns are: date, qty, $usd amount",
          SEE_BACKFILL,
        ].join("\n"),
      ),
    );
  });
});

describe("crypto-price-filler's command line, given a file that lacks a column", () => {
  it("stops before it asks any price, with exit code 1, saying what the file lacks and where the README lists its columns, and writes no file", () => {
    const output = path.join(folder, "out.csv");
    const asked = path.join(folder, "asked.json");
    fs.writeFileSync(
      path.join(folder, "in.csv"),
      "date (UTC),qty,description\n2025-06-15 12:30:00,10,one reward\n",
    );

    const run = runIndexIn(
      folder,
      ["--token=xtm", "--input=in.csv", `--output=${output}`],
      { [FILLER_CONFIG]: "{}" },
      { env: { STAND_IN_ASKED: asked } },
    );

    expect(run.stderr).toBe(
      [
        "in.csv lacks a column it needs:",
        '  - a column of amounts, one whose name holds "amount"',
        "Its columns are: date (UTC), qty, description",
        SEE_FILLER,
        "",
      ].join("\n"),
    );
    expect(run.status).toBe(1);
    expect(fs.existsSync(output)).toBe(false);
    expect(JSON.parse(fs.readFileSync(asked, "utf8"))).toEqual([]);
  });

  it("takes the columns its settings' INPUT_COLUMNS name, and fills the dollar amounts from them", () => {
    const output = path.join(folder, "out.csv");
    fs.writeFileSync(
      path.join(folder, "in.csv"),
      "when,qty\n2025-06-15 12:30:00,10\n",
    );

    const run = runIndexIn(
      folder,
      ["--token=xtm", "--input=in.csv", `--output=${output}`],
      {
        [FILLER_CONFIG]: JSON.stringify({
          INPUT_COLUMNS: {
            DATES: { NAME_HOLDS: "when" },
            AMOUNTS: { NAME_HOLDS: "qty" },
          },
        }),
      },
    );

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('Using amount column: "qty"');
    expect(fs.readFileSync(output, "utf8")).toBe(
      "when,qty,$usd price,$usd amount,grand total ($usd)\n" +
        "2025-06-15 12:30:00,10,1.1,11.00000000,11.000000\n",
    );
  });
});

describe("backfill's command line, given a file that lacks a column", () => {
  it("stops with exit code 1, saying what the file lacks and where the README lists its columns, and leaves the file as it was", () => {
    const input = path.join(folder, "prices.csv");
    const before =
      "date (UTC),qty,$usd price,$usd amount,grand total ($usd)\n" +
      "2024-01-01 12:00:00,10,100,1000.00000000,1000.000000\n" +
      "2024-01-02 12:00:00,20,Error,,1000.000000\n" +
      "2024-01-03 12:00:00,15,200,3000.00000000,4000.000000\n";
    fs.writeFileSync(input, before);

    const run = spawnSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        BACKFILL_COMMAND_LINE,
        `--input=${input}`,
        "--backfill-highest",
      ],
      {
        env: { ...process.env, ...standInSettings({ [FILLER_CONFIG]: "{}" }) },
        encoding: "utf8",
        timeout: 30000,
      },
    );

    expect(run.stderr).toBe(
      [
        `Error: ${input} lacks a column it needs:`,
        '  - a column of amounts, one whose name holds "amount"',
        "Its columns are: date (UTC), qty, $usd price, $usd amount, grand total ($usd)",
        SEE_BACKFILL,
        "",
      ].join("\n"),
    );
    expect(run.status).toBe(1);
    expect(fs.readFileSync(input, "utf8")).toBe(before);
  });
});
