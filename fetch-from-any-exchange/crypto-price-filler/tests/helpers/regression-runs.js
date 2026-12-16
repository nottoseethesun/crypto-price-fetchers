/**
 * The settings, stand-in answers and runs the regression tests share, as
 * do the tests of what the tools do without a CoinPaprika key
 * (`tests/coinpaprika-key.test.js`), and the time a run that opens a key
 * may take, which the tests of a saved CoinGecko key
 * (`tests/coingecko-api-key.test.js`) share too, as the tests of the file
 * backfill writes (`tests/backfill-file.test.js`) share backfill's run.
 * @module tests/helpers/regression-runs
 *
 * The answers stand in for the price services at the http layer: MEXC for
 * a pair it lists, CoinGecko for a coin MEXC does not list, and
 * CoinPaprika for a day its plan's candles do not reach, or with the
 * candle of the day asked (`answerPaprikaCandleOfTheDay`), and, for HEX on
 * PulseChain, a GeckoTerminal candle with a low of 0 and CoinGecko's hours
 * of the day (`answerHexWithALowOfZero`); `dateAt` is a
 * stand-in for the script's clock, for a time in a day not yet over. The
 * runs start
 * the command line, `bin/end-user/crypto-price-filler.js`, in a child process with
 * the stand-in MEXC of `stand-in-fetch-preload.js`, from a folder of the
 * test's own or one deeper than the tool's own, start backfill's
 * command line in one with a settings file of the test's own, start a
 * program in one that asks the runner to open scripts it refuses, or
 * change the computer's time zone for one call. A run of the command line
 * takes the committed token list with the tests' own entry for XTM, which
 * names MEXC's symbol XTM (`tokensWithMexcXtm`), unless a test gives a list
 * of its own. A run's settings files of
 * the test's own, the tool's `config.json` (`FILLER_CONFIG`), its token
 * list (`FILLER_TOKENS`) or the any-time script's settings
 * (`EXCHANGE_CONFIG`), reach it through the repo's shared preload of
 * stand-in settings (`lib/stand-in-settings.js`).
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reply } from "./sheets-script.js";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../../../../lib/stand-in-settings.js";
import { mexcKlines } from "../../../../test/helpers/stand-in-mexc.js";

export const FILLER_DIR = fileURLToPath(new URL("../..", import.meta.url));

/** A child run opens a key at 600,000 rounds of PBKDF2, so it gets more than vitest's 5 seconds. */
export const KEY_RUN_TIMEOUT_MS = 30000;

/** The command line, as its owner runs it: the start file in the repo's bin/end-user/. */
export const COMMAND_LINE = fileURLToPath(
  new URL("../../../../bin/end-user/crypto-price-filler.js", import.meta.url),
);
/** The Sheets script's files its function needs. */
export const SHEETS_SCRIPT_PATH = [
  "../../../src/getPriceOfAnyCryptoAtAnyTime.gs",
  "../../../src/getPriceOfAnyCryptoAtAnyTime-requests.gs",
  "../../../src/getPriceOfAnyCryptoAtAnyTime-sources.gs",
].map((file) => fileURLToPath(new URL(file, import.meta.url)));
/** The current-price script's two files, without the menu, as its Node version runs them, from the repo's top. */
export const CURRENT_PRICE_SCRIPTS = [
  "../../../../crypto-price-fetchers/src/crypto-price-fetchers.gs",
  "../../../../crypto-price-fetchers/src/crypto-price-fetchers-current.gs",
].map((file) => fileURLToPath(new URL(file, import.meta.url)));

/** The menu's three files, the menu, its Settings dialog and the dialog's page, and the current-price script's two, as the build joins them, from the repo's top. */
export const MENU_AND_DEXTOOLS_SCRIPTS = [
  ...[
    "../../../../src/crypto-price-fetchers-menu.gs",
    "../../../../src/crypto-price-fetchers-settings.gs",
    "../../../../src/crypto-price-fetchers-settings-page.gs",
  ].map((file) => fileURLToPath(new URL(file, import.meta.url))),
  ...CURRENT_PRICE_SCRIPTS,
];

/** The path of Summ's template, the repo's copy. */
export const SUMM_TEMPLATE = fileURLToPath(
  new URL("../../../../test/fixtures/summ-template.csv", import.meta.url),
);

/** A row summ-csv takes: HEX received on PulseChain. */
export const SUMM_ROW = {
  timestamp: 1763800000,
  type: "income",
  baseCurrency: "HEX",
  baseAmount: "1.5",
  from: `0x${"11".repeat(20)}`,
  to: `0x${"22".repeat(20)}`,
  blockchain: "pulsechain",
  id: `0x${"ab".repeat(32)}`,
  contractAddress: `0x${"33".repeat(20)}`,
};
const PRELOAD_URL = new URL("./stand-in-fetch-preload.js", import.meta.url)
  .href;

export const ROW_UTC_MS = Date.UTC(2025, 5, 15, 12, 30, 0);
export const PAST_UTC_MS = Date.UTC(2025, 2, 15, 3, 0, 0);
const LIVE_PRICE = 9.99;
export const DATED_PRICE = 1.23;

/** The pattern the tests take for a CoinGecko api key: `CG-` and at least 20 letters or digits. */
export const COINGECKO_KEY_PATTERN = /CG-[A-Za-z0-9]{20,}/;

/**
 * Answers as a stand-in MEXC that lists XTM: the candle of the period
 * asked (`test/helpers/stand-in-mexc.js`), with open 1.00, high 1.50, low
 * 0.80 and close 1.10.
 *
 * @param {string} url - The requested url
 * @returns {Object|Array|null} The json body, or null for a 404
 */
export function answerMexcCandle(url) {
  if (url.includes("/exchangeInfo")) {
    return {
      symbols: [{ symbol: "XTMUSDT", baseAsset: "XTM", quoteAsset: "USDT" }],
    };
  }
  if (url.includes("/klines"))
    return mexcKlines(url, ["1.00", "1.50", "0.80", "1.10", "10"]);
  return null;
}

/** A day, in ms. */
export const DAY_MS = 86400000;

/**
 * A time as a cell writes it, in UTC.
 *
 * @param {number} utcMs - The time, in ms since 1970 UTC
 * @returns {string} The time, as `YYYY-MM-DD HH:MM:SS`
 */
export function cellTime(utcMs) {
  return new Date(utcMs).toISOString().slice(0, 19).replace("T", " ");
}

/**
 * A stand-in for the script's `Date`, which `loadSheetsScript` lays over
 * the runner's services, so that the script's present is the time given:
 * `Date.now()` and `new Date()` give it, and `new Date(…)` with an
 * argument reads it as `Date` does.
 *
 * @param {number} nowMs - The present, in ms since 1970 UTC
 * @returns {typeof Date} The stand-in
 */
export function dateAt(nowMs) {
  return class extends Date {
    constructor(...args) {
      super(...(args.length === 0 ? [nowMs] : args));
    }

    static now() {
      return nowMs;
    }
  };
}

/**
 * Answers CoinPaprika's request for a day's candle with one candle of that
 * day, whose high is 3 and low 1, so its average, the mean of the two, is
 * 2, as its close is; any other request reads as a 404.
 *
 * @param {string} url - The requested url
 * @returns {Object[]|null} The json body, or null for a 404
 */
export function answerPaprikaCandleOfTheDay(url) {
  if (!url.includes("coinpaprika") || !url.includes("/ohlcv/")) return null;
  const day = new URL(url).searchParams.get("start");
  return [
    { time_open: `${day}T00:00:00Z`, open: 1, high: 3, low: 1, close: 2 },
  ];
}

/**
 * Answers for a coin MEXC does not list and CoinGecko lists against USD:
 * CoinGecko's hourly range has no prices, and its price
 * for the day asked says 1.23. Its live ticker says 9.99, so a tool that
 * put the live price on a past date would give 9.99.
 *
 * @param {string} url - The requested url
 * @returns {Object|null} The json body, or null for a 404
 */
export function answerCoinGeckoForPastDay(url) {
  if (url.includes("/exchangeInfo")) return { symbols: [] };
  if (url.includes("/market_chart/range")) return { prices: [] };
  if (url.includes("/tickers")) {
    return {
      tickers: [
        {
          target: "USD",
          last: LIVE_PRICE,
          converted_last: { usd: LIVE_PRICE },
          volume: 100,
          is_stale: false,
        },
      ],
    };
  }
  if (url.includes("/history"))
    return { market_data: { current_price: { usd: DATED_PRICE } } };
  return null;
}

/** CoinPaprika's price of XTM at 00:00 UTC on each day the stand-in knows. */
const PAPRIKA_PRICES_AT_MIDNIGHT = new Map([
  ["2025-06-15", 2.05],
  ["2025-06-16", 2.15],
]);

/**
 * Answers as a stand-in CoinPaprika: it refuses the candle with status
 * 402, as beyond the plan, and gives the price at 00:00
 * UTC of the day asked: 2.05 on 2025-06-15, and 2.15 on 2025-06-16, which
 * is the close of 2025-06-15.
 *
 * @param {string} url - The requested url
 * @returns {*} The answer
 */
export function answerPaprikaBeyondCandles(url) {
  if (url.includes("/ohlcv/historical")) {
    return reply(402, {
      error:
        "Getting historical OHLCV data before 2026-11-19 is not allowed in this plan",
    });
  }
  if (url.includes("/tickers/xtm-tari/historical")) {
    const day = new URL(url).searchParams.get("start");
    const price = PAPRIKA_PRICES_AT_MIDNIGHT.get(day);
    return price === undefined
      ? []
      : [{ timestamp: `${day}T00:00:00Z`, price }];
  }
  return null;
}

/**
 * Runs the command line, `bin/end-user/crypto-price-filler.js`, over one XTM row (12:30 on 2025-06-15)
 * in a child process, with the stand-in MEXC of
 * `helpers/stand-in-fetch-preload.js`, in a temp folder removed afterwards.
 *
 * @param {string[]} options - Options beyond --token, --input and --output
 * @param {string} [cwd=FILLER_DIR] - The folder the command runs in
 * @returns {{price: string, candleUtc: string}} The row's price as written, and the UTC time the candle asked for opens at
 */
export function runCommandLineForOneRow(options, cwd = FILLER_DIR) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "crypto-price-filler-test-"),
  );
  try {
    const input = path.join(dir, "in.csv");
    const output = path.join(dir, "out.csv");
    const askedPath = path.join(dir, "asked.json");
    fs.writeFileSync(
      input,
      "date (UTC),amount,description\n2025-06-15 12:30:00,10,one XTM reward\n",
    );
    execFileSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        "--import",
        PRELOAD_URL,
        COMMAND_LINE,
        "--token=xtm",
        `--input=${input}`,
        `--output=${output}`,
        ...options,
      ],
      {
        cwd,
        env: {
          ...process.env,
          NODE_ENV: "test",
          STAND_IN_ASKED: askedPath,
          ...standInSettings({ [FILLER_TOKENS]: testTokensText() }),
        },
        stdio: "pipe",
      },
    );
    const row = fs
      .readFileSync(output, "utf8")
      .trim()
      .split("\n")[1]
      .split(",");
    const candleUrl = JSON.parse(fs.readFileSync(askedPath, "utf8")).find(
      (url) => url.includes("/klines"),
    );
    const candleUtc = new Date(
      Number(new URL(candleUrl).searchParams.get("startTime")),
    ).toISOString();
    return { price: row[3], candleUtc };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * A token list with the tests' own entry for XTM: the list given, with
 * XTM's entry naming MEXC's symbol XTM, which the stand-in MEXC lists as
 * XTMUSDT, whatever the committed entry names.
 *
 * @param {{tokens: Object<string, Object>}} list - A token list, as `readSupportedTokens` gives it
 * @returns {{tokens: Object<string, Object>}} The list, with the tests' entry for XTM
 */
export function tokensWithMexcXtm(list) {
  return {
    ...list,
    tokens: {
      ...list.tokens,
      xtm: { ...list.tokens.xtm, mexc_symbol: "XTM" },
    },
  };
}

/**
 * The text of the token list a run of the command line takes, unless a
 * test gives its own: the committed list, read as the file holds it, with
 * the tests' own entry for XTM (`tokensWithMexcXtm`).
 *
 * @returns {string} The list, as JSON
 */
function testTokensText() {
  const committed = JSON.parse(fs.readFileSync(FILLER_TOKENS, "utf8"));
  return JSON.stringify(tokensWithMexcXtm(committed));
}

/**
 * The token list's module as a test file stands it in with `vi.mock`: the
 * real module, whose `readSupportedTokens` gives the committed list with
 * the tests' own entry for XTM (`tokensWithMexcXtm`) when no file is
 * named, and any file named as it is.
 *
 * @param {function(): Promise<Object>} importOriginal - Gives the real module, as `vi.mock` hands it
 * @returns {Promise<Object>} The module to stand in
 */
export async function supportedTokensWithMexcXtm(importOriginal) {
  const real = await importOriginal();
  return {
    ...real,
    readSupportedTokens: (file) =>
      file === undefined
        ? tokensWithMexcXtm(real.readSupportedTokens())
        : real.readSupportedTokens(file),
  };
}

/**
 * The tool's own settings file, the user's, in the folder of the user's
 * own files under the tests' `XDG_CONFIG_HOME`, which `vitest.config.js`
 * names and nothing writes (`lib/own-folder.js`).
 */
export const FILLER_CONFIG = path.join(
  FILLER_DIR,
  "tests",
  "no-owner-settings",
  "config-home",
  "crypto-price-fetchers",
  "fetch-from-any-exchange",
  "crypto-price-filler",
  "config.json",
);

/** The tool's list of the tokens it prices. */
export const FILLER_TOKENS = path.join(FILLER_DIR, "supported-tokens.json");

/**
 * The settings file of the any-time script's Node version, the user's, in
 * the folder of the user's own files under the tests' `XDG_CONFIG_HOME`,
 * which the tool reads whatever folder it runs in.
 */
export const EXCHANGE_CONFIG = path.join(
  path.dirname(path.dirname(FILLER_CONFIG)),
  "config.json",
);

/**
 * Runs the command line, `bin/end-user/crypto-price-filler.js`, in a folder, with
 * the stand-in settings and the stand-in fetch, as the owner runs it there.
 *
 * @param {string} folder - The folder it runs in
 * @param {string[]} args - Its arguments
 * @param {Object<string, string>} [settings] - The text of each settings file the run reads in place of the file, by its path, such as `FILLER_CONFIG`, `FILLER_TOKENS` or `EXCHANGE_CONFIG` (`lib/stand-in-settings.js`)
 * @param {Object} [more] - More for the run
 * @param {Object<string, string>} [more.env={}] - More of the environment, such as a stand-in's own variable
 * @param {string[]} [more.preloads=[]] - More preloads, each loaded after the stand-in fetch's, such as `full-disk-preload.js`
 * @returns {{status: number, stdout: string, stderr: string}} How it ended
 */
export function runIndexIn(
  folder,
  args,
  settings = {},
  { env = {}, preloads = [] } = {},
) {
  return spawnSync(
    process.execPath,
    [
      "--import",
      STAND_IN_SETTINGS_PRELOAD,
      "--import",
      PRELOAD_URL,
      ...preloads.flatMap((preload) => ["--import", preload]),
      COMMAND_LINE,
      ...args,
    ],
    {
      cwd: folder,
      env: {
        ...process.env,
        ...env,
        ...standInSettings({ [FILLER_TOKENS]: testTokensText(), ...settings }),
      },
      encoding: "utf8",
      timeout: 30000,
    },
  );
}

/**
 * Runs the command line as `runIndexIn` runs it, on a CSV of one row,
 * from a folder that lies deeper than the tool's own, in a temp folder
 * removed afterwards, with a settings file of the test's own. A path a
 * setting names from the tool's folder, if read from the folder the tool
 * runs in instead, climbs no higher than the temp folder, so it names a
 * folder that does not exist.
 *
 * @param {string} settings - The text the tool reads as its settings file, `FILLER_CONFIG`
 * @returns {import('node:child_process').SpawnSyncReturns<string>} How it ended
 */
export function runIndexFromDeeperFolder(settings) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "filler-elsewhere-"));
  try {
    const levels = FILLER_DIR.split(path.sep).filter(Boolean).length;
    const elsewhere = path.join(base, ...Array(levels).fill("deeper"));
    fs.mkdirSync(elsewhere, { recursive: true });
    fs.writeFileSync(
      path.join(elsewhere, "in.csv"),
      "date (UTC),amount\n2025-06-15 12:30:00,10\n",
    );
    return runIndexIn(elsewhere, ["--token", "xtm", "--input", "in.csv"], {
      [FILLER_CONFIG]: settings,
    });
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

/** A CSV of three rows, the second with no price, for backfill to fill. */
export const CSV_WITH_A_GAP = `"date (UTC)","amount","$usd price","$usd amount","grand total ($usd)"
"2024-01-01 12:00:00","10","100","1000","1000"
"2024-01-02 12:00:00","20","Error","","1000"
"2024-01-03 12:00:00","15","200","3000","4000"
`;

/** backfill's command line, as its owner runs it: the start file in the repo's bin/end-user/. */
export const BACKFILL_COMMAND_LINE = fileURLToPath(
  new URL("../../../../bin/end-user/backfill.js", import.meta.url),
);

/**
 * Runs backfill's command line on a copy of `CSV_WITH_A_GAP` it writes in
 * the folder given, with the arguments given after `--input` and a
 * settings file of the test's own, through the repo's shared preload of
 * stand-in settings (`lib/stand-in-settings.js`).
 *
 * @param {string} folder - A temp folder of the test's own
 * @param {string[]} args - The arguments after `--input`
 * @param {string} settings - The text the tool reads as its settings file, `FILLER_CONFIG`
 * @returns {{run: {status: number, stderr: string}, left: string}} How the run ended, and what the copy holds after it
 */
export function backfillIn(folder, args, settings) {
  const input = path.join(folder, "prices.csv");
  fs.writeFileSync(input, CSV_WITH_A_GAP);
  const run = spawnSync(
    process.execPath,
    [
      "--import",
      STAND_IN_SETTINGS_PRELOAD,
      BACKFILL_COMMAND_LINE,
      `--input=${input}`,
      ...args,
    ],
    {
      env: {
        ...process.env,
        ...standInSettings({ [FILLER_CONFIG]: settings }),
      },
      encoding: "utf8",
      timeout: 30000,
    },
  );
  return { run, left: fs.readFileSync(input, "utf8") };
}

/**
 * Runs the command line, `bin/end-user/crypto-price-filler.js`, with the arguments given, in a child
 * process with the stand-in MEXC, and gives back how it ended.
 *
 * @param {string[]} args - The arguments
 * @returns {{status: number, stdout: string, stderr: string}} The exit code and what it printed
 */
export function runCommandLine(args) {
  const run = spawnSync(
    process.execPath,
    ["--import", PRELOAD_URL, COMMAND_LINE, ...args],
    {
      cwd: FILLER_DIR,
      env: { ...process.env, NODE_ENV: "test" },
      encoding: "utf8",
    },
  );
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/**
 * Starts a program in a child process that asks the runner to open two
 * scripts it refuses, one given as a web address and one with a config
 * that cannot be passed to the script, and prints each refusal. The
 * program has no other work, so it ends once it has printed them, unless
 * something left open keeps it running.
 *
 * @param {number} timeoutMs - How long the program may run before it is stopped, in milliseconds
 * @returns {import('node:child_process').SpawnSyncReturns<string>} The run: what it printed, and how it ended
 */
export function runProgramOfRefusedScripts(timeoutMs) {
  const runner = pathToFileURL(
    path.join(FILLER_DIR, "../../apps-script-runner/run-apps-script.js"),
  ).href;
  const script = path.join(FILLER_DIR, "../../test/fixtures/runner-check.gs");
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
  return spawnSync(process.execPath, ["--input-type=module", "-e", program], {
    encoding: "utf8",
    timeout: timeoutMs,
  });
}

/**
 * Says whether git ignores a path, as it does a file it does not track
 * that an ignore rule names.
 *
 * @param {string} relativePath - The path, from the tool's folder
 * @returns {boolean} Whether git ignores it
 */
export function gitIgnores(relativePath) {
  return (
    spawnSync("git", ["check-ignore", "-q", relativePath], { cwd: FILLER_DIR })
      .status === 0
  );
}

/**
 * Runs a function with the computer's time zone set to another, then
 * restores it.
 *
 * @param {string} zone - The time zone, such as 'America/Chicago'
 * @param {function(): *} run - What to run in it
 * @returns {*} What it returned
 */
export function inTimeZone(zone, run) {
  const saved = process.env.TZ;
  /*-
   *  TEST-ONLY global swap: the day under test would come from the time
   *  zone the computer is set to, and the script offers no seam for it.
   *  Restored pristine in the `finally` below, immediately after the call
   *  that needed it.
   */
  process.env.TZ = zone;
  try {
    return run();
  } finally {
    if (saved === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = saved;
    }
  }
}

/** HEX's contract on PulseChain, the `phex` entry of the token list. */
const HEX_CONTRACT = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** A pool of HEX: made up. */
const HEX_POOL = "0x2222222222222222222222222222222222222222";

/** The open of the minute that holds the row's time, in unix seconds. */
const MINUTE_OPEN = Math.floor(ROW_UTC_MS / 60000) * 60;

/**
 * Answers as a stand-in web for HEX on PulseChain: GeckoTerminal lists one
 * pool, whose minute candle has a low of 0 and a close of 0.004, and
 * CoinGecko's hourly prices of the 24 hours around the time are 0.0035 and
 * 0.0036; anything else reads as a 404.
 *
 * @param {string} url - The requested url
 * @returns {*} The json body, or null for a 404
 */
export function answerHexWithALowOfZero(url) {
  if (url.includes(`/tokens/${HEX_CONTRACT}/pools`)) {
    const hex = { data: { id: `pulsechain_${HEX_CONTRACT.toLowerCase()}` } };
    const other = { data: { id: "pulsechain_0xother" } };
    return {
      data: [
        {
          attributes: {
            address: HEX_POOL,
            name: "HEX / WPLS",
            reserve_in_usd: "1000000",
            volume_usd: { h24: "5000" },
          },
          relationships: { base_token: hex, quote_token: other },
        },
      ],
    };
  }
  if (url.includes("/ohlcv/minute"))
    return {
      data: {
        attributes: {
          ohlcv_list: [[MINUTE_OPEN, 0.004, 0.0045, 0, 0.004, 100]],
        },
      },
      meta: { base: { address: HEX_CONTRACT }, quote: { address: "0xother" } },
    };
  if (url.includes("/market_chart/range"))
    return {
      prices: [
        [ROW_UTC_MS - 3600000, 0.0035],
        [ROW_UTC_MS, 0.0036],
      ],
    };
  return null;
}
