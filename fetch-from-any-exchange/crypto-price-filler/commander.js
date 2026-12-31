/**
 * crypto-price-filler's command line, declared with commander: its
 * options, each checked as it is parsed, and its help.
 * @module commander
 *
 * `setupCommander` builds the command anew for each parse, so a test can
 * parse several argument lists. A mistake in an option names the option,
 * on stderr, and stops the run, with exit code 1, before any price is asked
 * for: a token supported-tokens.json does not list (the message lists the
 * ones it does), a mode other than high, low or close, or a time zone not
 * named in full. `--list-valid-timezones` prints every zone `--tz` takes,
 * each by the name Node's list of time zones spells, and exits, as
 * `--help` does. No option takes a default here, since the settings are
 * read after the parse, so that `--help` answers whatever they hold. The
 * two backfill flags conflict, so commander refuses them typed together,
 * and `takeBackfillSettings`, in `utils/backfill.js`, then lays their two
 * settings under them and refuses a flag typed against the other's
 * setting. `takeOptionSettings` lays the settings' PRICE_TARGET and
 * TIME_ZONE under `--mode` and `--tz`. `--output` is required, as
 * `--token` and `--input` are, and every path is read from the folder the
 * tool runs in; `--replace` lets a run write over a file already at
 * `--output`, which `index.js` refuses without it, before it reads the
 * input, as the Summ price filler does. The help names the commands that save the api keys and
 * keep their password, a clone's or an installed package's
 * (`keyCommands`). `parseCommandLine` parses the process's arguments.
 */

import { fileURLToPath } from "url";
import { Command, InvalidArgumentError, Option } from "commander";
import { PRICE_TARGETS, ownSettingsFile } from "./config.js";
import { canonicalTimeZone, validTimeZones } from "../../lib/time-zone.js";
import { readSupportedTokens } from "./supported-tokens.js";
import { keyCommands } from "../../api-key-store/index.js";
import { fileToWriteArgument } from "../../lib/file-to-write.js";
import { KEY_MANAGER_COMMAND } from "../../lib/own-folder.js";

/**
 * Accepts a time zone named in full, such as America/Chicago, or UTC, in
 * any letter case, and refuses anything else, an abbreviation such as CDT
 * included, pointing to --list-valid-timezones.
 *
 * @param {string} value - The option's value
 * @returns {string} The zone, as the list of valid zones spells it
 * @throws {InvalidArgumentError} When it is not a valid zone
 */
export function parseTimeZone(value) {
  const zone = canonicalTimeZone(value);
  if (zone !== null) return zone;
  throw new InvalidArgumentError(
    `not a valid time zone: ${value}. Name it in full, such as America/Chicago, or UTC. ` +
      "Run with --list-valid-timezones to see every zone it takes.",
  );
}

/**
 * The options whose defaults are settings, each with the setting and how
 * the setting's value becomes the option's: PRICE_TARGET; and TIME_ZONE,
 * as the list of valid zones spells it.
 */
const OPTION_SETTINGS = Object.freeze([
  ["mode", "PRICE_TARGET", priceTarget],
  ["tz", "TIME_ZONE", parseTimeZone],
]);

/**
 * Loads the supported token symbols from supported-tokens.json.
 * @returns {Object} The tokens object keyed by lowercase symbol
 */
function loadSupportedTokens() {
  return readSupportedTokens().tokens ?? {};
}

/**
 * Checks a token's symbol, as commander parses it.
 *
 * @param {string} value - The symbol typed, in any case
 * @returns {string} The symbol, in lower case
 * @throws {InvalidArgumentError} When supported-tokens.json does not list it, naming the ones it does
 */
export function tokenSymbol(value) {
  const symbol = value.toLowerCase();
  const tokens = loadSupportedTokens();
  if (Object.hasOwn(tokens, symbol)) return symbol;
  const supported = Object.entries(tokens)
    .map(([sym, cfg]) => `  ${sym}\t${cfg.name}`)
    .join("\n");
  throw new InvalidArgumentError(
    `Unknown token symbol "${value}".\n\nSupported tokens:\n${supported}\n\n` +
      "To add a new token, edit supported-tokens.json. See --help for details.",
  );
}

/**
 * Checks the price a row takes from its candle, as commander parses it.
 *
 * @param {string} value - The price typed, in any case
 * @returns {string} high, low or close
 * @throws {InvalidArgumentError} When it is none of them
 */
export function priceTarget(value) {
  const target = value.toLowerCase();
  if (PRICE_TARGETS.includes(target)) return target;
  throw new InvalidArgumentError("Give high, low or close.");
}

/**
 * Builds the command line.
 *
 * @returns {import('commander').Command} The command
 */
export function setupCommander() {
  const keys = keyCommands(
    fileURLToPath(new URL("../..", import.meta.url)),
    KEY_MANAGER_COMMAND,
  );
  const saveKeys =
    keys.where === null
      ? keys.manage("")
      : `${keys.manage("")}, in the repo's top folder`;
  const command = new Command()
    .name("crypto-price-filler")
    .description(
      "Fill a CSV file's USD price columns with a token's price at each row's time: " +
        "from the pools a pool token trades in (Moralis and GeckoTerminal), " +
        "and from MEXC, CoinGecko and CoinPaprika",
    )
    .version("1.0.0", "-v, --version", "output the version number")
    .allowExcessArguments(false)

    // Required options
    .requiredOption(
      "--token <symbol>",
      "Crypto token symbol (required), e.g. grc, xtm or btc",
      tokenSymbol,
    )
    .requiredOption(
      "--input <path>",
      "Path to input CSV file (required), with a column of dates written yyyy-MM-dd HH:mm:ss and read in --tz, " +
        'the first whose name holds "date", in any letter case, and "UTC", or else the first whose name holds "date", ' +
        'and a column of amounts, the first whose name holds "amount"',
    )
    .requiredOption(
      "--output <path>",
      "Path to output CSV file (required), in a folder that exists",
      fileToWriteArgument,
    )
    .option("--replace", "Write over a file already at --output")

    // Optional options, whose defaults are settings (takeOptionSettings)
    .option(
      "--mode <mode>",
      "Price target to fetch: high, low, or close; the settings' PRICE_TARGET when not given",
      priceTarget,
    )
    .option(
      "--tz <zone>",
      "Time zone the input dates are in, named in full (e.g. America/Chicago, " +
        "or a current name such as Asia/Kolkata for a zone Node's list of time zones spells Asia/Calcutta) or UTC; " +
        "each row gets the offset the zone had then, daylight saving included. " +
        "Abbreviations such as CDT are refused. The settings' TIME_ZONE when not given",
      parseTimeZone,
    )
    .option(
      "--list-valid-timezones",
      "Print every zone --tz takes, by the name the list spells, one per line, and exit",
    )
    .option(
      "--verbose",
      "Enable detailed logging during processing; VERBOSE=1 in the environment does the same",
    )
    .addOption(
      new Option(
        "--backfill-highest",
        "Fill each Error price with the highest bracketing price (conservative tax estimates); config.json's BACKFILL_HIGHEST when not given",
      ).conflicts("backfillLowest"),
    )
    .addOption(
      new Option(
        "--backfill-lowest",
        "Fill each Error price with the lowest bracketing price (budgeting: avoid over-estimating income); config.json's BACKFILL_LOWEST when not given",
      ).conflicts("backfillHighest"),
    )

    // Custom help formatting
    .addHelpText(
      "after",
      `
The examples run from the repo's top folder, with the files you give the
tool in its input/ folder, fetch-from-any-exchange/crypto-price-filler/input/,
and the files it writes in its output/csv/ folder, where git keeps nothing
but the folders. Installed from npm, the command is crypto-price-filler,
typed in any folder in place of node bin/end-user/crypto-price-filler.js,
and each path is read from that folder.

Settings and tokens:
  config.json, in the folder of your own files, crypto-price-fetchers/
  in ~/.config or in the folder XDG_CONFIG_HOME names, at
  fetch-from-any-exchange/crypto-price-filler/, laid over the committed
  config-example.json at that path in the repo, holds BACKFILL_HIGHEST
  and BACKFILL_LOWEST, the backfill a run makes when no --backfill flag is
  typed, GECKOTERMINAL_TOP_POOLS_CONSIDERED, how many of the pools
  GeckoTerminal lists for a pool token are asked, deepest first, for a
  row's candle, and GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES, the most
  minutes from a row's minute that the candles nearest it, before and
  after, may open, whose closes' mean prices the close of a row no source
  priced, and FAR_APART_PRICES_RATIO, how many times its lowest price of
  a UTC day the token's highest that day may be, at the least, for the
  run to warn of the two once the file is written. A --backfill flag
  typed against the other's setting, the two flags typed together, or
  the two settings both true stop the run.
  INPUT_COLUMNS names the two columns the input file needs, each by the
  text its name holds: a file that lacks one stops the run before a price
  is asked for, with the columns it lacks, and the repo's README.md lists
  them under "Usage of crypto-price-filler.js".
  supported-tokens.json, in crypto-price-filler's folder in the repo,
  lists each symbol --token takes; a token is added there.

Api keys:
  The tool sends a Moralis api key, a CoinGecko api key, a Demo key or a
  paid plan's, and a CoinPaprika api key when each is saved
  (${saveKeys}). It opens them with the password in API_KEYS_PASSWORD, which
  ${keys.unlock} keeps for a terminal, or else asks for
  the password on stderr. Without a Moralis key it does not ask
  Moralis; without the others it asks CoinGecko and
  CoinPaprika without one. Without a CoinPaprika key, CoinPaprika gives no
  high or low, so a run with --mode high or --mode low, for a token
  with a CoinPaprika id, says so and asks whether to go on without its
  prices: y goes on; Enter, n or an input that ends stops the run, with
  exit code 1, before any price is asked for.

Examples:
  Basic usage:
    $ node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv

  Full options:
    $ node bin/end-user/crypto-price-filler.js --token=xtm --input=fetch-from-any-exchange/crypto-price-filler/input/input.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/prices.csv --mode=high --tz=America/Chicago --verbose

  Backfill the Error prices (conservative tax estimates - use higher bracketing price):
    $ node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest

  Backfill the Error prices (budgeting - use lower bracketing price):
    $ node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-lowest

  Price the rows again, writing over the file the last run wrote:
    $ node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --replace

  Show help:
    $ node bin/end-user/crypto-price-filler.js --help

Exit codes:
  0  the output file was written; a row no service priced gets Error in
     its $usd price, unless a --backfill flag or config.json filled it,
     and a warning on stderr names each UTC day whose prices lie
     FAR_APART_PRICES_RATIO times apart or more
  1  it was not: a file of yours is still in the clone's folders, an
     option was wrong or missing, a word it does not take
     was given, the file at --output exists and --replace was not typed,
     the input file was not found, has no rows, or lacks its
     column of dates or of amounts, the api keys could not be opened, the
     run was not to go on
     without CoinPaprika's prices, a step failed, or the program reading
     the log stopped reading before the file was written
`,
    )

    // Make --help more visible
    .helpOption("-h, --help", "display help for command");

  // --list-valid-timezones works on its own, as --help does: it prints the
  // list while the options are parsed, before the required ones are checked.
  command.on("option:list-valid-timezones", () => {
    console.log(validTimeZones().join("\n"));
    process.exit(0);
  });

  return command;
}

/**
 * Parses the process's arguments with the command line. `--help` and
 * `--list-valid-timezones` print and exit with 0; a mistake prints its
 * message and exits with 1.
 *
 * @param {string[]} [argv=process.argv] - The arguments, as process.argv holds them
 * @returns {import('commander').Command} The command, parsed, whose `opts()` gives the options typed, such as { token: 'grc', input: '...' }, under which `takeOptionSettings` lays the settings of those not typed
 */
export function parseCommandLine(argv = process.argv) {
  return setupCommander().parse(argv);
}

/**
 * Reads a setting as the option it lies under reads a typed value, and,
 * when the value is refused, says which setting it is and where it is
 * set, which the check's own words, written to follow an option's name,
 * leave out.
 *
 * @param {string} setting - The setting's name, such as 'PRICE_TARGET'
 * @param {*} value - Its value, from the settings
 * @param {function(*): *} read - The option's check of a value
 * @returns {*} The value, as the option takes it
 * @throws {InvalidArgumentError} When the check refuses the value, naming the setting, its value and its files
 */
function readSetting(setting, value, read) {
  try {
    return read(value);
  } catch (error) {
    /*-
     *  The error is known by its code, as commander itself knows it,
     *  never by its class, so a check from the repo's shared helpers,
     *  whose commander may be another copy than this tool's, is known too.
     */
    if (error.code !== "commander.invalidArgument") throw error;
    throw new InvalidArgumentError(
      `The setting ${setting}, ${JSON.stringify(value)}, from ${ownSettingsFile()} or else crypto-price-filler's config-example.json, is invalid. ${error.message}`,
    );
  }
}

/**
 * Lays the settings under the options not typed: the settings'
 * PRICE_TARGET under `--mode` and TIME_ZONE under `--tz`, each checked as
 * the same value typed is checked.
 *
 * @param {import('commander').Command} command - The parsed command
 * @param {Object} config - The settings (`loadConfig`)
 * @returns {void}
 * @throws {InvalidArgumentError} When a setting's value is refused as the same value typed is, naming the setting and its files (`readSetting`)
 */
export function takeOptionSettings(command, config) {
  for (const [option, setting, read] of OPTION_SETTINGS) {
    if (command.getOptionValueSource(option) !== undefined) continue;
    const value = readSetting(setting, config[setting], read);
    command.setOptionValueWithSource(option, value, "default");
  }
}
