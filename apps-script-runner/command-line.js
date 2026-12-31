/**
 * What the command lines of the Node versions of the Sheets scripts share.
 * @module apps-script-runner/command-line
 *
 * What: each Node version of a Sheets script is also a command line that
 * calls one of the script's functions and prints what it returned. This
 * module holds the part they share, so it is written once:
 *
 * - `runScriptCommandLine` builds the program with commander, with the
 *   options every Node version has, `--config` and `--verbose`; lets the
 *   Node version add its own arguments or commands; parses the arguments;
 *   has the Node version open the api keys the call sends, handed to the
 *   script as config values or Script Properties, only once the arguments
 *   are parsed, so that `--help` never asks for a password; runs the call;
 *   and returns the exit code. A number the script returns
 *   is printed on stdout, with exit code 0, and so is the text a function
 *   of `textAnswers` returns. Anything else it returns, such
 *   as the message a cell would show, goes to stderr with exit code 1, and
 *   so does a call that fails. Help goes to stdout with exit code 0, and a
 *   mistake in the arguments to stderr with exit code 1. With
 *   `--verbose`, each line the script logs goes to stderr, marked with its
 *   level, and a line of the level warn, which the script's `console.warn`
 *   logs, shows at a terminal in the colors of a warning (`printWarning`,
 *   `lib/terminal-colors.js`).
 * - `isEntryPoint` tells whether a module is the file node was started
 *   with, so a Node version runs its command line then, and only declares
 *   its functions when another program imports it.
 *
 * How: commander's `exitOverride` and `configureOutput` keep the parse in
 * the process and its output on the streams given, so a test runs a
 * command line as a function call. The program is built afresh for each
 * run. The config file's values are laid over the Node version's shipped
 * defaults, its `config-example.json` (`readLaidConfig`). The config file
 * is the default one unless `--config` names another; the default may be
 * missing, and then the script runs on the shipped defaults, but a file
 * named on purpose must exist.
 *
 * Fit: the Node versions of the Sheets scripts call these from their own
 * `runCommandLine`.
 */

import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { Command, CommanderError } from "commander";
import { fileToReadArgument } from "../lib/file-to-read.js";
import { messageOf } from "../lib/message-of.js";
import { printWarning } from "../lib/terminal-colors.js";
import { layConfig, readLaidConfig } from "./config-file.js";
import { openAppsScript } from "./run-apps-script.js";

/**
 * Prints a line the script logged, with `--verbose`, on stderr, marked
 * with its level: a line of the level warn, which the script's
 * `console.warn` logs, through `printWarning`, so it shows at a terminal
 * in the colors of a warning, and any other plain.
 *
 * @param {{level: string, text: string}} line - The line
 * @param {{write: function(string): *, isTTY?: boolean}} stderr - Where it goes
 * @returns {void}
 */
function printScriptLine({ level, text }, stderr) {
  const line = `${level}: ${text}`;
  if (level === "warn") printWarning(line, stderr);
  else stderr.write(`${line}\n`);
}

/** What the help says about exit codes. */
const EXIT_CODES_HELP = `
Exit codes:
  0  the script returned a number, or the text that is a command's
     answer, printed on stdout
  1  the script returned something else, such as a message, printed on
     stderr; or the call failed; or the arguments were wrong`;

/**
 * Opens the script, calls one of its functions, prints what it returned,
 * and closes the script.
 *
 * @param {Object} call - The call
 * @param {string|URL|Array<string|URL>} call.scriptPath - The `.gs` file, or a script's files in the order they are loaded
 * @param {string} call.name - The script function's name
 * @param {Array} call.args - Its arguments
 * @param {Command} call.command - The parsed command, for `--config` and `--verbose`
 * @param {string} call.shippedConfigFile - The Node version's shipped defaults, which the config file's values are laid over (`runScriptCommandLine`)
 * @param {Object<string, Object>|undefined} call.configSchemas - Each config object's JSON Schema, which both files are checked against (`runScriptCommandLine`)
 * @param {function|undefined} call.fetch - The fetch to do the script's requests, or undefined for Node's own
 * @param {function(Object): Promise<{config: (Object|undefined), scriptProperties: (Object|undefined)}>} call.apiKeys - Opens the api keys the call sends (`runScriptCommandLine`)
 * @param {string[]} call.textAnswers - The script functions whose answer is text, printed on stdout as a number is
 * @param {Array<Object>|undefined} call.libraries - The libraries the script reads as globals (`openAppsScript`)
 * @param {{stdout: {write: function}, stderr: {write: function}}} call.io - Where output goes
 * @returns {Promise<number>} The exit code
 */
async function printCall({
  scriptPath,
  name,
  args,
  command,
  shippedConfigFile,
  configSchemas,
  fetch,
  apiKeys,
  textAnswers,
  libraries,
  io,
}) {
  const options = command.optsWithGlobals();
  const required =
    command.getOptionValueSourceWithGlobals("config") !== "default";
  const config = readLaidConfig(shippedConfigFile, options.config, {
    required,
    schemas: configSchemas,
  });
  const keys = await apiKeys({ name, args, io });
  const script = await openAppsScript(scriptPath, {
    config: layConfig(config, keys.config ?? {}),
    fetch,
    onLog:
      options.verbose === true
        ? (line) => printScriptLine(line, io.stderr)
        : null,
    scriptProperties: keys.scriptProperties ?? {},
    libraries,
  });
  try {
    const value = await script.call(name, ...args);
    if (
      typeof value === "number" ||
      (typeof value === "string" && textAnswers.includes(name))
    ) {
      io.stdout.write(`${value}\n`);
      return 0;
    }
    io.stderr.write(`${String(value)}\n`);
    return 1;
  } finally {
    await script.close();
  }
}

/**
 * Runs the command line of a Node version of a Sheets script, in process.
 *
 * @param {Object} spec - The command line
 * @param {string[]} spec.argv - The arguments, shaped as `process.argv`: node, the file, then the arguments
 * @param {string|URL|Array<string|URL>} spec.scriptPath - The `.gs` file, or a script's files in the order they are loaded
 * @param {string} spec.shippedConfigFile - The Node version's shipped defaults, its `config-example.json`, which sets every field the schemas name, and which the config file's values are laid over
 * @param {string} spec.defaultConfigFile - The config file used when `--config` names none
 * @param {Object<string, Object>} [spec.configSchemas] - Each of the script's config objects' JSON Schema, by its name, which both files are checked against before the script opens
 * @param {function(Command, function(string, Array, Command): Promise<void>): void} spec.describe - Gives the program its name, description, arguments or commands; each action calls the function it is handed with the script function's name, its arguments, and the action's command
 * @param {function({name: string, args: Array, io: Object}): Promise<{config: (Object|undefined), scriptProperties: (Object|undefined)}>} [spec.apiKeys] - Opens the api keys the call sends, once the arguments are parsed and before the script opens, handed the call and where output goes; gives config values laid over the config file's, Script Properties, or both. None when absent
 * @param {string[]} [spec.textAnswers=[]] - The script functions whose answer is text, printed on stdout with exit code 0
 * @param {Array<{global: string, module: (string|URL), names: string[]}>} [spec.libraries] - The libraries the script reads as globals (`openAppsScript`)
 * @param {Object} [deps] - What a test replaces
 * @param {function} [deps.fetch] - Does the script's web requests, in place of Node's fetch
 * @param {{write: function(string): void}} [deps.stdout=process.stdout] - Where output goes
 * @param {{write: function(string): void}} [deps.stderr=process.stderr] - Where messages go
 * @returns {Promise<number>} The exit code
 */
export async function runScriptCommandLine(
  {
    argv,
    scriptPath,
    shippedConfigFile,
    defaultConfigFile,
    configSchemas,
    describe,
    apiKeys,
    textAnswers = [],
    libraries,
  },
  deps = {},
) {
  const io = {
    stdout: deps.stdout ?? process.stdout,
    stderr: deps.stderr ?? process.stderr,
  };
  let exitCode = 0;
  // A command's help lists, under Global Options, the program's own
  // options, which it takes too
  const program = new Command()
    .exitOverride()
    .configureHelp({ showGlobalOptions: true })
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    })
    .option(
      "-c, --config <file>",
      "JSON file of values for the script's config objects",
      fileToReadArgument,
      defaultConfigFile,
    )
    .option("-v, --verbose", "show the script's log on stderr");
  const runCall = async (name, args, command) => {
    exitCode = await printCall({
      scriptPath,
      name,
      args,
      command,
      shippedConfigFile,
      configSchemas,
      fetch: deps.fetch,
      apiKeys: apiKeys ?? (async () => ({})),
      textAnswers,
      libraries,
      io,
    });
  };
  describe(program, runCall);
  for (const command of [program, ...program.commands]) {
    command.addHelpText("after", EXIT_CODES_HELP).allowExcessArguments(false);
  }
  try {
    await program.parseAsync(argv);
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    io.stderr.write(`${messageOf(thrown)}\n`);
    return 1;
  }
  return exitCode;
}

/**
 * Tells whether a module is the file node was started with, named with
 * or without its `.js`: node starts `bin/x` as the file `bin/x`, or,
 * when there is none, as `bin/x.js`, and leaves `process.argv[1]` as
 * it was typed, made absolute.
 *
 * @param {string} moduleUrl - The module's `import.meta.url`
 * @returns {boolean} True when node was started with that file
 */
export function isEntryPoint(moduleUrl) {
  const started = process.argv[1];
  if (typeof started !== "string") return false;
  const file = [started, `${started}.js`].find((name) =>
    fs.statSync(name, { throwIfNoEntry: false })?.isFile(),
  );
  if (file === undefined) return false;
  return pathToFileURL(fs.realpathSync(file)).href === moduleUrl;
}
