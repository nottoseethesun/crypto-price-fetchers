/**
 * Tests that the fillers' warnings show at a terminal in LP Ranger's
 * colors of a warning, bold Black on Road Sign Yellow, a line at a time
 * (`printWarning`, `lib/terminal-colors.js`), by the owner's
 * rule of 2026-12-29: crypto-price-filler's warning of a file with no row
 * of a valid date, and each filler's warning of a token priced far apart
 * on one UTC day (`utils/far-apart-prices.js`); and, in crypto-price-
 * filler's run that warns of prices far apart, PLS priced from the pools
 * of WPLS, which its entry's `pools_from` names.
 * @module tests/warnings-at-a-terminal.test
 *
 * Each filler runs as its owner runs it, in a child process that asks the
 * stand-in web of `helpers/summ-stand-in-web-preload.js`, whose
 * GeckoTerminal prices a pool at two minutes of one day, with a stderr
 * that `helpers/stand-in-terminal-preload.js` makes a stand-in terminal,
 * and settings files and a token list of the test's own
 * (`lib/stand-in-settings.js`). A line is in the warning's colors when the
 * escapes `warningText` puts around a line of a warning are around it, so
 * the tests hold no code of a color. Every file a test writes is in a temp
 * folder of its own, removed after.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../../../lib/stand-in-settings.js";
import { warningText } from "../../../lib/terminal-colors.js";
import {
  EXCHANGE_CONFIG,
  FILLER_CONFIG,
  FILLER_TOKENS,
  KEY_RUN_TIMEOUT_MS,
  SUMM_TEMPLATE,
  runIndexIn,
} from "./helpers/regression-runs.js";

/** Wrapped PLS's contract on PulseChain, a public one. */
const WPLS = "0xA1077a294dDE1B09bB078844df40758a5D0f9a27";

/** The DAI bridged from Ethereum to PulseChain, a public contract. */
const BRIDGED_DAI = "0xefD766cCb38EaF1dfd701853BFCe31359239F305";

/** A made-up token on PulseChain whose pool closed far apart at two minutes of one day. */
const FAR = "0x8888888888888888888888888888888888888888";

/** The stand-in web, then the stand-in terminal. */
const PRELOADS = [
  fileURLToPath(
    new URL("./helpers/summ-stand-in-web-preload.js", import.meta.url),
  ),
  fileURLToPath(
    new URL("./helpers/stand-in-terminal-preload.js", import.meta.url),
  ),
];

/** The Summ price filler's command line, as its owner runs it. */
const SUMM_COMMAND_LINE = fileURLToPath(
  new URL("../../../bin/end-user/summ-price-filler.js", import.meta.url),
);

/** The Summ price filler's own settings file, under the tests' `XDG_CONFIG_HOME`. */
const SUMM_FILLER_CONFIG = path.join(
  path.dirname(FILLER_CONFIG),
  "summ-price-filler",
  "config.json",
);

/**
 * A token of the test's own list.
 *
 * @param {string} name - Its name
 * @param {Object} more - Its contract and networks, or its pools_from
 * @returns {Object} The token
 */
function token(name, more) {
  return {
    name,
    coingecko_id: null,
    coinpaprika_id: null,
    mexc_symbol: null,
    ...more,
  };
}

/**
 * The test's own token list: WPLS, PLS priced by WPLS's pools, FAR, and
 * the DAI that summ-csv's settings name for a reference price in DAI on
 * PulseChain, which the Summ price filler requires the list to hold.
 */
const TOKENS = JSON.stringify({
  tokens: {
    edai: token("Dai from Ethereum on PulseChain", {
      contract: BRIDGED_DAI,
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
    wpls: token("Wrapped PLS", {
      contract: WPLS,
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
    pls: token("PulseChain", { pools_from: "wpls" }),
    far: token("A made-up token priced far apart on one day", {
      contract: FAR,
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
  },
});

/**
 * The stand-in web's minute candles of a pool that traded at 03:00 and at
 * 12:00 UTC on a day, closing at the two prices given.
 *
 * @param {number} year - The day's year
 * @param {number} month - Its month, 0 for January
 * @param {number} day - Its day of the month
 * @param {number[]} closes - The closes at 03:00 and at 12:00
 * @returns {{minutes: Array<Array<number>>}} The pool's price, as the stand-in reads it
 */
function tradedAtThreeAndNoon(year, month, day, [early, late]) {
  const at = (hour) => Date.UTC(year, month, day, hour, 0, 0) / 1000;
  return {
    minutes: [
      [at(3), early],
      [at(12), late],
    ],
  };
}

/** Each pool's price, by its token's contract in lower case. */
const PRICES = JSON.stringify({
  [WPLS.toLowerCase()]: tradedAtThreeAndNoon(2025, 5, 15, [0.00003, 0.00045]),
  [FAR]: tradedAtThreeAndNoon(2026, 10, 20, [0.00056, 0.29366]),
});

/**
 * The lines of a warning as a terminal shows them.
 *
 * @param {string[]} lines - The warning's lines
 * @returns {string} The lines, each in the warning's colors, on a line of its own
 */
function atTerminal(lines) {
  return lines
    .map((line) => `${warningText(line, { isTTY: true })}\n`)
    .join("");
}

let folder;

beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "filler-warnings-"));
});

afterAll(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * Runs crypto-price-filler over a file of the text given, at the stand-in
 * terminal.
 *
 * @param {string} name - The input's file name, in the test's folder
 * @param {string} text - The input's text
 * @returns {{run: {status: number, stderr: string}, output: string}} How it ended, and the file it wrote
 */
function runFiller(name, text) {
  fs.writeFileSync(path.join(folder, name), text);
  const output = path.join(folder, `priced-${name}`);
  const run = runIndexIn(
    folder,
    ["--token=pls", `--input=${name}`, `--output=${output}`],
    { [FILLER_TOKENS]: TOKENS },
    { env: { STAND_IN_PRICES: PRICES }, preloads: PRELOADS },
  );
  return { run, output };
}

/**
 * The price column of each row of a file a filler wrote, the header left out.
 *
 * @param {string} output - The file
 * @param {number} column - The price's place in a row
 * @returns {string[]} Each row's price
 */
function pricesIn(output, column) {
  return fs
    .readFileSync(output, "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((row) => row.split(",")[column]);
}

describe("crypto-price-filler's warnings at a terminal", () => {
  it("prices PLS from the pools of WPLS, which its entry's pools_from names, and warns, in LP Ranger's colors of a warning, of its prices 10 or more times apart on one UTC day, naming the rows of the two", () => {
    const { run, output } = runFiller(
      "pls.csv",
      "date (UTC),amount,description\n2025-06-15 03:00:30,100,early\n2025-06-15 12:00:30,100,late\n",
    );

    expect(run.status).toBe(0);
    expect(pricesIn(output, 3)).toEqual(["0.00003", "0.00045"]);
    expect(run.stderr).toContain(
      atTerminal([
        "Warning: on 1 day, a token's highest price was 10 or more times its lowest of the same UTC day (FAR_APART_PRICES_RATIO in the settings). Prices that far apart on one day can come from sources or pools that disagree, so check them before you use the file:",
        "pls on 2025-06-15: $0.00003 at 03:00:30, row 1, from GeckoTerminal; $0.00045 at 12:00:30, row 2, from GeckoTerminal, 15 times as much",
      ]),
    );
  });

  it("warns, in LP Ranger's colors of a warning, of a file with no row of a valid date", () => {
    const { run } = runFiller("undated.csv", "date (UTC),amount\nsoon,1\n");

    expect(run.status).toBe(0);
    expect(run.stderr).toContain(atTerminal(["No valid date rows found"]));
  });
});

describe("the Summ price filler's warning at a terminal", () => {
  /**
   * A row of a file for Summ, as Summ's template orders its sixteen
   * columns: FAR received as income at the time given.
   *
   * @param {string} time - The row's time, in UTC
   * @param {string} digit - The digit its made-up transaction hash repeats
   * @returns {string} The csv line
   */
  function farIncome(time, digit) {
    const party = (one) => `0x${one.repeat(40)}`;
    return [
      time,
      "income",
      "FAR",
      "1",
      "",
      "",
      "",
      "",
      party("2"),
      party("1"),
      "pulsechain",
      `0x${digit.repeat(64)}`,
      "",
      "",
      "",
      FAR,
    ].join(",");
  }

  it("warns on stderr, in LP Ranger's colors of a warning, of a token priced 10 or more times apart on one UTC day, naming the lines of the two, and still writes the file", () => {
    const header = fs.readFileSync(SUMM_TEMPLATE, "utf8").split("\n")[0];
    const input = path.join(folder, "summ.csv");
    const output = path.join(folder, "summ-priced.csv");
    fs.writeFileSync(
      input,
      `${[header, farIncome("2026-11-20 03:00:30", "a"), farIncome("2026-11-20 12:00:30", "b")].join("\n")}\n`,
    );

    const run = spawnSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        ...PRELOADS.flatMap((preload) => ["--import", preload]),
        SUMM_COMMAND_LINE,
        "--input",
        input,
        "--output",
        output,
      ],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          STAND_IN_PRICES: PRICES,
          ...standInSettings({
            [SUMM_FILLER_CONFIG]: "{}",
            [FILLER_CONFIG]: "{}",
            [EXCHANGE_CONFIG]: "{}",
            [FILLER_TOKENS]: TOKENS,
          }),
        },
        encoding: "utf8",
        timeout: KEY_RUN_TIMEOUT_MS,
      },
    );

    expect(run.status).toBe(0);
    expect(pricesIn(output, 13)).toEqual(["0.00056", "0.29366"]);
    expect(run.stderr).toContain(
      atTerminal([
        "Warning: on 1 day, a token's highest price was 10 or more times its lowest of the same UTC day (farApartPricesRatio in the settings). Prices that far apart on one day can come from sources or pools that disagree, so check them before you use the file:",
        "far on 2026-11-20: $0.00056 at 03:00:30, line 2, from GeckoTerminal; $0.29366 at 12:00:30, line 3, from GeckoTerminal, 524 times as much",
      ]),
    );
  });
});
