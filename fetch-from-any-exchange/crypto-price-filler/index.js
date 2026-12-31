/**
 * Crypto Price Filler
 * =====================
 *
 * A Node.js CLI tool to fetch historical cryptocurrency prices (high/low/close) for a given token
 * and date/time, then fill a CSV file with USD prices and calculated USD amounts.
 *
 * Features:
 * - A token that trades in pools: Moralis, with a saved Moralis key (the close at the
 *   block of the row's time), and GeckoTerminal (1m & 1h candles of the token's pools,
 *   among the first it lists, deepest first, until one has the candle of the time, once
 *   the minute or hour is over)
 * - Every token, where its entry names the source's symbol or id: MEXC (the minute or hour
 *   that holds the time, widened up to the year
 *   when nothing traded), then CoinGecko (hourly prices, then, for close, its price at
 *   00:00 UTC the next day) and CoinPaprika (the day's candle, then, for close, its price
 *   at 00:00 UTC the next day, which ends the day), each only once its period is over. These
 *   three are the price sources of the Sheets script getPriceOfAnyCryptoAtAnyTime,
 *   which this tool runs unchanged through the repo's runner (`sources/exchange.js`)
 * - The order: Moralis, CoinGecko and CoinPaprika, which each take a key, in the order of
 *   priority the keys are ranked in (npm run api-keys -- rank), Moralis first until they
 *   are; GeckoTerminal right after Moralis, or, with a paid plan's CoinGecko key, whose
 *   Pro api it then asks, ranked as CoinGecko, right before it; and MEXC right before the
 *   first source ranked as CoinGecko or CoinPaprika (`sources/price.js`)
 * - Every price is that of the row's time, never the current one
 * - Reads dates in a named time zone, daylight saving included
 * - Caching, rate-limit retry, BTC-pair adjustment at the row's time
 * - Verbose logging for debugging
 * - Handles invalid/future dates gracefully
 * - Backfill options for the prices no service gave, marked Error (tax estimation)
 * - A warning, once the file is written, of each UTC day on which the token's prices lie
 *   far apart (FAR_APART_PRICES_RATIO, below; `utils/far-apart-prices.js`)
 * - A file already at --output is written over only with --replace
 *
 * @author Christopher M. Balz with Grok and Claude.ai
 * @license See the file, `../../LICENSE`
 *
 * Installation
 * ------------
 *
 * 1. Ensure Node.js v24 or later is installed
 * 2. Install the dependencies of the repo's top folder, which holds the runner that
 *    runs the Sheets script's price sources, and of this folder, a workspace of the
 *    top package, with one command, in the repo's top folder:
 *    npm ci
 *
 * Configuration
 * -------------
 *
 * All configuration is done via JSON files: `supported-tokens.json` for tokens,
 * and `config-example.json` for the settings, as committed. No code changes required.
 *
 * Your own settings go in `config.json`, which git ignores: each setting in it
 * takes the place of the same setting in `config-example.json`, so it needs only
 * the ones that differ. Without it, the tool runs on the committed settings. Each
 * file is checked against its JSON Schema before the tool takes a setting: a key the
 * schema does not name, or a value of the wrong kind, stops the run, with every
 * problem listed.
 *
 * The CoinGecko, CoinPaprika and Moralis api keys are no settings: they are kept
 * encrypted, with a password you choose, in `api-keys.json` at the repo's top, which git
 * ignores. To save them, in the repo's top folder:
 *   npm run api-keys
 * Each run opens them before it prices anything, with the password in the
 * environment variable API_KEYS_PASSWORD, which `source ./bin/unlock-api-keys.sh`
 * (in the repo's top folder) keeps for a terminal, or else with one it asks for,
 * and asks each service once whether it takes its key. Without a saved CoinGecko key,
 * the tool asks CoinGecko without one; without a CoinPaprika key, CoinPaprika's free
 * server; without a Moralis key, it does not ask Moralis.
 *
 * ADDING A NEW COIN (supported-tokens.json):
 *
 *   Open `supported-tokens.json` and add an entry under the "tokens" object, keyed
 *   by the token's symbol in lower case, as the tool looks a symbol up whatever case
 *   it is typed in:
 *
 *   "symbol": {
 *     "name": "Human-readable name",
 *     "coingecko_id": "coingecko-api-id",      // or null if not on CoinGecko
 *     "coinpaprika_id": "coinpaprika-api-id",  // or null if not on CoinPaprika
 *     "mexc_symbol": "SYMBOL",                 // base symbol (e.g. "XTM"), or null
 *     "note": "Optional notes about this token"
 *   }
 *
 *   To find the correct IDs:
 *   - CoinGecko: Search at https://www.coingecko.com, the ID is in the URL
 *     (e.g., https://www.coingecko.com/en/coins/gridcoin-research → "gridcoin-research")
 *   - CoinPaprika: Search at https://coinpaprika.com, ID format is "symbol-name"
 *     (e.g., "grc-gridcoin")
 *   - MEXC: Use the base symbol only (e.g., "XTM" not "XTMUSDT")
 *
 *   Example - adding Monero:
 *   "xmr": {
 *     "name": "Monero",
 *     "coingecko_id": "monero",
 *     "coinpaprika_id": "xmr-monero",
 *     "mexc_symbol": "XMR",
 *     "note": "Privacy coin"
 *   }
 *
 *   A token that trades in pools names three fields more, which turn on Moralis and
 *   GeckoTerminal for it; the entry names no pool: Moralis is asked without one, and
 *   the tool picks GeckoTerminal's (GECKOTERMINAL_TOP_POOLS_CONSIDERED, below):
 *     "contract": "0x…",                       // its contract address, in any letter case
 *     "geckoterminal_network": "pulsechain",   // GeckoTerminal's id for its chain, or null
 *     "moralis_chain": "0x171"                 // Moralis's id for its chain, or null
 *   GeckoTerminal lists its network ids at https://api.geckoterminal.com/api/v2/networks,
 *   and Moralis its chain ids in its documentation. The "phex" entry, HEX on PulseChain,
 *   is an example. On an SVM chain such as Solana or X1, "contract" is the token's mint,
 *   an SVM address (base58 that decodes to 32 bytes), where an EVM chain's is 0x and 40 hex digits.
 *
 *   A chain's own coin, which is no contract, such as PLS, trades in the pools of the
 *   token that wraps it, such as WPLS. Its entry names that token in one field, in
 *   place of the three, and Moralis and GeckoTerminal then ask that token's pools:
 *     "pools_from": "wpls"                     // the symbol of the token of the list whose pools price it
 *   A defunct coin, whose chain died or moved to another, such as GLMR, names none, as
 *   its pools have too little liquidity to price it, so only MEXC, CoinGecko and
 *   CoinPaprika price it.
 *
 * ADDING A NEW DATA SOURCE:
 *
 *   A source that prices a coin by its ticker or a service's coin id (e.g., CryptoCompare,
 *   Binance) belongs in the Sheets script, `fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-sources.gs`,
 *   so the sheet gets it too:
 *   1. Add its function there, and to the script's provider chain
 *   2. Add the function to those `openCentralizedExchangeSources` opens
 *      (`bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`)
 *   3. Ask it in `sources/price.js` as MEXC, CoinGecko and CoinPaprika are asked
 *      (`tryExchangeSource`)
 *
 *   A source that prices a token by its contract, as Moralis and GeckoTerminal do, is a
 *   module in `sources/` over a client in the repo's `dex-prices/`:
 *   1. Export a function like getPriceFromX(poolToken, utcMs, target, verbose), which
 *      returns a price (number) or null; the client's requests retry with
 *      `fetchWithRetries` (`dex-prices/web-request.js`)
 *   2. Ask it in `sources/price.js` among the pool sources, with the existing pattern
 *      for null checks and logging
 *
 *   Either way, the source's id field goes in `supported-tokens.json`, and its settings in
 *   `config-example.json`, each named in its file's JSON Schema (`SUPPORTED_TOKENS_SCHEMA`
 *   in `supported-tokens.js`, `SETTINGS_SCHEMA` in `config.js`), which refuses a key it
 *   does not name. An api key, if the service needs one, is no setting: list the
 *   service in the repo's top `config-example.json` under `apiKeys`, with its check in
 *   `api-key-store/services.js`, and open it as `index.js` opens the others.
 *
 * API KEYS (kept encrypted in api-keys.json in the folder of your own files, never in a settings file):
 *
 *   CoinGecko            Your CoinGecko API key, from https://www.coingecko.com/en/api: a
 *                        Demo key, the free one, sent to its public api, or a key of
 *                        one of its paid plans, sent to its Pro api. Save it with
 *                        `npm run api-keys`, in the repo's top folder, which tells the
 *                        two apart and saves the key's type with it. Without one,
 *                        CoinGecko is asked without a key. A paid plan's key also
 *                        serves the candles of the pools, through CoinGecko's Pro
 *                        api, for which the client sets no 180-day edge.
 *
 *   CoinPaprika          A key for one of CoinPaprika's paid plans, if you buy one
 *                        (https://coinpaprika.com/api). Save it with `npm run api-keys`,
 *                        in the repo's top folder. With it, CoinPaprika's paid server is
 *                        asked. Without one,
 *                        its free server: a past day's close, its price at 00:00
 *                        UTC the next day, which ends the day, and
 *                        no high or low, so a run for either asks whether to go on
 *                        without CoinPaprika's prices (`utils/coinpaprika-key.js`).
 *
 *   Moralis              Your Moralis api key. Obtain from https://admin.moralis.com
 *                        Save it with `npm run api-keys`, in the repo's top folder.
 *                        Without one, Moralis is not asked, and GeckoTerminal prices
 *                        tokens that trade in pools.
 *
 * RATE LIMITING:
 *
 *   MEXC, CoinGecko and CoinPaprika: the Sheets script sends a request again after each
 *   wait in its CONFIG.RETRY_DELAYS_MS while the service refuses it as one too many
 *   (status 429). GeckoTerminal is asked at most 20 times a minute, and, with a paid
 *   plan's CoinGecko key, the pools are asked through CoinGecko's Pro api, at most 250
 *   times a minute. A request either refuses is sent again after 10, 30 and 60 seconds
 *   (the repo's `dex-prices/`).
 *
 * OTHER SETTINGS (config-example.json, or config.json to override):
 *
 *   GECKOTERMINAL_TOP_POOLS_CONSIDERED
 *                        How many of the pools GeckoTerminal lists for a token are asked,
 *                        deepest first, for a row's candle, until one has it. What a
 *                        pool traded in the last 24 hours is not read. Default: 20.
 *
 *   GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES
 *                        For the close of a row no source priced, the most minutes from the
 *                        row's minute that a pool's nearest candles, the one before and the one
 *                        after, may open; the mean of their closes prices the row. Default: 4320.
 *
 *   BACKFILL_HIGHEST     Set to true to enable --backfill-highest by default. Default: false.
 *                        Fills each Error price with the highest of the two bracketing prices.
 *                        Use for conservative tax estimates (higher taxable income).
 *
 *   BACKFILL_LOWEST      Set to true to enable --backfill-lowest by default. Default: false.
 *                        Fills each Error price with the lowest of the two bracketing prices.
 *                        Use for budgeting to avoid over-estimating income.
 *
 *   FAR_APART_PRICES_RATIO
 *                        Once the file is written, the tool warns of each UTC day on which
 *                        the token's highest price is this many times its lowest that day,
 *                        or more, naming the two, with their rows, times and sources: prices
 *                        that far apart can come from sources or pools that disagree. A
 *                        number above 1. Default: 10.
 *
 *   INPUT_COLUMNS        The columns the file given to the tool needs: DATES and AMOUNTS,
 *                        each with NAME_HOLDS, the text the column's name holds, in any
 *                        letter case, and, if wanted, PREFERRED_NAME_HOLDS, a text the
 *                        column to take also holds, as written, when more than one
 *                        column's name holds the first. Default: a name that holds
 *                        "date", one that also holds "UTC" first, and a name that
 *                        holds "amount". A config.json that sets it sets it whole.
 *
 *   Note: with neither flag typed, the settings decide. A flag typed against the
 *   other's setting, the two flags typed together, or the two settings both true
 *   stop the run with exit code 1, naming the two (`takeBackfillSettings`).
 *
 * Usage
 * -----
 *
 * Prepare your input CSV file with the following format (see `tests/mock-input.csv`),
 * in `input/`, the folder of the files you give the tool, where git keeps nothing
 * but the folder:
 *   - A column of dates written YYYY-MM-DD HH:mm:ss and read in --tz: the
 *     first whose name holds "date" and "UTC", or else the first whose name
 *     holds "date"
 *   - A column of amounts (quantity of tokens): the first whose name holds
 *     "amount", whose value times the price is `$usd amount`
 *   - Other columns are preserved in output
 * The settings name the two columns (INPUT_COLUMNS, above). A file that
 * lacks either stops the run before a key is opened or a price asked for,
 * naming each column it lacks (`utils/columns.js`).
 *
 * Basic Command, from the repo's top folder:
 *   node bin/end-user/crypto-price-filler.js --token=<symbol> --input=<file.csv> --output=<output.csv>
 *
 * More Typical Command with Options, from the repo's top folder:
 *
 *   node bin/end-user/crypto-price-filler.js --token=<symbol> --input=<file.csv> --output=<output.csv> --backfill-highest
 *
 * Command-Line Options:
 *   --token       {string}  Required. Token symbol (e.g. xtm, grc, btc). Case-insensitive.
 *   --input       {string}  Required. Path to input CSV. Supports ~ for home directory.
 *   --output      {string}  Required. Output CSV path, in a folder that exists
 *   --replace     {flag}    Write over a file already at --output; without it, such a
 *                           file stops the run before the input is read, with exit code 1
 *   --mode        {string}  Price type: 'high', 'low', or 'close'. Default: the settings'
 *                           PRICE_TARGET, shipped as 'close'
 *                           high and low are those of the period around the time;
 *                           close is the price at the period's end, or CoinGecko's
 *                           hourly price nearest the time, or, when those are empty,
 *                           its price at 00:00 UTC the next day, which ends the day,
 *                           or Moralis's at the block the chain had at the time.
 *                           A period not yet over gives no price. When MEXC must widen
 *                           its period to find a trade, every mode gets that period's
 *                           average of high and low.
 *   --tz          {string}  Time zone the dates are in, named in full (e.g. America/Chicago)
 *                           or UTC, in any letter case. Default: the settings' TIME_ZONE,
 *                           shipped as 'UTC'
 *                           Each row gets the offset the zone had then, so a file that
 *                           crosses a change to or from daylight saving reads right.
 *                           Abbreviations such as CDT are refused: one can name several
 *                           clocks, and a fixed offset can't follow daylight saving.
 *   --list-valid-timezones {flag}  Print every zone --tz takes, by the name the list spells, one per line, and exit.
 *   --verbose     {flag}    Enable detailed logging, each line marked [VERBOSE:1] or [VERBOSE:2]. Also: VERBOSE=1 env var
 *   --backfill-highest {flag}  Fill each Error price with the highest bracketing price.
 *                           Use for conservative tax estimates (higher taxable income).
 *   --backfill-lowest  {flag}  Fill each Error price with the lowest bracketing price.
 *                           Use for budgeting to avoid over-estimating income.
 *   --help        {flag}    Show usage information
 *
 * Backfill Options:
 *   When price data is unavailable for certain rows (API errors, unsupported dates),
 *   the output will contain 'Error' values. The backfill options allow you
 *   to fill these gaps using neighboring prices for tax estimation purposes.
 *   The rows that hold no data (a "Total" row, a row with no date, the rows
 *   after the last date) get a blank price, which backfill leaves as it is,
 *   so they stay out of the grand total.
 *
 *   How it works:
 *   - Finds contiguous blocks of Error prices
 *   - Looks at the nearest valid price before the block and after it, past
 *     any row with no price
 *   - Fills with the higher (--backfill-highest) or lower (--backfill-lowest) of the two
 *   - If only one bracketing price exists (start/end of file), uses that price
 *   - Recalculates USD amounts and grand totals after backfilling
 *
 *   Use cases:
 *   - --backfill-highest: Conservative tax estimates (assumes higher price at time
 *     of receipt, resulting in higher reported taxable income)
 *   - --backfill-lowest: Budgeting (assumes lower price at time of receipt to avoid
 *     over-estimating income when planning)
 *
 *   Configuration:
 *   These options can also be set in config.json, your own settings, for persistent defaults:
 *     "BACKFILL_HIGHEST": true   // Enable by default, when no flag is typed
 *     "BACKFILL_LOWEST": true    // Enable by default, when no flag is typed
 *
 *   Note: the two flags typed together stop the run, as does one typed against
 *   the other's setting.
 *
 * Progress Bar:
 *   A progress bar is displayed by default during processing, showing:
 *   - Current row / total rows
 *   - Percentage complete
 *   - Estimated time remaining (ETA)
 *
 *   The progress bar is automatically disabled in:
 *   - Verbose mode (--verbose) - detailed logs shown instead
 *   - Test environments (NODE_ENV=test or VITEST)
 *
 * Examples, from the repo's top folder:
 *
 *   # Basic close-price fill (UTC)
 *   node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/filled.csv
 *
 *   # High price, dates in US Central time, with verbose logging
 *   node bin/end-user/crypto-price-filler.js --token=xtm --input=fetch-from-any-exchange/crypto-price-filler/input/input.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/prices.csv --mode=high --tz=America/Chicago --verbose
 *
 *   # Every time zone --tz takes
 *   node bin/end-user/crypto-price-filler.js --list-valid-timezones
 *
 *   # Backfill the Error prices with the highest bracketing price (conservative tax estimates)
 *   node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/filled.csv --backfill-highest
 *
 *   # Backfill the Error prices with the lowest bracketing price (budgeting)
 *   node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/filled.csv --backfill-lowest
 *
 *   # Show help
 *   node bin/end-user/crypto-price-filler.js --help
 *
 * Testing
 * -------
 *
 * Unit/Integration Tests (Vitest), in this folder:
 *   npm run test              # standard test run
 *   npm run test:strict       # includes import verification (recommended)
 *   npm run test:debug        # with the full verbose logs
 *
 *   All tests use mocks for APIs, cache, fallback, retry, etc.
 *
 *   IMPORTANT: Use `test:strict` to catch import errors.
 *   This ensures files will actually load into Node.js, preventing production breakage.
 *
 * Production-Style Test with Real Data, from the repo's top folder:
 *   node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/tests/mock-input.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/mock-filled.csv --verbose
 *
 *   Expected behavior:
 *   - Fetches real prices from configured sources (Moralis → GeckoTerminal for a token
 *     that trades in pools, then MEXC → CoinGecko → CoinPaprika, until the keys are
 *     ranked otherwise)
 *   - Fills $usd price, $usd amount, and grand total columns
 *   - A future or unreadable date gets 'Error', as a row no source priced does
 *   - If no price available → writes 'Error'
 *   - Verbose logs show every fetch attempt, parse step, price result
 *
 * Saving Test Logs, in this folder:
 *   npm run test:debug > test.log 2>&1
 *
 *   To view logs in HTML (requires `aha`: sudo apt install aha):
 *   aha --black -y 'body { font-size: 14px; }' < test.log > test.html && xdg-open test.html
 *
 *   Optional shell aliases for convenience:
 *     alias svtlog='npm run test:debug > test.log 2>&1'
 *     alias swtlog="aha --black -y 'body { font-size: 14px; }' < test.log > test.html && xdg-open test.html"
 *
 * TroubleShooting
 * ---------------
 *
 * - Ensure Node.js v24 or later is installed
 * - Ensure internet connectivity for API access
 * - Check that input CSV matches expected format exactly
 * - Use --verbose flag for detailed logs, the Sheets script's lines among them
 * - Check API status of Moralis, GeckoTerminal, MEXC, CoinGecko, CoinPaprika if fetches fail
 * - Review rate-limit handling in logs if many requests are made
 * - For unexpected errors, check stack traces in verbose output
 * - If CoinGecko answers 401, save its key again (npm run api-keys -- set coingecko,
 *   in the repo's top folder), and check its plan's limits
 *
 */

import fs from "fs";
import path from "path";
import os from "os";

import { parse as csvParse } from "csv-parse/sync";
import { createObjectCsvWriter } from "csv-writer";

import { getCryptoPriceAndSource, loadTokenConfig } from "./sources/price.js";
import { parseInputToUtcMs } from "./utils/date.js";
import { farApartDays, farApartWarning } from "./utils/far-apart-prices.js";
import {
  checkExchangeSettings,
  closeExchangeSources,
} from "./sources/exchange.js";
import { loadConfig } from "./config.js";
import { getProgressBar } from "./utils/progress.js";
import {
  backfillChoice,
  backfillPrices,
  takeBackfillSettings,
} from "./utils/backfill.js";
import { ADDED_COLUMNS, fillerColumns } from "./utils/columns.js";
import { logv } from "./utils/log.js";
import { fileURLToPath } from "url";
import { getApiKey, unlockProjectKeys } from "../../api-key-store/index.js";
import { KEY_MANAGER_COMMAND, ownFolder } from "../../lib/own-folder.js";
import { goOnWithoutCoinPaprika } from "./utils/coinpaprika-key.js";
import { printWarning } from "../../lib/terminal-colors.js";

import { DateTime } from "luxon";

import { parseCommandLine, takeOptionSettings } from "./commander.js";

/**
 * Parses the command line, whose check of `--token` reads the token list,
 * then reads the settings: the committed ones, with the owner's laid over
 * them, which it lays under the options not typed (`takeOptionSettings`,
 * `takeBackfillSettings`), and checks the any-time script's settings,
 * which the script reads only when it opens, at the first price. `--help`
 * and a mistake in an option end the run as commander ends it, before the
 * settings are read. A problem of the token list or of a settings file,
 * each checked against its JSON Schema, ends the run with exit code 1,
 * every problem printed as one error, as does a backfill flag typed
 * against the other's setting, or the two settings both true.
 *
 * @returns {{args: Object, config: Object}} The options and the settings
 */
function optionsAndSettings() {
  try {
    const command = parseCommandLine();
    const config = loadConfig();
    takeOptionSettings(command, config);
    takeBackfillSettings(command, config);
    checkExchangeSettings();
    return { args: command.opts(), config };
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

/*-
 *  A run ends with exit code 1 until its file is written, so one that
 *  stops early, as when the program reading its log stops reading and
 *  lib/closed-output.js ends it with the code set so far, never ends
 *  with the 0 of a file written.
 */
process.exitCode = 1;

const { args, config } = optionsAndSettings();

const token = args.token;
let inputFile = args.input;
const outputFile = args.output;
// Typed, or else the settings' PRICE_TARGET and TIME_ZONE (takeOptionSettings)
const mode = args.mode;
const tz = args.tz;
const verbose = args.verbose === true || process.env.VERBOSE === "1";
const { highest: backfillHighest, lowest: backfillLowest } = backfillChoice(
  args,
  config,
);

if (inputFile?.startsWith("~")) {
  inputFile = path.join(os.homedir(), inputFile.slice(1));
}

// No need for manual missing arg check — commander.requiredOption handles it
console.log(
  `Starting price filler for token: ${token}, mode: ${mode}, tz: ${tz}`,
);
console.log(`Input: ${inputFile}, Output: ${outputFile}`);
logv(verbose, 1, "Verbose mode ENABLED. Starting CLI logic");

if (args.replace !== true && fs.existsSync(outputFile)) {
  console.error(
    `${outputFile} exists already: type --replace to write over it`,
  );
  process.exit(1);
}

if (!fs.existsSync(inputFile)) {
  console.error(`Input file not found: ${inputFile}`);
  process.exit(1);
}
const csvContent = fs.readFileSync(inputFile, "utf8");
logv(
  verbose,
  1,
  `Read CSV content from input file, length: ${csvContent.length}`,
);
const records = csvParse(csvContent, {
  columns: true,
  skip_empty_lines: true,
  trim: true,
  delimiter: ",",
  quote: '"',
  relax_column_count: true,
});

if (records.length === 0) {
  console.error(`The input CSV has no rows below its header: ${inputFile}`);
  process.exit(1);
}
const headers = Object.keys(records[0]);
console.log(`Detected headers (${headers.length}): ${headers.join(", ")}`);

/*-
 *  The file's columns are checked before anything else is done with it:
 *  a file that lacks a column the settings' INPUT_COLUMNS name stops the
 *  run here, before a key is opened or a price asked for, with each
 *  column it lacks and where the README lists them (utils/columns.js).
 */
let inputColumns;
try {
  inputColumns = fillerColumns(inputFile, headers, config.INPUT_COLUMNS);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const { date: dateColName, amount: amountColName } = inputColumns;

// Add new columns if not already present
const priceColName = ADDED_COLUMNS.price;
const usdAmountColName = ADDED_COLUMNS.usdAmount;
const grandTotalColName = ADDED_COLUMNS.grandTotal;

if (!headers.includes(priceColName)) headers.push(priceColName);
if (!headers.includes(usdAmountColName)) headers.push(usdAmountColName);
if (!headers.includes(grandTotalColName)) headers.push(grandTotalColName);

const rows = records;
console.log(`Read ${rows.length} rows from input CSV.`);

logv(verbose, 1, "First 5 rows:");
rows
  .slice(0, 5)
  .forEach((row, i) =>
    logv(verbose, 1, `Row ${i + 1}: ${JSON.stringify(row)}`),
  );

console.log(`Using date column: "${dateColName}"`);
console.log(`Using amount column: "${amountColName}"`);

let lastValidDateIndex = -1;
for (let i = rows.length - 1; i >= 0; i--) {
  const dateStr = (rows[i][dateColName] ?? "").trim();
  logv(verbose, 2, `Checking row ${i + 1} date: "${dateStr}"`);

  if (dateStr && !dateStr.includes(",,,,") && !dateStr.includes("Total")) {
    const parsed = DateTime.fromFormat(dateStr, "yyyy-MM-dd HH:mm:ss");
    logv(
      verbose,
      2,
      `Date parse result for "${dateStr}": valid=${parsed.isValid}`,
    );
    if (parsed.isValid) {
      lastValidDateIndex = i;
      console.log(`Last valid date row: index ${i + 1} (${dateStr})`);
      break;
    }
  }
}

if (lastValidDateIndex === -1) printWarning("No valid date rows found");

const outputRows = [];

let grandTotalUsd = 0;

/** Each price a source gave a row, for the warning of prices far apart. */
const priced = [];

/**
 * A row's time, in UTC, written YYYY-MM-DD HH:mm:ss, as the warning of
 * prices far apart reads it: the row's date, read in `--tz`.
 *
 * @param {string} dateStr - The row's date, as its column holds it
 * @returns {string} The time in UTC
 */
function utcTimeOf(dateStr) {
  return new Date(parseInputToUtcMs(dateStr, tz))
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

/*-
 *  Open the CoinGecko, CoinPaprika and Moralis api keys, those saved,
 *  before pricing anything: with the password in API_KEYS_PASSWORD, or else
 *  one asked for, then each service is asked once whether it takes its key.
 */
try {
  await unlockProjectKeys({
    projectTop: fileURLToPath(new URL("../..", import.meta.url)),
    ownFolder: ownFolder(),
    command: KEY_MANAGER_COMMAND,
    services: ["coingecko", "coinpaprika", "moralis"],
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

/*-
 *  Without a CoinPaprika key, the any-time script asks CoinPaprika for no
 *  high or low: say so, and ask whether to go on without its prices
 *  (utils/coinpaprika-key.js).
 */
const goOn = await goOnWithoutCoinPaprika(
  {
    mode,
    coinpaprikaId: loadTokenConfig(token).coinpaprikaId,
    keySaved: getApiKey("coinpaprika") !== null,
  },
  { input: process.stdin, output: process.stderr },
);
if (!goOn) {
  console.error("Stopped before any price was asked for.");
  process.exit(1);
}

// Initialize progress bar (shows in non-verbose mode, disabled in tests)
const progressBar = getProgressBar(rows.length, verbose);
progressBar.start();

for (let i = 0; i < rows.length; i++) {
  const row = { ...rows[i] };
  const dateStr = (row[dateColName] ?? "").trim();

  if (
    i > lastValidDateIndex ||
    !dateStr ||
    dateStr.includes(",,,,") ||
    dateStr.includes("Total")
  ) {
    row[priceColName] = "";
    row[usdAmountColName] = "";
    row[grandTotalColName] = grandTotalUsd.toFixed(6);
    outputRows.push(row);
    progressBar.increment();
    continue;
  }

  const amountStr = (row[amountColName] ?? "").trim();
  let price = null;

  logv(verbose, 1, `Processing row ${i + 1}: "${dateStr}"`);

  try {
    const answer = await getCryptoPriceAndSource(
      token,
      dateStr,
      tz,
      mode,
      verbose,
    );
    price = answer.price;
    if (price !== null)
      priced.push({
        token,
        time: utcTimeOf(dateStr),
        price,
        source: answer.source,
        where: `row ${i + 1}`,
      });
    logv(verbose, 1, `Price fetched for row ${i + 1}: ${price}`);
  } catch (e) {
    logv(verbose, 1, `Error fetching price for row ${i + 1}: ${e.message}`);
    console.error(`Error fetching price for "${dateStr}": ${e.message}`);
  }

  row[priceColName] = price ?? "Error";

  if (price !== null && amountStr) {
    const amount = parseFloat(amountStr);
    if (!isNaN(amount)) {
      const usdAmount = amount * price;
      row[usdAmountColName] = usdAmount.toFixed(8);
      grandTotalUsd += usdAmount;
    } else {
      logv(verbose, 1, `Invalid amount in row ${i + 1}: "${amountStr}"`);
    }
  }

  row[grandTotalColName] = grandTotalUsd.toFixed(6);
  outputRows.push(row);

  // Update progress bar
  progressBar.increment();
}

// Stop progress bar
progressBar.stop();

// Close the worker that runs the Sheets script's price sources
await closeExchangeSources();

// Apply backfill if requested (backfillHighest takes precedence if both are set)
if (backfillHighest || backfillLowest) {
  const useHighest = backfillHighest; // backfillHighest takes precedence
  logv(verbose, 1, `Backfill mode: ${useHighest ? "highest" : "lowest"}`);
  backfillPrices(outputRows, {
    priceColName,
    amountColName,
    usdAmountColName,
    grandTotalColName,
    useHighest,
    verbose,
  });
}

logv(
  verbose,
  1,
  `Preparing to write output CSV with ${outputRows.length} rows`,
);

const csvWriter = createObjectCsvWriter({
  path: outputFile,
  header: headers.map((h) => ({ id: h, title: h })),
  fieldDelimiter: ",",
  quote: '"',
  escape: '"',
});

try {
  await csvWriter.writeRecords(outputRows);
} catch (error) {
  console.error(`Error: ${outputFile} could not be written: ${error.message}`);
  process.exit(1);
}
process.exitCode = 0;
console.log(`Output CSV written to ${outputFile}`);

/*-
 *  Last, so nothing scrolls it away: the warning of each UTC day on which
 *  the sources priced the token FAR_APART_PRICES_RATIO times its lowest
 *  price that day, or more (utils/far-apart-prices.js).
 */
const farApart = farApartWarning(
  farApartDays(priced, config.FAR_APART_PRICES_RATIO),
  { ratio: config.FAR_APART_PRICES_RATIO, name: "FAR_APART_PRICES_RATIO" },
);
if (farApart !== null) printWarning(farApart);
