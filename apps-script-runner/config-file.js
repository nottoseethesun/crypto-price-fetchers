/**
 * Reads the config files of a Node version of a Sheets script: its shipped
 * defaults, and the values laid over them.
 * @module apps-script-runner/config-file
 *
 * What: a Node version sets fields of its script's config objects from
 * JSON files shaped as the script's config objects by name, each with the
 * fields to set: `{ "CONFIG": { "CACHE_SECONDS": 60 } }` (`applyConfig`).
 * Its shipped defaults are the `config-example.json` git keeps in its
 * tool's folder, which sets every field its schemas name. The
 * `config.json` it names as its default, which git ignores, or a file
 * named in its place, may set any of those fields, and its values are
 * laid over the shipped defaults (`layConfig`). No api key is kept in
 * either file: a Node version opens its keys from the project's encrypted
 * key file (`api-key-store/`) and lays them over the files' values with
 * `layConfig`.
 *
 * How: the two files are read by the shared reader of settings files
 * (`lib/settings-file.js`), each config object a group of fields, which a
 * file laid over the shipped defaults may set in part.
 * `readShippedConfig` reads the shipped defaults (`readShippedSettings`).
 * The file must exist and must set every config object and field the
 * schemas name (`shippedConfigSchema`), so no field takes its default
 * from anywhere else. `readConfigFile` reads the file of values laid over
 * them (`readOwnSettings`). A missing file reads as no values when it is
 * optional, as the default file is, so the script runs on the shipped
 * defaults. A file named on purpose is required. `readLaidConfig` reads
 * both and lays the one over the other (`layConfig`, with
 * `laySettings`). Given the Node version's schemas of its script's
 * config objects, each file is checked against them first
 * (`configFileSchema`): each object a schema of the Node version's own
 * names, each field of the kind of value it takes, and no other, an api
 * key among the fields refused, since no key is a setting; every problem
 * is listed at once.
 *
 * Fit: the command lines (`command-line.js`), the open functions
 * (`open-script-functions.js`) and the build step read their files with
 * this, and a program that imports a Node version can too.
 */

import {
  laySettings,
  readOwnSettings,
  readShippedSettings,
  shippedSettingsSchema,
} from "../lib/settings-file.js";
import { MAX_CACHE_SECONDS } from "./apps-script-services.js";

/**
 * The kind of value of a config field a script hands Apps Script's cache
 * as the seconds to keep a value: a whole number from 1 to 21600, the
 * longest the runner's cache keeps one, for a Node version's schemas.
 */
export const CACHE_SECONDS_KIND = Object.freeze({
  type: "integer",
  minimum: 1,
  maximum: MAX_CACHE_SECONDS,
  description: `a whole number of seconds from 1 to ${MAX_CACHE_SECONDS}`,
});

/**
 * The JSON Schema of a config file: each of the script's config objects
 * the schemas name, by name, and no other key.
 *
 * @param {Object<string, Object>} schemas - Each config object's JSON Schema, by its name in the script
 * @returns {Object} The file's schema
 */
export function configFileSchema(schemas) {
  return {
    type: "object",
    additionalProperties: false,
    properties: { ...schemas },
  };
}

/**
 * The JSON Schema of a Node version's shipped defaults: its config file's
 * schema, with each config object the schemas name required, and each
 * field each of them names.
 *
 * @param {Object<string, Object>} schemas - Each config object's JSON Schema, by its name in the script
 * @returns {Object} The shipped defaults' schema
 */
export function shippedConfigSchema(schemas) {
  return shippedSettingsSchema(configFileSchema(schemas), Object.keys(schemas));
}

/**
 * A Node version's settings files, as the shared reader reads them
 * (`lib/settings-file.js`): each config object the schemas name is a
 * group of fields.
 *
 * @param {Object} files - The files, and how to read them
 * @param {string} [files.shippedFile] - The shipped defaults, the Node version's `config-example.json`
 * @param {string} [files.file] - The config file laid over them
 * @param {boolean} [files.required=false] - Whether a missing config file is an error, rather than no values
 * @param {Object<string, Object>} [files.schemas] - Each config object's JSON Schema, by its name in the script; with none, neither file is checked
 * @returns {import('../lib/settings-file.js').SettingsFiles} The files, as the shared reader takes them
 */
function configFiles({ shippedFile, file, required = false, schemas }) {
  return {
    shippedFile,
    ownFile: file,
    ownRequired: required,
    schema: schemas === undefined ? undefined : configFileSchema(schemas),
    groups: Object.keys(schemas ?? {}),
  };
}

/**
 * Reads a Node version's shipped defaults, its `config-example.json`,
 * checked against its schemas, with every config object and field they
 * name required, when it gives them.
 *
 * @param {string} file - The file's path
 * @param {Object<string, Object>} [schemas] - Each config object's JSON Schema, by its name in the script (`shippedConfigSchema`)
 * @returns {Object<string, Object>} The values, by config object
 * @throws {Error} When the file is missing or cannot be read, is not JSON, holds no JSON object, or has a problem the schemas find, a field they name left out among them, every problem listed
 */
export function readShippedConfig(file, schemas) {
  return readShippedSettings(configFiles({ shippedFile: file, schemas }));
}

/**
 * Reads a config file, checked against the Node version's schemas when it
 * gives them.
 *
 * @param {string} file - The file's path
 * @param {Object} [options] - How to read it
 * @param {boolean} [options.required=false] - Whether a missing file is an error, rather than no values
 * @param {Object<string, Object>} [options.schemas] - Each config object's JSON Schema, by its name in the script (`configFileSchema`)
 * @returns {Object<string, Object>} The values, by config object
 * @throws {Error} When the file cannot be read (or is missing and required), is not JSON, holds no JSON object, or has a problem the schemas find, every problem listed
 */
export function readConfigFile(file, { required = false, schemas } = {}) {
  return readOwnSettings(configFiles({ file, required, schemas }));
}

/**
 * Reads a Node version's settings: its shipped defaults, with a config
 * file's values laid over them, each file checked against the Node
 * version's schemas when it gives them.
 *
 * @param {string} shippedFile - The shipped defaults, the Node version's `config-example.json` (`readShippedConfig`)
 * @param {string} file - The config file laid over them (`readConfigFile`)
 * @param {Object} [options] - How to read the config file
 * @param {boolean} [options.required=false] - Whether a missing config file is an error, rather than no values
 * @param {Object<string, Object>} [options.schemas] - Each config object's JSON Schema, by its name in the script
 * @returns {Object<string, Object>} The values, by config object
 * @throws {Error} When either file has a problem `readShippedConfig` or `readConfigFile` refuses, every problem listed
 */
export function readLaidConfig(
  shippedFile,
  file,
  { required = false, schemas } = {},
) {
  const shipped = readShippedConfig(shippedFile, schemas);
  const own = readConfigFile(file, { required, schemas });
  return layConfig(shipped, own);
}

/**
 * Lays values over a config's, object by object: a field given replaces
 * the same field, and the config's other fields stay.
 *
 * @param {Object<string, Object>} config - The values, by config object
 * @param {Object<string, Object>} overlay - The values laid over them, by config object
 * @returns {Object<string, Object>} The values, laid over
 */
export function layConfig(config, overlay) {
  return laySettings(config, overlay, Object.keys(overlay));
}
