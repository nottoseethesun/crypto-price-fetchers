/**
 * The Summ price filler's command line: `npm run summ-price-filler`, or
 * `node bin/end-user/summ-price-filler.js`, from the repo's top folder.
 * @module summ-price-filler/command-line
 *
 * What: fills the USD reference prices of a csv file for Summ whose rows
 * hold many tokens, each row priced by its own token at its own time, and
 * writes the file again through summ-csv, which writes every csv file for
 * Summ. crypto-price-filler prices a file of one token; this prices a
 * file of many, from the same token list and in the same order of
 * sources.
 *
 * How, in the order a run goes:
 *
 * 1. Commander reads the options, checking each value as it parses it,
 *    and answers `--help` from the same declaration.
 * 2. `readStartUpSettings` reads every settings file the run reads, each
 *    checked against its JSON Schema (`start-up.js`); a problem in any
 *    stops the run, with every problem listed.
 * 3. The settings' `priceTarget` lies under `--mode` when it is not typed.
 * 4. A file already at `--output` stops the run unless `--replace` is
 *    typed. The input is read (`readSummFile`), each row is planned
 *    (`planRow`, `price-plan.js`), and summ-csv checks the rows as they
 *    will be written (`rowsForCheck`): a problem stops the run before any
 *    price is asked, each problem named by its row's line in the input.
 * 5. With a price to ask, the keys are opened as crypto-price-filler opens
 *    them, and, for a high or a low with no CoinPaprika key saved, the run
 *    asks whether to go on without CoinPaprika's prices.
 * 6. Each token's price at each time is asked once, in the filler's order
 *    of sources, with the source of each (`getCryptoPriceAndSource`), with
 *    a progress bar; the worker that runs the any-time script's sources is
 *    closed once they are asked, whatever happens.
 * 7. The prices go into the rows (`applyPrices`), which summ-csv writes
 *    (`writeSummCsv`) with the input as the template, so the file keeps
 *    the input's header exactly.
 * 8. The report is printed (`reportLines`, `report.js`), then where the
 *    file was written, then, on stderr, through `printWarning`, the
 *    warning of each UTC day on which a token's highest price was the
 *    setting `farApartPricesRatio` times its lowest, or more, with the
 *    lines of the rows that hold the two (`utils/far-apart-prices.js`).
 *
 * Output goes to the streams a caller gives, so a test reads what a run
 * prints; the verbose lines and the any-time script's go to the console,
 * as the filler's do (`utils/log.js`).
 *
 * Fit: `bin/end-user/summ-price-filler.js` runs `runSummPriceFiller`.
 */

import fs from "fs";
import { Command, CommanderError } from "commander";
import {
  getApiKey,
  keyCommands,
  unlockProjectKeys,
} from "../../../api-key-store/index.js";
import { KEY_MANAGER_COMMAND, ownFolder } from "../../../lib/own-folder.js";
import { fileToReadArgument } from "../../../lib/file-to-read.js";
import { fileToWriteArgument } from "../../../lib/file-to-write.js";
import { messageOf } from "../../../lib/message-of.js";
import { summCsvText, writeSummCsv } from "../../../summ-csv/index.js";
import { priceTarget } from "../commander.js";
import { closeExchangeSources } from "../sources/exchange.js";
import { getCryptoPriceAndSource } from "../sources/price.js";
import { farApartDays, farApartWarning } from "../utils/far-apart-prices.js";
import { printWarning } from "../../../lib/terminal-colors.js";
import { goOnWithoutCoinPaprika } from "../utils/coinpaprika-key.js";
import { logv } from "../utils/log.js";
import { getProgressBar } from "../utils/progress.js";
import { applyPrices, lookupsOf, planRow, rowsForCheck } from "./price-plan.js";
import { reportLines } from "./report.js";
import { PROJECT_TOP, readStartUpSettings } from "./start-up.js";
import { readSummFile } from "./summ-file.js";

/** The services whose keys the run opens, as crypto-price-filler opens them. */
const KEY_SERVICES = Object.freeze(["coingecko", "coinpaprika", "moralis"]);

/**
 * The end of the help: what a run does, its settings, keys, examples and
 * exit codes, naming the commands that save the keys and keep their
 * password: a clone's, or an installed package's (`keyCommands`).
 *
 * @returns {string} The text
 */
function helpAfter() {
  const keys = keyCommands(PROJECT_TOP, KEY_MANAGER_COMMAND);
  return `
The input is a csv file for Summ's import: Summ's header, as the owner's
template writes it, then a row for each token moved. Each row whose Type
the settings' pricedTypes name, and whose Reference Price Per Unit is
empty, is priced by its token at its Timestamp (UTC), in USD. A row that
names a contract is matched to a token of crypto-price-filler's
supported-tokens.json by its contract and its chain, never by its symbol;
a row with no contract, such as one of a chain's own coin, by its Base
Currency. A reference price stated in another currency, such as DAI, is
turned into USD at the row's time, by the price --mode names of the token
summ-csv/settings.json gives for that currency on the row's chain,
whatever the row's Type; when no token prices that currency on the row's
chain, or no source gives that token's price, the reference price is left
out. Any other row that is given no price, because the list holds no
token for it or no source prices it, keeps the reference price it had:
none, or, with --overwrite, the USD one given. The report names each row
given no price, with why, and each row priced by the mean of the closes
of the candles nearest its time, before and after it, which only a close
can be. Every row is written through summ-csv, which
checks every row first: a file it would refuse stops the run before any
price is asked.

Settings:
  config.json, in the folder of your own files, crypto-price-fetchers/
  in ~/.config or in the folder XDG_CONFIG_HOME names, at
  fetch-from-any-exchange/crypto-price-filler/summ-price-filler/, laid
  over the committed config-example.json at that path in the repo, holds
  pricedTypes, the types of rows priced, priceTarget, the --mode when
  none is typed, and farApartPricesRatio, how many times its lowest
  price of a UTC day a token's highest that day may be, at the least,
  for the run to warn of the two after the report. Each settings
  file the run reads is checked against its JSON Schema as it starts: a
  problem in any stops the run, with every problem listed.

Api keys:
  As crypto-price-filler, the run sends a Moralis key, a CoinGecko key and
  a CoinPaprika key, each one saved (${keys.manage("")}), opened with the
  password in API_KEYS_PASSWORD, which ${keys.unlock}
  keeps for a terminal, or else one it asks for on stderr. With a paid
  plan's CoinGecko key, a token's pools and candles are asked through
  CoinGecko's Pro api, with the key; with a Demo key or none, through
  GeckoTerminal's own api.

The examples keep the input in crypto-price-filler's input/ folder and
write in its output/csv/ folder, where git keeps nothing but the folder.
Installed from npm, the command is summ-price-filler, typed in any folder
in place of npm run summ-price-filler --, and each path is read from that
folder.

Examples:
  Price a file's rows, writing a new file:
    $ npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv
  Price them again with each row's high, replacing every USD reference price given and the file the last run wrote:
    $ npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv --mode high --overwrite --replace

Exit codes:
  0  the file was written; the report names each row given no price,
     with why, and a warning on stderr names each token and UTC day whose
     prices lie farApartPricesRatio times apart or more, with their lines
  1  it was not: a file of yours is still in the clone's folders, an
     option was wrong or missing, a word it does not take
     was given, a settings file has a problem, the file at --output
     exists and --replace was not typed, the input is not a file for
     Summ, summ-csv refuses a row, the keys could not be opened, the run
     was not to go on without CoinPaprika's prices, the file could not be
     written, or the program reading the output stopped reading first
`;
}

/**
 * Builds the command line, which writes its help and its errors to the
 * streams given.
 *
 * @param {{stdout: {write: function(string): *}, stderr: {write: function(string): *}}} io - Where the help and the errors go
 * @returns {import('commander').Command} The command
 */
export function summPriceFillerCommand(io) {
  return new Command()
    .name("summ-price-filler")
    .description(
      "Fills the USD reference prices of a csv file for Summ whose rows hold many tokens, each row priced by its own token at its own time, and writes the file again through summ-csv.",
    )
    .requiredOption(
      "--input <file>",
      "the csv file for Summ to price (required)",
      fileToReadArgument,
    )
    .requiredOption(
      "--output <file>",
      "the csv file to write, in a folder that exists (required)",
      fileToWriteArgument,
    )
    .option("--replace", "write over a file already at --output")
    .option(
      "--mode <mode>",
      "the price each row takes: high, low or close; the settings' priceTarget when not given",
      priceTarget,
    )
    .option(
      "--overwrite",
      "replace a reference price already given in USD, on a row of a type the settings price",
    )
    .option("--verbose", "print each step, and each source's answer")
    .allowExcessArguments(false)
    .addHelpText("after", helpAfter())
    .exitOverride()
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    });
}

/**
 * summ-csv's problems with the rows, each row named by its line in the
 * input, as the report names it, in place of its number among the rows:
 * at a problem's start, `row 3:`, and in the rule of a transaction's gas,
 * `on row 2,`, the two places summ-csv names a row, so a value a problem
 * quotes is left as it is.
 *
 * @param {Error} error - What summ-csv threw, whose `problems` name rows by number
 * @param {Array<{line: number}>} entries - The rows, as `readSummFile` gives them
 * @returns {string[]} The problems
 */
function lineProblems(error, entries) {
  const lineOf = (number) => entries[Number(number) - 1].line;
  const problems = error.problems ?? [messageOf(error)];
  return problems.map((problem) =>
    problem
      .replace(/^row (\d+):/, (_whole, number) => `line ${lineOf(number)}:`)
      .replace(
        / on row (\d+),/,
        (_whole, number) => ` on line ${lineOf(number)},`,
      ),
  );
}

/**
 * Everything a run reads before it asks a price: the settings, the
 * options, the rows and each row's plan, once summ-csv has checked the
 * rows as they will be written.
 *
 * @param {import('commander').Command} command - The parsed command
 * @returns {Object} The run: its options, settings, rows, plans and lookups
 * @throws {Error} When a settings file has a problem, the output exists and is not to be replaced, the input cannot be read as a file for Summ, or summ-csv refuses a row, each problem named
 */
function startRun(command) {
  const settings = readStartUpSettings();
  if (command.getOptionValueSource("mode") === undefined)
    command.setOptionValueWithSource(
      "mode",
      settings.config.priceTarget,
      "default",
    );
  const options = command.opts();
  if (options.replace !== true && fs.existsSync(options.output))
    throw new Error(
      `${options.output} exists already: type --replace to write over it`,
    );
  const { header, rows: entries } = readSummFile(options.input);
  const context = {
    pricedTypes: settings.config.pricedTypes,
    overwrite: options.overwrite === true,
    fiat: settings.summSettings.referencePriceCurrencies,
    chains: settings.summSettings.chains,
    index: settings.index,
    tokens: settings.tokens,
  };
  const plans = entries.map(({ row }) => planRow(row, context));
  try {
    summCsvText(rowsForCheck(entries, plans), header, settings.summSettings);
  } catch (error) {
    throw new Error(
      `Nothing was priced or written: summ-csv refuses the file as it would be written.\n${lineProblems(error, entries).join("\n")}`,
      { cause: error },
    );
  }
  return {
    options,
    verbose: options.verbose === true,
    settings,
    entries,
    plans,
    lookups: lookupsOf(entries, plans),
  };
}

/**
 * Opens the keys and, for a high or a low with no CoinPaprika key, asks
 * whether to go on without CoinPaprika's prices.
 *
 * @param {Object} run - The run (`startRun`)
 * @param {Object} io - The streams
 * @returns {Promise<boolean>} Whether to go on
 * @throws {Error} When the keys cannot be opened
 */
async function openKeys(run, io) {
  await unlockProjectKeys({
    projectTop: PROJECT_TOP,
    ownFolder: ownFolder(),
    command: KEY_MANAGER_COMMAND,
    services: KEY_SERVICES,
  });
  const coinpaprikaId =
    [...run.lookups.values()]
      .map(({ token }) => run.settings.tokens[token].coinpaprika_id)
      .find((id) => typeof id === "string") ?? null;
  return goOnWithoutCoinPaprika(
    {
      mode: run.options.mode,
      coinpaprikaId,
      keySaved: getApiKey("coinpaprika") !== null,
    },
    { input: io.stdin, output: io.stderr },
  );
}

/**
 * Asks each lookup's price once, with its source, and closes the worker
 * of the any-time script's sources once they are asked, whatever happens.
 *
 * @param {Object} run - The run (`startRun`)
 * @returns {Promise<Map<string, {price: ?number, source: ?string}>>} Each lookup's price and source, by its key
 */
async function askPrices(run) {
  const prices = new Map();
  const bar = getProgressBar(run.lookups.size, run.verbose);
  bar.start();
  try {
    for (const [key, { token, timestamp }] of run.lookups) {
      let answer;
      try {
        answer = await getCryptoPriceAndSource(
          token,
          timestamp,
          "UTC",
          run.options.mode,
          run.verbose,
        );
      } catch (error) {
        logv(run.verbose, 1, `No price for ${key}: ${messageOf(error)}`);
        answer = { price: null, source: null };
      }
      prices.set(key, answer);
      bar.increment();
    }
  } finally {
    bar.stop();
    await closeExchangeSources();
  }
  return prices;
}

/**
 * Writes the rows through summ-csv, with the input as the template, so the
 * file keeps the input's header exactly.
 *
 * @param {Object} run - The run (`startRun`)
 * @param {Array<Object>} rows - The rows, priced (`applyPrices`)
 * @returns {{rowCount: number, outPath: string}} The rows written, and where
 * @throws {Error} When the file cannot be written, or summ-csv refuses a row, each row named by its line in the input
 */
function writeRows(run, rows) {
  try {
    return writeSummCsv({
      rows,
      templatePath: run.options.input,
      outPath: run.options.output,
      replace: run.options.replace === true,
      settings: run.settings.summSettings,
    });
  } catch (error) {
    if (error.problems === undefined) throw error;
    throw new Error(
      `Nothing was written: summ-csv refuses the file as priced.\n${lineProblems(error, run.entries).join("\n")}`,
      { cause: error },
    );
  }
}

/**
 * The rows of a lookup, in the words of the warning of prices far apart.
 *
 * @param {number[]} lines - The lines of the rows, in the input
 * @returns {string} The words, such as "line 4" or "lines 4 and 9"
 */
function linesWords(lines) {
  if (lines.length === 1) return `line ${lines[0]}`;
  return `lines ${lines.slice(0, -1).join(", ")} and ${lines.at(-1)}`;
}

/**
 * The warning of the UTC days on which the run priced a token far apart,
 * each price named by the lines of the rows it prices
 * (`utils/far-apart-prices.js`), by the setting `farApartPricesRatio`.
 *
 * @param {Object} run - The run (`startRun`)
 * @param {Map<string, {price: ?number, source: ?string}>} prices - Each lookup's price and source, by its key
 * @returns {?string} The warning, or null when no day is far apart
 */
function farApartPricesWarning(run, prices) {
  const priced = [...run.lookups].map(([key, lookup]) => ({
    token: lookup.token,
    time: lookup.timestamp,
    price: prices.get(key)?.price ?? null,
    source: prices.get(key)?.source ?? null,
    where: linesWords(lookup.lines),
  }));
  const ratio = run.settings.config.farApartPricesRatio;
  return farApartWarning(farApartDays(priced, ratio), {
    ratio,
    name: "farApartPricesRatio",
  });
}

/**
 * Runs the command line.
 *
 * @param {string[]} argv - The arguments, as `process.argv` holds them
 * @param {Object} [deps] - Stand-ins for the tests
 * @param {{write: function(string): *}} [deps.stdout] - Where the report and the help go
 * @param {{write: function(string): *}} [deps.stderr] - Where problems and questions go
 * @param {NodeJS.ReadableStream} [deps.stdin] - Where answers come from
 * @returns {Promise<number>} The exit code: 0 when the file was written or the help was asked for, 1 otherwise
 */
export async function runSummPriceFiller(argv, deps = {}) {
  const io = {
    stdout: deps.stdout ?? process.stdout,
    stderr: deps.stderr ?? process.stderr,
    stdin: deps.stdin ?? process.stdin,
  };
  const command = summPriceFillerCommand(io);
  try {
    command.parse(argv);
    const run = startRun(command);
    let prices = new Map();
    if (run.lookups.size > 0) {
      if (!(await openKeys(run, io))) {
        io.stderr.write("Stopped before any price was asked for.\n");
        return 1;
      }
      prices = await askPrices(run);
    }
    const { rows, outcomes } = applyPrices(run.entries, run.plans, prices);
    const written = writeRows(run, rows);
    const count = written.rowCount === 1 ? "1 row" : `${written.rowCount} rows`;
    io.stdout.write(
      `${[...reportLines(outcomes), `Wrote ${count} to ${written.outPath}.`].join("\n")}\n`,
    );
    const warning = farApartPricesWarning(run, prices);
    if (warning !== null) printWarning(warning, io.stderr);
    return 0;
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    io.stderr.write(`${messageOf(thrown)}\n`);
    return 1;
  }
}
