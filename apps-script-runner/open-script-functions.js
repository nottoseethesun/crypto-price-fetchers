/**
 * Opens a Sheets script as the module of its Node version: its functions,
 * by name, as async calls.
 * @module apps-script-runner/open-script-functions
 *
 * What: each Node version of a Sheets script exports an open function,
 * such as `openCryptoPriceFetchers`, that returns the script's Sheets
 * functions under their Sheets names, taking the same arguments and
 * returning what the cell would show, plus `close`. `openScriptFunctions`
 * is that open function's body, written once.
 *
 * How: the values for the script's config objects are the Node version's
 * shipped defaults, its `config-example.json` (`readShippedConfig`), with
 * other values laid over them: `config` when the caller passes them, or
 * else a config file's, `configFile` when named, which must then exist,
 * or the Node version's default file, which may be missing
 * (`readConfigFile`). The shipped defaults and the values laid over them
 * are checked against the Node version's schemas of its config objects
 * (`configSchemas`). Api keys the Node version opened are laid over those
 * values (`configOverlay`, `layConfig`), or handed to the script as
 * Script Properties. The script opens once (`openAppsScript`), and each
 * function calls into it.
 *
 * Fit: the Node versions' open functions call this.
 */

import {
  configFileSchema,
  layConfig,
  readConfigFile,
  readShippedConfig,
} from "./config-file.js";
import { openAppsScript } from "./run-apps-script.js";
import {
  compileSettingsSchema,
  settingsProblems,
} from "../lib/settings-schema.js";

/**
 * Opens a Sheets script and returns the named functions as async calls.
 *
 * @param {string|URL|Array<string|URL>} scriptPath - The `.gs` file, or a script's files in the order they are loaded
 * @param {string[]} names - The script's functions to return
 * @param {Object} options - How to open it
 * @param {string} options.shippedConfigFile - The Node version's shipped defaults, its `config-example.json`, which sets every field the schemas name; the other values are laid over them
 * @param {string} options.defaultConfigFile - The Node version's config file, used when neither `config` nor `configFile` is given; it may be missing
 * @param {Object<string, Object>} [options.config] - Values for the script's config objects, in place of a file
 * @param {string} [options.configFile] - A config file to read in place of the default; it must exist
 * @param {Object<string, Object>} [options.configSchemas] - Each config object's JSON Schema, by its name in the script, which the shipped defaults, and the file or the `config` given, are checked against
 * @param {function(string, Object): Promise<Response>} [options.fetch] - Does the script's web requests, in place of Node's fetch
 * @param {?function({level: string, text: string}): void} [options.onLog] - Takes each line the script logs
 * @param {Object<string, Object>} [options.configOverlay={}] - Values laid over the config's, such as api keys opened from the key file
 * @param {Object<string, string>} [options.scriptProperties] - The script's Script Properties as it opens, such as an api key it reads
 * @param {Array<{global: string, module: (string|URL), names: string[]}>} [options.libraries] - The libraries the script reads as globals (`openAppsScript`)
 * @returns {Promise<Object<string, function(...*): Promise<*>>>} The functions by name, and `close`
 * @throws {Error} When the shipped defaults, the `config` given or the config file break the schemas, a file cannot be read, or the script cannot be opened (`openAppsScript`)
 */
export async function openScriptFunctions(scriptPath, names, options) {
  const {
    shippedConfigFile,
    defaultConfigFile,
    config,
    configFile,
    configSchemas,
    configOverlay = {},
    fetch,
    onLog,
    scriptProperties,
    libraries,
  } = options;
  const shipped = readShippedConfig(shippedConfigFile, configSchemas);
  if (config !== undefined && configSchemas !== undefined) {
    const problems = settingsProblems(
      "the config given",
      compileSettingsSchema(configFileSchema(configSchemas)),
      config,
    );
    if (problems.length > 0)
      throw Object.assign(new Error(problems.join("\n")), { problems });
  }
  const values =
    config ??
    readConfigFile(configFile ?? defaultConfigFile, {
      required: configFile !== undefined && configFile !== null,
      schemas: configSchemas,
    });
  const laid = layConfig(shipped, values);
  const script = await openAppsScript(scriptPath, {
    config: layConfig(laid, configOverlay),
    fetch,
    onLog,
    scriptProperties,
    libraries,
  });
  const functions = { close: script.close };
  for (const name of names) {
    functions[name] = (...args) => script.call(name, ...args);
  }
  return functions;
}
