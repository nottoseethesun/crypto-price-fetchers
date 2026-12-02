/**
 * The runner that runs Sheets scripts under Node, unchanged: what the Node
 * versions of the Sheets scripts import.
 * @module apps-script-runner
 *
 * What: a Sheets script (`.gs`) is Google Apps Script. Its Node version
 * runs the same file under Node, so a fix to the script is a fix to both,
 * and supplies the Apps Script services the script calls. This module
 * gathers what the Node versions use:
 *
 * - `openAppsScript` loads a script in a worker thread and returns its
 *   functions as async calls, each request within the time limit of the
 *   runner's shipped defaults unless the caller gives another
 *   (`run-apps-script.js`); `readRunnerDefaults` reads those defaults,
 *   which also say how long the script's cache keeps a value it puts there
 *   without a time of its own (`runner-defaults.js`); and
 *   `openScriptFunctions` returns the named ones under their Sheets names,
 *   with the config read from the Node version's shipped defaults and its
 *   config file (`open-script-functions.js`). Either can open the script
 *   with Script Properties set, such as an api key the script reads from
 *   them.
 * - `readLaidConfig` reads a Node version's settings: its
 *   `config-example.json`, the shipped defaults of every field its
 *   schemas name, with the values of its `config.json` laid over them,
 *   which `readConfigFile` reads alone, each file checked against the
 *   Node version's schemas of the script's config objects;
 *   `CACHE_SECONDS_KIND` is the kind of a field that holds a cache's
 *   seconds (`config-file.js`).
 * - `runScriptCommandLine` and `isEntryPoint` make a Node version a
 *   command line (`command-line.js`); `InvalidArgumentError` and `Option`
 *   are commander's, for checking an argument as it is parsed and for an
 *   option with set choices.
 * - `createAppsScriptServices`, `loadAppsScript`, `applyConfig` and
 *   `callScriptFunction` run a script in the calling thread, which is how
 *   tests run one with stand-in services.
 * - `configSchemaProblems` holds a Node version's schemas of its script's
 *   config objects to the script, for a test (`config-schema-check.js`).
 *
 * Fit: the Node versions in this repo import this file; the package exports
 * it as `crypto-price-fetchers/apps-script-runner` for the projects that
 * install this repo.
 */

export { InvalidArgumentError, Option } from "commander";
export { createAppsScriptServices } from "./apps-script-services.js";
export { isEntryPoint, runScriptCommandLine } from "./command-line.js";
export {
  CACHE_SECONDS_KIND,
  readConfigFile,
  readLaidConfig,
} from "./config-file.js";
export { configSchemaProblems } from "./config-schema-check.js";
export {
  applyConfig,
  callScriptFunction,
  loadAppsScript,
} from "./load-apps-script.js";
export { openScriptFunctions } from "./open-script-functions.js";
export { openAppsScript } from "./run-apps-script.js";
export { readRunnerDefaults } from "./runner-defaults.js";
