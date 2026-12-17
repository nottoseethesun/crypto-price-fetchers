#!/usr/bin/env node
/**
 * The Node version of the current-price script,
 * crypto-price-fetchers/src/crypto-price-fetchers.gs and
 * crypto-price-fetchers-current.gs: a token's price and fully diluted
 * value (FDV) in USD, from DexTools, or from x1.ninja for X1, or from the
 * price services in the owner's order of priority for current values, for
 * Node programs and the command line.
 * @module bin/end-user/crypto-price-fetchers
 *
 * What: the same answers as the Sheets functions `getTokenCurrentPrice`,
 * `getTokenCurrentFDV`, `dexToolsGetTokenPrice`, `dexToolsGetTokenFDV` and
 * `getSeaCreatureSize`,
 * worked out by the same code, because this file runs the script's two
 * files themselves, unchanged, through the shared runner
 * (`apps-script-runner/`). The `.gs` file's header says what the functions
 * take and return: a number, 0 when there is no data, or a message for the
 * cell.
 *
 * How:
 *
 * - `openCryptoPriceFetchers` opens the script once and returns its
 *   functions as async calls, with the Sheets arguments, plus `close`. The
 *   keys passed to it go to the script, which reads them each time it
 *   sends a request: DexTools' and x1.ninja's as `DEXTOOLS_CONFIG.API_KEY`
 *   and `X1_CONFIG.API_KEY`, and CoinGecko's, with its type, Moralis's and
 *   CoinPaprika's in `CURRENT_CONFIG`, with the order of priority for
 *   current values, `currentPriority`, and the repo's token list,
 *   `supported-tokens.json`, which it always gets (`keyConfig`).
 * - The command line, `node bin/end-user/crypto-price-fetchers.js price <chain> <token>`
 *   or `fdv <chain> <token>`, with `--pool <address>` for a pool, prints the
 *   number, and `current-price` and `current-fdv`, with the same
 *   arguments, the ranked services' (`--help` gives the rest). A `price`
 *   or `fdv` run on x1 with no `--pool` is refused before anything is
 *   asked (`checkPoolForX1`). Before it asks for a value, it opens the keys
 *   the call sends, from the project's encrypted key file: x1.ninja's for
 *   x1, DexTools' for any other chain, and, for `current-price` and
 *   `current-fdv`, CoinGecko's, Moralis's and CoinPaprika's too
 *   (`api-key-store/`). It opens them
 *   with the password in `API_KEYS_PASSWORD`, which `bin/unlock-api-keys.sh`
 *   keeps for a terminal, or asks for the password. With no DexTools or
 *   x1.ninja key saved, the script sends the placeholder written in it,
 *   which is no key; with no CoinGecko or CoinPaprika key, it
 *   asks CoinGecko's public api and CoinPaprika's free server without one;
 *   and with no Moralis key, it does not ask Moralis.
 *   `npm run api-keys` saves the keys.
 * - `crypto-price-fetchers/config-example.json`, which git keeps, holds
 *   the shipped defaults of the fields of `DEXTOOLS_CONFIG` the script
 *   reads each time it is called, which `CONFIG_SCHEMAS` names, each with
 *   its kind of value. The user's `config.json`, at the same path in the
 *   folder of the user's own files (`lib/own-folder.js`), may set any of
 *   them, laid over the shipped defaults. The runner checks
 *   both files against the schemas before the script opens: the shipped
 *   defaults must set every field, and a missing config.json leaves them
 *   as they are. A field the script reads as it loads, to
 *   build its urls (`SUBSCRIPTION_PLAN`, `API_HOST` and `API_VERSION`, and
 *   `X1_CONFIG`'s two) or its spacing of requests
 *   (`MIN_SECONDS_BETWEEN_CALLS`), would keep the value written in the
 *   script, so the schema refuses it, as it refuses an api key, which is
 *   no setting.
 *
 * What differs from the sheet: it runs on this computer, where the runner
 * limits no call's time and counts no requests against a daily cap, though
 * getTokenCurrentPrice and getTokenCurrentFDV still start no service after
 * their 15 seconds (`CURRENT_CALL_BUDGET_MS`). The cache and the
 * time of the last call, which spaces calls out, last while the script is
 * open: one run of the command line. The sheet's menu and its Settings
 * dialog, which the build step adds from `src/crypto-price-fetchers-menu.gs`
 * and `src/crypto-price-fetchers-settings.gs`, are not here.
 *
 * A run stops, with exit code 1, while the clone holds a file of the
 * user's, naming it and the program that moves it, unless it asks for a
 * help (`leftInCloneStop`, `util/migration/files-left-in-clone.js`).
 *
 * Fit: in `bin/end-user/`, the folder of the programs an end user runs;
 * `crypto-price-fetchers/src/crypto-price-fetchers.gs` stays the one copy
 * of the logic, so a fix to it is a fix to both.
 */

import { fileURLToPath } from "node:url";
import { keyCommands, unlockProjectKeys } from "../../api-key-store/index.js";
import {
  CACHE_SECONDS_KIND,
  InvalidArgumentError,
  isEntryPoint,
  openScriptFunctions,
  runScriptCommandLine,
} from "../../apps-script-runner/index.js";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import {
  KEY_MANAGER_COMMAND,
  ownFolder,
  ownFolderFile,
} from "../../lib/own-folder.js";
import { readSupportedTokens } from "../../fetch-from-any-exchange/crypto-price-filler/supported-tokens.js";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import { leftInCloneStop } from "../../util/migration/files-left-in-clone.js";

/** The Sheets script this runs: its two files, the one whose header holds the help first. */
export const SHEETS_SCRIPT = [
  new URL(
    "../../crypto-price-fetchers/src/crypto-price-fetchers.gs",
    import.meta.url,
  ),
  new URL(
    "../../crypto-price-fetchers/src/crypto-price-fetchers-current.gs",
    import.meta.url,
  ),
];

/** The shipped defaults, which git keeps: every field `CONFIG_SCHEMAS` names. */
export const SHIPPED_CONFIG_FILE = fileURLToPath(
  new URL("../../crypto-price-fetchers/config-example.json", import.meta.url),
);

/**
 * The config file read when none is named, laid over the shipped
 * defaults: the user's own, in the folder of the user's own files
 * (`lib/own-folder.js`), worked out when it is asked for.
 *
 * @param {Object<string, string|undefined>} [env=process.env] - The variables to read
 * @returns {string} The file's full path
 */
export function defaultConfigFile(env = process.env) {
  return ownFolderFile("crypto-price-fetchers/config.json", env);
}

/** The project's top folder, which holds the key store's shipped settings. */
const PROJECT_TOP = fileURLToPath(new URL("../..", import.meta.url));

/** The script's Sheets functions. */
const FUNCTION_NAMES = [
  "dexToolsGetTokenPrice",
  "dexToolsGetTokenFDV",
  "getTokenCurrentPrice",
  "getTokenCurrentFDV",
  "getSeaCreatureSize",
];

/**
 * The libraries the script reads as globals: `ADDRESS_CHECKS`, the
 * address checks of `lib/address-styles.js`, which use the modules of
 * ethers 5 and `@solana/addresses`, with the canonical form of an address and the form
 * a request names it in. The runner hands the script the module's functions
 * themselves; the build compiles the module into a part of the built file
 * that declares the same global (`build/tools/apps-script-build/script-libraries.js`).
 */
export const SCRIPT_LIBRARIES = Object.freeze([
  Object.freeze({
    global: "ADDRESS_CHECKS",
    module: new URL("../../lib/address-styles.js", import.meta.url),
    names: Object.freeze([
      "isEvmAddress",
      "isSvmAddress",
      "canonicalAddress",
      "requestAddress",
    ]),
  }),
]);

/** The services whose keys `current-price` and `current-fdv` open off x1; on x1, all but DexTools', with x1.ninja's. */
const CURRENT_KEYED_SERVICES = Object.freeze([
  "dextools",
  "coingecko",
  "moralis",
  "coinpaprika",
]);

/**
 * The longest `DEXTOOLS_CONFIG.LOCK_WAIT_MS` may be.
 * A call that gets the script lock then waits out
 * `MIN_SECONDS_BETWEEN_CALLS` and sends its request, which 10
 * seconds are kept for.
 */
const LONGEST_LOCK_WAIT_MS = 20000;

/**
 * The JSON Schema of each config object `config-example.json` sets and
 * `config.json` may set, by its name
 * in the script: the fields the script reads each time it is called, each
 * of its kind of value, and no other.
 */
export const CONFIG_SCHEMAS = Object.freeze({
  DEXTOOLS_CONFIG: Object.freeze({
    type: "object",
    additionalProperties: false,
    properties: {
      CACHE_SECONDS: CACHE_SECONDS_KIND,
      LOCK_WAIT_MS: Object.freeze({
        type: "integer",
        minimum: 0,
        maximum: LONGEST_LOCK_WAIT_MS,
        description: `a whole number of milliseconds from 0 to ${LONGEST_LOCK_WAIT_MS}`,
      }),
    },
    description: "fields of DEXTOOLS_CONFIG",
  }),
});

/**
 * The config values that hand the script the keys given, with the order
 * of priority for current values among them, and the repo's token list,
 * read when this is called (`readSupportedTokens`).
 *
 * @param {Object<string, *>} keys - The keys, null or absent for none, as `unlockProjectKeys` gives them: `dextools`, `x1ninja`, `coingecko` with `coingeckoKeyType`, `moralis`, `coinpaprika`, and `currentPriority`
 * @returns {Object<string, Object>} The values: `DEXTOOLS_CONFIG.API_KEY` for DexTools, `X1_CONFIG.API_KEY` for x1.ninja, and `CURRENT_CONFIG`'s fields
 * @throws {Error} When the token list cannot be read, or its schema finds a problem in it
 */
function keyConfig(keys) {
  const config = {};
  if (typeof keys.dextools === "string")
    config.DEXTOOLS_CONFIG = { API_KEY: keys.dextools };
  if (typeof keys.x1ninja === "string")
    config.X1_CONFIG = { API_KEY: keys.x1ninja };
  const current = { SUPPORTED_TOKENS: readSupportedTokens().tokens };
  if (Array.isArray(keys.currentPriority))
    current.PRIORITY = [...keys.currentPriority];
  if (typeof keys.coingecko === "string") {
    current.COINGECKO_API_KEY = keys.coingecko;
    current.COINGECKO_API_KEY_TYPE = keys.coingeckoKeyType;
  }
  if (typeof keys.moralis === "string") current.MORALIS_API_KEY = keys.moralis;
  if (typeof keys.coinpaprika === "string")
    current.COINPAPRIKA_API_KEY = keys.coinpaprika;
  config.CURRENT_CONFIG = current;
  return config;
}

/**
 * What `npm run build apps-script` puts of this script in the one file it
 * gives for the sheet (`build/tools/apps-script-build/`): its two files,
 * the first one's header holding a help section, with the keys of the
 * services it asks, the order of priority for current values and the
 * token list set at the end of the built file as `keyConfig` sets them
 * here.
 */
export const APPS_SCRIPT_BUILD = Object.freeze({
  name: "crypto-price-fetchers",
  files: Object.freeze([
    Object.freeze({ path: fileURLToPath(SHEETS_SCRIPT[0]), help: true }),
    Object.freeze({ path: fileURLToPath(SHEETS_SCRIPT[1]) }),
  ]),
  services: Object.freeze([
    "dextools",
    "x1ninja",
    "coingecko",
    "moralis",
    "coinpaprika",
  ]),
  keyConfig,
  shippedConfigFile: SHIPPED_CONFIG_FILE,
  get defaultConfigFile() {
    return defaultConfigFile();
  },
  configSchemas: CONFIG_SCHEMAS,
  libraries: SCRIPT_LIBRARIES,
});

/**
 * Opens the script and returns its Sheets functions as async calls.
 *
 * @param {Object} [options] - How to open it (`openScriptFunctions`)
 * @param {Object<string, Object>} [options.config] - Values for the script's config objects, in place of the config file
 * @param {string} [options.configFile] - A config file in place of `crypto-price-fetchers/config.json`
 * @param {Object<string, *>} [options.apiKeys={}] - The keys the script sends, with the order of priority for current values, as `unlockProjectKeys` opens them (`keyConfig`); none when absent
 * @param {function(string, Object): Promise<Response>} [options.fetch] - Does the script's web requests, in place of Node's fetch
 * @param {?function({level: string, text: string}): void} [options.onLog] - Takes each line the script logs
 * @returns {Promise<{dexToolsGetTokenPrice: function(string, string, Array=, number=): Promise<number|string>, dexToolsGetTokenFDV: function(string, string, Array=, number=): Promise<number|string>, getTokenCurrentPrice: function(string, string, Array=, number=): Promise<number|string>, getTokenCurrentFDV: function(string, string, Array=, number=): Promise<number|string>, getSeaCreatureSize: function(number): Promise<string>, close: function(): Promise<void>}>} The functions, with the Sheets arguments
 */
export function openCryptoPriceFetchers(options = {}) {
  const { apiKeys = {}, ...rest } = options;
  return openScriptFunctions(SHEETS_SCRIPT, FUNCTION_NAMES, {
    ...rest,
    shippedConfigFile: SHIPPED_CONFIG_FILE,
    defaultConfigFile: defaultConfigFile(),
    configSchemas: CONFIG_SCHEMAS,
    configOverlay: keyConfig(apiKeys),
    libraries: SCRIPT_LIBRARIES,
  });
}

/**
 * What the help says of the keys, naming the commands that save them and
 * keep their password: a clone's, or an installed package's
 * (`keyCommands`).
 *
 * @returns {string} The text
 */
function keyHelp() {
  const keys = keyCommands(PROJECT_TOP, KEY_MANAGER_COMMAND);
  return `
Api keys:
  DexTools' key, for any chain but x1, and x1.ninja's, for x1, are kept
  encrypted in the project's api-keys.json (${keys.manage("")} saves them);
  current-price and current-fdv send CoinGecko's, Moralis's and
  CoinPaprika's too, in the order of priority for current values that
  ${keys.manage("rank")} saves. The command opens the keys it sends with
  the password in API_KEYS_PASSWORD, which ${keys.unlock} keeps for a
  terminal, or else asks for the password on stderr.`;
}

/** What each help says, before its examples, of the command npm installs. */
const INSTALLED_HELP = `
Installed from npm, the command is crypto-price-fetchers, typed in any
folder in place of node bin/end-user/crypto-price-fetchers.js, which the
examples run from the repo's top folder.`;

/** What the help says of the number printed, for the top command and each command. */
const RESULT_HELP = `
What it prints:
  The number the script would give a cell: the price, or the FDV, in USD.
  A 0 means that DexTools, or x1.ninja for x1, has no data for the token or
  pool, or refused the request with a status below 500 other than 429,
  or, for current-price and current-fdv, that no service asked had data:
  the script gives 0 then, so that a sheet's sums keep working. A refusal
  as one too many (429), a request that got no answer, a service that
  failed, or an answer that cannot be read gives the script's message
  instead, on stderr, with exit code 1; for current-price and
  current-fdv, a service that fails passes the call to the next, and
  the message comes when no service gave a number. --verbose shows the
  script's log, with what the service answered.`;

/** The examples of the top command's help: one of each common use. */
const EXAMPLES_HELP = `
Examples:
  HEX's price on PulseChain, from the first service in the order of
  priority for current values that has one:
    $ node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  HEX's fully diluted value on Ethereum, from the same services:
    $ node bin/end-user/crypto-price-fetchers.js current-fdv ether 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  Bitcoin's price, by its symbol in supported-tokens.json:
    $ node bin/end-user/crypto-price-fetchers.js current-price bitcoin btc
  The sea creature size of a holding of 0.05% of a token's fully diluted total:
    $ node bin/end-user/crypto-price-fetchers.js sea-creature-size 0.0005
  HEX's price on Ethereum, from the pools DexTools picks:
    $ node bin/end-user/crypto-price-fetchers.js price ether 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  Wrapped XNT's price on X1, in its pool with USDC.X, which x1 needs:
    $ node bin/end-user/crypto-price-fetchers.js price x1 So11111111111111111111111111111111111111112 --pool CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR`;

/** The examples of each command's own help, by its name. */
const COMMAND_EXAMPLES_HELP = Object.freeze({
  price: `
Examples:
  HEX's price on Ethereum, from the pools DexTools picks:
    $ node bin/end-user/crypto-price-fetchers.js price ether 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  HEX's price on Ethereum, in one of its pools:
    $ node bin/end-user/crypto-price-fetchers.js price ether 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39 --pool 0x69D91B94f0AaF8e8A2586909fA77A5c2c89818d5
  Wrapped XNT's price on X1, in its pool with USDC.X, which x1 needs:
    $ node bin/end-user/crypto-price-fetchers.js price x1 So11111111111111111111111111111111111111112 --pool CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR`,
  fdv: `
Examples:
  HEX's fully diluted value on PulseChain:
    $ node bin/end-user/crypto-price-fetchers.js fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  The same, with the script's log on stderr, to see what DexTools answered:
    $ node bin/end-user/crypto-price-fetchers.js --verbose fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39`,
  "current-price": `
Examples:
  HEX's price on PulseChain, from the first service in the order of
  priority for current values that has one:
    $ node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  Bitcoin's price, by its symbol in supported-tokens.json, from CoinGecko
  or CoinPaprika, which price a symbol by its id:
    $ node bin/end-user/crypto-price-fetchers.js current-price bitcoin btc
  Wrapped XNT's price on X1, from x1.ninja first, in its pool with USDC.X:
    $ node bin/end-user/crypto-price-fetchers.js current-price x1 So11111111111111111111111111111111111111112 --pool CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR`,
  "current-fdv": `
Examples:
  HEX's fully diluted value on PulseChain, from the first service in the
  order of priority for current values that has one:
    $ node bin/end-user/crypto-price-fetchers.js current-fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
  The same, with the script's log on stderr, to see each service asked:
    $ node bin/end-user/crypto-price-fetchers.js --verbose current-fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39`,
});

/**
 * Checks that an argument is not empty.
 *
 * @param {string} value - The argument
 * @returns {string} The argument
 * @throws {InvalidArgumentError} When it is empty
 */
function notEmpty(value) {
  if (value.trim() === "") throw new InvalidArgumentError("It is empty.");
  return value;
}

/** What the help of `sea-creature-size` says after its argument. */
const SEA_CREATURE_HELP = `
It prints the size, such as 🐬 Dabbing Dolphin, on stdout, with exit code
0. It opens no key and asks no service.

Examples:
  The sea creature size of a holding of 0.05% of a token's fully diluted total:
    $ node bin/end-user/crypto-price-fetchers.js sea-creature-size 0.0005`;

/**
 * Reads the fraction `sea-creature-size` takes.
 *
 * @param {string} value - The argument
 * @returns {number} The fraction
 * @throws {InvalidArgumentError} When it is no number
 */
function fractionArgument(value) {
  const fraction = Number(value);
  if (value.trim() === "" || Number.isNaN(fraction))
    throw new InvalidArgumentError("It is not a number.");
  return fraction;
}

/**
 * The pool argument as the script takes it from a Sheets cell range:
 * `[[pool, 0]]`, or none.
 *
 * @param {string|undefined} pool - The pool's address, or undefined
 * @returns {Array<Array<(string|number)>>} The pool cells
 */
function poolCells(pool) {
  return pool === undefined ? [] : [[pool, 0]];
}

/**
 * Describes the command line: its five commands, `price`, `fdv`,
 * `current-price`, `current-fdv` and `sea-creature-size`.
 *
 * @param {import('commander').Command} program - The program, with the shared options
 * @param {function(string, Array, import('commander').Command): Promise<void>} runCall - Runs a script function and prints what it returned
 * @returns {void}
 */
function describeCommandLine(program, runCall) {
  program
    .name("crypto-price-fetchers")
    .description(
      "A token's price or fully diluted value (FDV) in USD, from DexTools, or from x1.ninja for X1, or from the services in the order of priority for current values, or a holding's sea creature size, " +
        "worked out by crypto-price-fetchers.gs and crypto-price-fetchers-current.gs run under Node.",
    )
    .addHelpText("after", keyHelp())
    .addHelpText("after", RESULT_HELP)
    .addHelpText("after", INSTALLED_HELP)
    .addHelpText("after", EXAMPLES_HELP);
  const commands = [
    [
      "price",
      "dexToolsGetTokenPrice",
      "the token's price in USD",
      "a pool, whose price is given, whatever token is named; required for x1",
    ],
    [
      "fdv",
      "dexToolsGetTokenFDV",
      "the token's fully diluted value in USD",
      "the pool to read; required for x1, unused elsewhere",
    ],
  ];
  for (const [commandName, functionName, description, poolHelp] of commands) {
    program
      .command(commandName)
      .description(description)
      .argument(
        "<chain>",
        "the chain's DexTools slug, such as ether, pulse or bsc; or x1",
        notEmpty,
      )
      .argument("<token>", "the token's address", notEmpty)
      .option("-p, --pool <address>", poolHelp, notEmpty)
      .addHelpText("after", RESULT_HELP)
      .addHelpText("after", INSTALLED_HELP)
      .addHelpText("after", COMMAND_EXAMPLES_HELP[commandName])
      .hook("preAction", (command) => checkPoolForX1(command))
      .action((chain, token, options, command) =>
        runCall(functionName, [chain, token, poolCells(options.pool)], command),
      );
  }
  const currentCommands = [
    ["current-price", "getTokenCurrentPrice", "the token's price in USD"],
    [
      "current-fdv",
      "getTokenCurrentFDV",
      "the token's fully diluted value in USD",
    ],
  ];
  for (const [commandName, functionName, value] of currentCommands) {
    program
      .command(commandName)
      .description(
        `${value}, from the first service, in the order of priority for current values, that has it: DexTools, DEX Screener, CoinGecko, Moralis, then CoinPaprika, as shipped; on x1, x1.ninja first, for the pool`,
      )
      .argument(
        "<chain>",
        "the chain's DexTools slug, such as ether, pulse, bsc or solana; or x1; unread for a token named by a symbol whose entry gives its address",
        notEmpty,
      )
      .argument(
        "<token>",
        "the token's EVM or SVM address, or the symbol of a token in supported-tokens.json, such as btc",
        notEmpty,
      )
      .option(
        "-p, --pool <address>",
        "a pool: DEX Screener reads it, DexTools too for a price, and x1.ninja, which needs it on x1",
        notEmpty,
      )
      .addHelpText("after", RESULT_HELP)
      .addHelpText("after", INSTALLED_HELP)
      .addHelpText("after", COMMAND_EXAMPLES_HELP[commandName])
      .action((chain, token, options, command) =>
        runCall(functionName, [chain, token, poolCells(options.pool)], command),
      );
  }
  program
    .command("sea-creature-size")
    .description(
      "the sea creature size of a holding, from the share of a token's fully diluted total that it is",
    )
    .argument(
      "<fraction>",
      "the holding as a fraction of the token's fully diluted total, such as 0.0005 for 0.05%",
      fractionArgument,
    )
    .addHelpText("after", INSTALLED_HELP)
    .addHelpText("after", SEA_CREATURE_HELP)
    .action((fraction, options, command) =>
      runCall("getSeaCreatureSize", [fraction], command),
    );
}

/**
 * Refuses a run on x1 with no `--pool`, before anything is asked: x1.ninja
 * answers only for a pool, so the script would ask it for the token's mint
 * as one, and give its 0. The chain is x1 in any letter case, as the
 * script reads it.
 *
 * @param {import('commander').Command} command - The command about to run
 * @throws {import('commander').CommanderError} With exit code 1, on x1 with no pool
 */
function checkPoolForX1(command) {
  const [chain] = command.processedArgs;
  if (chain.toLowerCase() === "x1" && command.opts().pool === undefined)
    command.error(
      "error: option '-p, --pool <address>' is needed for x1, since x1.ninja answers only for a pool",
    );
}

/**
 * Opens the keys a call sends: x1.ninja's for x1, DexTools' for any other
 * chain, and, for getTokenCurrentPrice and getTokenCurrentFDV,
 * CoinGecko's, Moralis's and CoinPaprika's, with DexTools' on any chain
 * but x1, where the script does not ask DexTools, and x1.ninja's on x1; and
 * gives the config values that hand them to the script.
 *
 * @param {Object} deps - What a test replaces (`runCommandLine`)
 * @param {{name: string, args: Array, io: {stderr: {write: function(string): void}}}} call - The script function, its arguments, the chain first, and where messages go
 * @returns {Promise<{config: Object<string, Object>}>} The config values: none for getSeaCreatureSize; else a field for each key saved, the order of priority for current values, and always `CURRENT_CONFIG`'s token list
 * @throws {Error} With `keyRefused` set, when the key cannot be opened or its service refuses it
 */
async function openCallKey(deps, { name, args, io }) {
  if (name === "getSeaCreatureSize") return { config: {} };
  const onX1 = String(args[0]).toLowerCase() === "x1";
  const current =
    name === "getTokenCurrentPrice" || name === "getTokenCurrentFDV";
  const keys = await unlockProjectKeys({
    projectTop: PROJECT_TOP,
    ownFolder: ownFolder(),
    command: KEY_MANAGER_COMMAND,
    services: current
      ? [
          ...CURRENT_KEYED_SERVICES.filter(
            (service) => !onX1 || service !== "dextools",
          ),
          ...(onX1 ? ["x1ninja"] : []),
        ]
      : [onX1 ? "x1ninja" : "dextools"],
    env: deps.env,
    ask: deps.ask,
    say: (line) => io.stderr.write(`${line}\n`),
    checkOptions: { fetch: deps.fetch, sleep: deps.sleep },
  });
  return { config: keyConfig(keys) };
}

/**
 * Runs the command line.
 *
 * @param {string[]} argv - The arguments, shaped as `process.argv`
 * @param {Object} [deps] - What a test replaces: `fetch`, `stdout`, `stderr` (`runScriptCommandLine`)
 * @param {Object<string, string>} [deps.env] - The environment, for `API_KEYS_PASSWORD` and `API_KEYS_FILE_PATH`
 * @param {function(string): Promise<string>} [deps.ask] - Answers the password prompt, in place of the terminal
 * @param {function(number): Promise<void>} [deps.sleep] - Waits between the DexTools key check's requests
 * @returns {Promise<number>} The exit code
 */
export function runCommandLine(argv, deps = {}) {
  return runScriptCommandLine(
    {
      argv,
      scriptPath: SHEETS_SCRIPT,
      shippedConfigFile: SHIPPED_CONFIG_FILE,
      defaultConfigFile: defaultConfigFile(),
      configSchemas: CONFIG_SCHEMAS,
      describe: describeCommandLine,
      apiKeys: (call) => openCallKey(deps, call),
      textAnswers: ["getSeaCreatureSize"],
      libraries: SCRIPT_LIBRARIES,
    },
    deps,
  );
}

if (isEntryPoint(import.meta.url)) {
  endQuietlyWhenOutputCloses();
  const left = leftInCloneStop(
    process.argv,
    PROJECT_TOP,
    CLONE_FILES,
    ownFolder(),
  );
  if (left === null) {
    process.exitCode = await runCommandLine(process.argv);
  } else {
    process.stderr.write(`Error: ${left}\n`);
    process.exitCode = 1;
  }
}
