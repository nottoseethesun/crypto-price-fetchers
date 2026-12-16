/**
 * Tests of the Summ price filler's command line,
 * `bin/end-user/summ-price-filler.js`, run as the owner runs it, in a
 * child process: a file of many tokens priced row by row and written
 * through summ-csv, and each way a run stops before it asks a price.
 * @module tests/summ-price-filler-command-line.test
 *
 * The child asks a stand-in web (`helpers/summ-stand-in-web-preload.js`),
 * never a service, and reads settings files of the test's own in place of
 * the owner's (`lib/stand-in-settings.js`): no `config.json`, and a token
 * list of the test's own, whose contracts are public, save the made-up
 * ones of TINY, an NFT and a token no list holds. The run's key file is
 * one that does not exist, and its password empty (`vitest.config.js`).
 * Every file a test writes is in a temp folder of its own, removed after.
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
  FILLER_TOKENS,
  KEY_RUN_TIMEOUT_MS,
  SUMM_TEMPLATE,
} from "./helpers/regression-runs.js";

/** The command line, as its owner runs it. */
const COMMAND_LINE = fileURLToPath(
  new URL("../../../bin/end-user/summ-price-filler.js", import.meta.url),
);

/** The stand-in web the child asks. */
const WEB_PRELOAD = new URL(
  "./helpers/summ-stand-in-web-preload.js",
  import.meta.url,
).href;

/**
 * The Summ price filler's own settings file, the user's, in the folder of
 * the user's own files under the tests' `XDG_CONFIG_HOME`.
 */
const SUMM_FILLER_CONFIG = path.join(
  path.dirname(FILLER_CONFIG),
  "summ-price-filler",
  "config.json",
);

/** HEX's contract on PulseChain. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** The DAI bridged from Ethereum to PulseChain, which prices DAI there in summ-csv's settings. */
const BRIDGED_DAI = "0xefD766cCb38EaF1dfd701853BFCe31359239F305";

/** A made-up token whose price is below a millionth. */
const TINY = "0x3333333333333333333333333333333333333333";

/** A made-up NFT's contract, bought for DAI. */
const NFT = "0x4444444444444444444444444444444444444444";

/** A made-up contract no token of the list names. */
const UNLISTED = "0x5555555555555555555555555555555555555555";

/** A made-up token whose candles have a low of 0. */
const ZERO_LOW = "0x6666666666666666666666666666666666666666";

/** A made-up token whose pool traded neither in the rows' minute nor in their hour. */
const QUIET = "0x7777777777777777777777777777777777777777";

/** The wrapped-SOL mint, a token on Solana. */
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

/** The owner's wallet on PulseChain, in a row: made up. */
const WALLET = "0x1111111111111111111111111111111111111111";

/** A pool on PulseChain: made up. */
const POOL = "0x2222222222222222222222222222222222222222";

/** The owner's wallet on Solana: made up, 31 zero bytes then a 1, in base58. */
const SVM_WALLET = "11111111111111111111111111111112";

/** A pool on Solana: made up, 31 zero bytes then a 2, in base58. */
const SVM_POOL = "11111111111111111111111111111113";

/** A transaction's signature on Solana: made up, 63 zero bytes then a 1, in base58. */
const SVM_SIGNATURE =
  "1111111111111111111111111111111111111111111111111111111111111112";

/** A transaction's hash on PulseChain: made up, from a digit. */
const hash = (digit) => `0x${digit.repeat(64)}`;

/** The time of every row: a minute long over. */
const AT = "2026-11-20 12:00:30";

/** The opening of the minute of AT, in unix seconds. */
const AT_MINUTE = Date.UTC(2026, 10, 20, 12, 0, 0) / 1000;

/** The stand-in web's price of each token, by its contract in lower case. */
const PRICES = Object.freeze({
  [HEX.toLowerCase()]: 0.0042,
  [BRIDGED_DAI.toLowerCase()]: 0.9998,
  [TINY.toLowerCase()]: 1.03414661378681e-7,
  [WRAPPED_SOL.toLowerCase()]: 150.5,
  [ZERO_LOW]: { high: 2, low: 0, close: 1 },
  [QUIET]: {
    minutes: [
      [AT_MINUTE - 120 * 60, 0.25],
      [AT_MINUTE + 90 * 60, 0.75],
    ],
  },
});

/**
 * A token of the test's own list.
 *
 * @param {string} name - Its name
 * @param {Object} [more] - Its contract and networks, and ids
 * @returns {Object} The token
 */
function token(name, more = {}) {
  return {
    name,
    coingecko_id: null,
    coinpaprika_id: null,
    mexc_symbol: null,
    ...more,
  };
}

/** The test's own token list. */
const TOKENS = JSON.stringify({
  tokens: {
    phex: token("HEX on PulseChain", {
      contract: HEX,
      geckoterminal_network: "pulsechain",
      moralis_chain: "0x171",
    }),
    edai: token("Dai from Ethereum on PulseChain", {
      contract: BRIDGED_DAI,
      geckoterminal_network: "pulsechain",
      moralis_chain: "0x171",
    }),
    tiny: token("A made-up token", {
      contract: "0x3333333333333333333333333333333333333333",
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
    zero: token("A made-up token whose low is 0", {
      contract: ZERO_LOW,
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
    quiet: token("A made-up token whose pool trades seldom", {
      contract: QUIET,
      geckoterminal_network: "pulsechain",
      moralis_chain: null,
    }),
    wsol: token("Wrapped SOL", {
      contract: WRAPPED_SOL,
      geckoterminal_network: "solana",
      moralis_chain: null,
    }),
    pls: token("PulseChain", { coingecko_id: "pulsechain" }),
  },
});

/**
 * A row of the file, as Summ's template orders its sixteen columns.
 *
 * @param {Object} cells - The row's cells, by name
 * @returns {string} The csv line
 */
function line(cells) {
  return [
    cells.time ?? AT,
    cells.type,
    cells.currency,
    cells.amount ?? "1",
    "",
    "",
    cells.feeCurrency ?? "",
    cells.feeAmount ?? "",
    cells.from ?? POOL,
    cells.to ?? WALLET,
    cells.chain ?? "pulsechain",
    cells.id,
    cells.description ?? "",
    cells.price ?? "",
    cells.priceCurrency ?? "",
    cells.contract ?? "",
  ].join(",");
}

/** The rows of the file the runs price, each on the line its comment names. */
const ROWS = [
  // line 2: HEX received as income, priced by its pool
  line({ type: "income", currency: "HEX", id: hash("a"), contract: HEX }),
  // line 3: TINY bought, whose price is below a millionth
  line({ type: "buy", currency: "TINY", id: hash("b"), contract: TINY }),
  // line 4: an NFT bought for 25 DAI, turned into USD at DAI's price
  line({
    type: "buy",
    currency: "GOFURS",
    id: hash("c"),
    contract: NFT,
    price: "25",
    priceCurrency: "DAI",
  }),
  // line 5: HEX sent, a type the settings do not price
  line({ type: "send", currency: "HEX", id: hash("d"), contract: HEX }),
  // line 6: HEX with a reference price in USD already
  line({
    type: "income",
    currency: "HEX",
    id: hash("e"),
    contract: HEX,
    price: "0.005",
    priceCurrency: "USD",
  }),
  // line 7: a token no list holds
  line({ type: "income", currency: "NOPE", id: hash("f"), contract: UNLISTED }),
  // line 8: PLS, the chain's own coin, with no contract and no price to be had
  line({ type: "income", currency: "PLS", id: hash("1") }),
  // line 9: wrapped SOL received on Solana
  line({
    type: "airdrop",
    currency: "WSOL",
    chain: "solana",
    from: SVM_POOL,
    to: SVM_WALLET,
    id: SVM_SIGNATURE,
    contract: WRAPPED_SOL,
  }),
];

/** The temp folders the tests made. */
const folders = [];

afterEach(() => {
  for (const folder of folders.splice(0))
    fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * Writes a file of rows under Summ's template header, in a temp folder of
 * its own.
 *
 * @param {string[]} rows - The csv lines below the header
 * @returns {{folder: string, input: string, output: string, asked: string}} The folder, the input, where to write, and where the stand-in records what was asked
 */
function summFile(rows) {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "summ-price-filler-test-"),
  );
  folders.push(folder);
  const input = path.join(folder, "in.csv");
  const header = fs.readFileSync(SUMM_TEMPLATE, "utf8").split("\n")[0];
  fs.writeFileSync(input, `${[header, ...rows].join("\n")}\n`);
  return {
    folder,
    input,
    output: path.join(folder, "out.csv"),
    asked: path.join(folder, "asked.jsonl"),
  };
}

/**
 * Runs the command line in a child process, with the stand-in web and
 * settings of the test's own.
 *
 * @param {string[]} args - Its arguments
 * @param {{asked: string}} file - Where the stand-in records what was asked
 * @param {Object<string, string>} [settings] - Settings files' text, by path, over the test's own
 * @returns {{status: number, stdout: string, stderr: string, asked: string[]}} How it ended, and every url asked
 */
function run(args, file, settings = {}) {
  const ended = spawnSync(
    process.execPath,
    [
      "--import",
      STAND_IN_SETTINGS_PRELOAD,
      "--import",
      WEB_PRELOAD,
      COMMAND_LINE,
      ...args,
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "test",
        STAND_IN_ASKED: file.asked,
        STAND_IN_PRICES: JSON.stringify(PRICES),
        ...standInSettings({
          [SUMM_FILLER_CONFIG]: "{}",
          [FILLER_CONFIG]: "{}",
          [EXCHANGE_CONFIG]: "{}",
          [FILLER_TOKENS]: TOKENS,
          ...settings,
        }),
      },
      encoding: "utf8",
      timeout: KEY_RUN_TIMEOUT_MS,
    },
  );
  const asked = fs.existsSync(file.asked)
    ? fs
        .readFileSync(file.asked, "utf8")
        .trim()
        .split("\n")
        .flatMap((text) => JSON.parse(text))
    : [];
  return { ...ended, asked };
}

/**
 * The cells of each row the run wrote, the header left out.
 *
 * @param {string} output - The file written
 * @returns {string[][]} Each row's cells
 */
function writtenRows(output) {
  return fs
    .readFileSync(output, "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((text) => text.split(","));
}

/** The places of the reference price's two cells in a row. */
const PRICE = 13;
const CURRENCY = 14;

describe("the Summ price filler's command line", () => {
  it(
    "prices a row whose pool traded neither in its minute nor in its hour by the mean of the closes of the nearest candles before and after its time, and names its line in the report",
    () => {
      const file = summFile([
        line({
          type: "income",
          currency: "QUIET",
          id: hash("9"),
          contract: QUIET,
        }),
        line({
          type: "send",
          currency: "QUIET",
          id: hash("8"),
          contract: QUIET,
        }),
      ]);
      const ended = run(["--input", file.input, "--output", file.output], file);
      expect(ended.stderr).toBe("");
      expect(ended.status).toBe(0);
      const rows = writtenRows(file.output);
      expect([rows[0][PRICE], rows[0][CURRENCY]]).toEqual(["0.5", "USD"]);
      expect(ended.stdout).toBe(
        [
          "Read 2 rows, 1 row of them to price.",
          "Priced: 1 row, by source:",
          "  GeckoTerminal nearest candles: 1",
          "Priced by the mean of the nearest candles before and after their time, not by one at it: 1 row:",
          "  line 2",
          "Kept as they were: 1 row:",
          "  of a type the settings do not price: 1",
          `Wrote 2 rows to ${file.output}.`,
          "",
        ].join("\n"),
      );
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "prices each row by its own token at its time, turns a DAI price into USD, writes every row through summ-csv, and reports",
    () => {
      const file = summFile(ROWS);
      const ended = run(["--input", file.input, "--output", file.output], file);

      expect(ended.stderr).toBe("");
      expect(ended.status).toBe(0);
      const rows = writtenRows(file.output);
      expect(rows.map((cells) => [cells[PRICE], cells[CURRENCY]])).toEqual([
        ["0.0042", "USD"],
        ["0.000000103414661378681", "USD"],
        ["24.995", "USD"],
        ["", ""],
        ["0.005", "USD"],
        ["", ""],
        ["", ""],
        ["150.5", "USD"],
      ]);
      expect(rows[0][15]).toBe(HEX);
      expect(rows[7][15]).toBe(WRAPPED_SOL);
      expect(fs.readFileSync(file.output, "utf8").split("\n")[0]).toBe(
        fs.readFileSync(file.input, "utf8").split("\n")[0],
      );
      expect(ended.stdout).toBe(
        [
          "Read 8 rows, 6 rows of them to price.",
          "Priced: 3 rows, by source:",
          "  GeckoTerminal: 3",
          "Reference prices turned into USD: 1 row, by currency and source:",
          "  DAI, by GeckoTerminal: 1",
          "Given no price by this run: 2 rows:",
          `  line 7: no token in crypto-price-filler/supported-tokens.json has the contract ${UNLISTED} on pulsechain`,
          `  line 8: no source gave a price above zero for pls at ${AT} UTC`,
          "Kept as they were: 2 rows:",
          "  of a type the settings do not price: 1",
          "  with a reference price already: 1",
          `Wrote 8 rows to ${file.output}.`,
          "",
        ].join("\n"),
      );
      const candles = ended.asked.filter((url) =>
        url.includes(`/pools/${HEX.toLowerCase()}/ohlcv/`),
      );
      expect(candles).toHaveLength(1);
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "replaces a reference price given in USD with --overwrite, asking HEX's price at that time once for both its rows",
    () => {
      const file = summFile([ROWS[0], ROWS[4]]);
      const ended = run(
        ["--input", file.input, "--output", file.output, "--overwrite"],
        file,
      );

      expect(ended.status).toBe(0);
      expect(writtenRows(file.output).map((cells) => cells[PRICE])).toEqual([
        "0.0042",
        "0.0042",
      ]);
      expect(ended.asked.filter((url) => url.includes("/ohlcv/"))).toHaveLength(
        1,
      );
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "passes over a source's price of 0, which is no price, and writes the row without one",
    () => {
      const file = summFile([
        line({
          type: "income",
          currency: "ZERO",
          id: hash("a"),
          contract: ZERO_LOW,
        }),
      ]);
      const ended = run(
        ["--input", file.input, "--output", file.output, "--mode", "low"],
        file,
      );

      expect(ended.stderr).toBe("");
      expect(ended.status).toBe(0);
      expect(writtenRows(file.output)[0][PRICE]).toBe("");
      expect(ended.stdout).toContain(
        `  line 2: no source gave a price above zero for zero at ${AT} UTC`,
      );
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "keeps a USD reference price given when --overwrite finds no other, and says so",
    () => {
      const file = summFile([
        line({
          type: "income",
          currency: "PLS",
          id: hash("1"),
          price: "0.005",
          priceCurrency: "USD",
        }),
      ]);
      const ended = run(
        ["--input", file.input, "--output", file.output, "--overwrite"],
        file,
      );

      expect(ended.status).toBe(0);
      expect(writtenRows(file.output)[0].slice(PRICE, CURRENCY + 1)).toEqual([
        "0.005",
        "USD",
      ]);
      expect(ended.stdout).toContain(
        `  line 2: no source gave a price above zero for pls at ${AT} UTC; it keeps the reference price it had, 0.005 USD`,
      );
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "stops before it asks any price when summ-csv would refuse the file, naming each row by its line, and writes nothing",
    () => {
      const file = summFile([
        ROWS[0],
        line({
          type: "income",
          currency: "HEX",
          id: hash("a").slice(0, 40),
          contract: HEX,
        }),
      ]);
      const ended = run(["--input", file.input, "--output", file.output], file);

      expect(ended.status).toBe(1);
      expect(ended.stderr).toBe(
        [
          "Nothing was priced or written: summ-csv refuses the file as it would be written.",
          `line 3: ID "${hash("a").slice(0, 40)}" is not a pulsechain transaction hash (an EVM transaction hash: 0x and 64 hex digits)`,
          "",
        ].join("\n"),
      );
      expect(fs.existsSync(file.output)).toBe(false);
      expect(ended.asked).toEqual([]);
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "names by their lines both rows of a transaction whose gas is on two rows",
    () => {
      const gas = { feeCurrency: "PLS", feeAmount: "0.5", id: hash("a") };
      const file = summFile([
        line({ type: "income", currency: "HEX", contract: HEX, ...gas }),
        "",
        line({ type: "income", currency: "TINY", contract: TINY, ...gas }),
      ]);
      const ended = run(["--input", file.input, "--output", file.output], file);

      expect(ended.status).toBe(1);
      expect(ended.stderr).toContain(
        `line 4: transaction ${hash("a")} already carries its gas on line 2, and gas goes on one row of a transaction`,
      );
      expect(ended.asked).toEqual([]);
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "stops with every problem of the settings files it reads listed at once, before it reads its input",
    () => {
      const file = summFile(ROWS);
      const ended = run(
        ["--input", file.input, "--output", file.output],
        file,
        {
          [SUMM_FILLER_CONFIG]: JSON.stringify({
            pricedTypes: ["recieve"],
            colour: "blue",
          }),
          [FILLER_TOKENS]: JSON.stringify({
            tokens: { phex: { name: "HEX" } },
          }),
        },
      );

      expect(ended.status).toBe(1);
      expect(ended.stderr.split("\n")).toEqual(
        expect.arrayContaining([
          `${SUMM_FILLER_CONFIG} → colour is not a setting this tool reads`,
          `${SUMM_FILLER_CONFIG} → pricedTypes[0] must be a type Summ's csv import takes; it is "recieve"`,
          "crypto-price-filler/supported-tokens.json → tokens.phex.coingecko_id is missing",
        ]),
      );
      expect(fs.existsSync(file.output)).toBe(false);
      expect(ended.asked).toEqual([]);
    },
    KEY_RUN_TIMEOUT_MS,
  );

  it(
    "refuses to write over a file at --output without --replace, before it asks any price",
    () => {
      const file = summFile(ROWS);
      fs.writeFileSync(file.output, "the owner's file\n");
      const ended = run(["--input", file.input, "--output", file.output], file);

      expect(ended.status).toBe(1);
      expect(ended.stderr).toBe(
        `${file.output} exists already: type --replace to write over it\n`,
      );
      expect(fs.readFileSync(file.output, "utf8")).toBe("the owner's file\n");
      expect(ended.asked).toEqual([]);
    },
    KEY_RUN_TIMEOUT_MS,
  );
});
