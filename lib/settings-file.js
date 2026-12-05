/**
 * Reads a file of settings written in JSON, such as a tool's `config.json`,
 * and checks it against its JSON Schema before the tool takes a setting.
 * @module lib/settings-file
 *
 * What: a tool keeps its settings in a JSON file, which may be the owner's
 * own and absent from a fresh checkout, or one the tool cannot run
 * without. `readSettingsFile` reads it by one rule: a missing file gives
 * no settings, so the tool runs on its defaults, unless the caller marks
 * the file required; a file that cannot be read, is not JSON, or holds no
 * JSON object is an error that names the file, so a broken file never
 * passes for a missing one. Given the file's schema, it checks the file
 * against it (`lib/settings-schema.js`) and refuses a file with any
 * problem, listing every problem at once, one line each. `checkSettings`
 * is that check alone, for settings a program is about to write, so it
 * never writes a file its next read would refuse. Before the check, each
 * EVM address the file holds, a value or a key, is put in its canonical
 * form, EIP-55's case, as every tool holds an address
 * (`canonicalAddress`, `lib/address-styles.js`): so a file may write an
 * address in any letter case, and the tool takes only the canonical form.
 * An object that names one address twice, in different letter cases, is
 * a problem, since the two keys would be one.
 *
 * A tool takes its settings from two files: its shipped defaults, the
 * `config-example.json` git keeps, which must hold every setting the tool
 * reads, so no default is written in its code, and the owner's
 * `config.json`, which git ignores, may be missing, and may give only some
 * settings. `readLaidSettings` reads the two by one rule and lays the
 * owner's over the shipped (`laySettings`): a setting the owner gives
 * replaces the shipped one whole, save in a group of settings the tool
 * names, where each field the owner gives replaces the same field and the
 * group's other fields stay. `readShippedSettings` and `readOwnSettings`
 * read each file alone, for a tool that, with the owner's file refused,
 * still answers `--help` from the shipped defaults. The shipped file is
 * held to the settings' schema with every setting required, but those the
 * caller names optional (`files.optional`), and every
 * field of each group (`shippedSettingsSchema`); the owner's file to the
 * schema as it is, so either refuses a key the schema does not name.
 *
 * Fit: the Sheets runner reads a Node version's settings with it
 * (`apps-script-runner/config-file.js`) and its own shipped defaults
 * (`apps-script-runner/runner-defaults.js`), crypto-price-filler reads
 * its settings with it (`config.js`), the key store reads a project's
 * `apiKeys` with it (`api-key-store/project-keys.js`) and reads and writes
 * its key file with it (`api-key-store/key-file.js`), and the package
 * exports it as `crypto-price-fetchers/lib/settings-file` for the projects
 * that install this repo, whose tools read their settings with it alike.
 */

import fs from "node:fs";
import { canonicalAddress } from "./address-styles.js";
import { compileSettingsSchema, settingsProblems } from "./settings-schema.js";

/**
 * The error that lists a settings file's problems, one line each.
 *
 * @param {string[]} problems - The problems
 * @returns {Error} The error, its `problems` the list
 */
function problemsError(problems) {
  return Object.assign(new Error(problems.join("\n")), { problems });
}

/**
 * Settings with each EVM address in its canonical form, a value or a key,
 * and the problems of an object that names one address twice, in
 * different letter cases.
 *
 * @param {*} settings - The settings, as their file holds them
 * @param {string} name - The file's name in a problem
 * @returns {{settings: *, problems: string[]}} The settings, each EVM address in EIP-55's case, and the problems
 */
function canonicalSettings(settings, name) {
  const problems = [];
  const canonical = (value, at) => {
    if (Array.isArray(value))
      return value.map((item, index) => canonical(item, `${at}[${index}]`));
    if (value === null || typeof value !== "object")
      return canonicalAddress(value);
    const entries = new Map();
    for (const [key, item] of Object.entries(value)) {
      const named = canonicalAddress(key);
      if (entries.has(named)) {
        const holder = at === "" ? name : `${name} → ${at}`;
        problems.push(
          `${holder} names the address ${named} twice, in different letter cases`,
        );
      }
      entries.set(named, canonical(item, at === "" ? named : `${at}.${named}`));
    }
    return Object.fromEntries(entries);
  };
  return { settings: canonical(settings, ""), problems };
}

/**
 * Reads a settings file, and checks it against its schema when given one.
 *
 * @param {string} file - The file's path
 * @param {Object} [options] - How to read it
 * @param {boolean} [options.required=false] - Whether a missing file is an error, rather than no settings
 * @param {Object} [options.schema] - The file's JSON Schema, built from `KINDS` (`lib/settings-schema.js`)
 * @param {Object<string, function(string): boolean>} [options.formats] - The project's own formats the schema names
 * @param {string} [options.name=file] - The file's name in a problem, such as 'chart-price-ratio/config.json'
 * @returns {Object<string, *>} The settings: the file's JSON object, each EVM address in it, a value or a key, in EIP-55's case; or an empty object for a missing file that is not required
 * @throws {Error} When the file cannot be read, or is missing and required, is not JSON, holds no JSON object, names one address twice in an object, or has a problem its schema finds; then `problems` lists each problem
 */
export function readSettingsFile(
  file,
  { required = false, schema, formats, name = file } = {},
) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT" && !required) return {};
    throw new Error(`Cannot read ${file}: ${error.message}`, { cause: error });
  }
  let settings;
  try {
    settings = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${error.message}`, {
      cause: error,
    });
  }
  if (
    settings === null ||
    typeof settings !== "object" ||
    Array.isArray(settings)
  ) {
    throw new Error(`${file} holds no JSON object`);
  }
  if (schema !== undefined)
    return checkSettings(settings, schema, { formats, name });
  const canonical = canonicalSettings(settings, name);
  if (canonical.problems.length > 0) throw problemsError(canonical.problems);
  return canonical.settings;
}

/**
 * Checks settings against their schema, as `readSettingsFile` checks a
 * file's, once each EVM address in them is in its canonical form.
 *
 * @param {*} settings - The settings
 * @param {Object} schema - Their JSON Schema, built from `KINDS` (`lib/settings-schema.js`)
 * @param {Object} options - How to word a problem
 * @param {string} options.name - The file's name in a problem, such as 'api-keys.json'
 * @param {Object<string, function(string): boolean>} [options.formats] - The project's own formats the schema names
 * @returns {*} The settings, each EVM address in them, a value or a key, in EIP-55's case
 * @throws {Error} When the settings name one address twice in an object, or have a problem the schema finds; then `problems` lists each problem
 */
export function checkSettings(settings, schema, { name, formats }) {
  const canonical = canonicalSettings(settings, name);
  const problems = [
    ...canonical.problems,
    ...settingsProblems(
      name,
      compileSettingsSchema(schema, formats),
      canonical.settings,
    ),
  ];
  if (problems.length > 0) throw problemsError(problems);
  return canonical.settings;
}

/**
 * A tool's two settings files, and how to check them.
 *
 * @typedef {Object} SettingsFiles
 * @property {string} shippedFile - The shipped defaults: the tool's `config-example.json`, which git keeps
 * @property {string} ownFile - The owner's settings: the tool's `config.json`, which git ignores
 * @property {Object} [schema] - The JSON Schema of the settings, built from `KINDS` (`lib/settings-schema.js`): an object that names each setting the tool reads, none of them required, and refuses any other key; with none, neither file is checked
 * @property {string[]} [groups=[]] - The settings that are groups of fields, which the owner's file may give in part (`laySettings`)
 * @property {string[]} [optional=[]] - The settings a tool shared by several projects reads only from a project that ships them, so the shipped defaults may leave them out (`shippedSettingsSchema`), as a project that ranks one list leaves out the key store's `priceServices`
 * @property {Object<string, function(string): boolean>} [formats] - The project's own formats the schema names
 * @property {string} [shippedName=shippedFile] - The shipped file's name in a problem, such as 'chart-price-ratio/config-example.json'
 * @property {string} [ownName=ownFile] - The owner's file's name in a problem, such as 'chart-price-ratio/config.json'
 * @property {boolean} [ownRequired=false] - Whether a missing owner's file is an error, as when the owner names one, rather than no settings
 */

/**
 * The JSON Schema a tool's shipped defaults are held to: the schema of its
 * settings, with every setting it names required, and, in each group of
 * settings, every field the group names. A comment, a key whose name
 * starts with `_`, as the owner's json comments are named, such as
 * `_cacheSecondsWhenNoneGiven_comment`, is no setting, and is not
 * required; nor is a setting the tool reads only from a project that
 * ships it (`optional`), which is held to its kind when shipped.
 *
 * @param {Object} schema - The JSON Schema of the settings, which names each setting, none of them required
 * @param {string[]} [groups=[]] - The settings that are groups of fields
 * @param {string[]} [optional=[]] - The settings the shipped defaults may leave out
 * @returns {Object} The shipped defaults' schema
 */
export function shippedSettingsSchema(schema, groups = [], optional = []) {
  return {
    ...schema,
    required: Object.keys(schema.properties).filter(
      (name) => !name.startsWith("_") && !optional.includes(name),
    ),
    properties: Object.fromEntries(
      Object.entries(schema.properties).map(([name, kind]) => [
        name,
        groups.includes(name) && kind.properties !== undefined
          ? { ...kind, required: Object.keys(kind.properties) }
          : kind,
      ]),
    ),
  };
}

/**
 * Lays the owner's settings over a tool's shipped defaults: a setting the
 * owner gives replaces the shipped one whole, save a group of settings,
 * in which each field the owner gives replaces the same field, and the
 * group's other fields stay.
 *
 * @param {Object<string, *>} shipped - The shipped defaults
 * @param {Object<string, *>} own - The owner's settings, which may give only some
 * @param {string[]} [groups=[]] - The settings that are groups of fields
 * @returns {Object<string, *>} The settings
 */
export function laySettings(shipped, own, groups = []) {
  const laid = { ...shipped, ...own };
  for (const group of groups) {
    if (Object.hasOwn(own, group))
      laid[group] = { ...shipped[group], ...own[group] };
  }
  return laid;
}

/**
 * Reads a tool's shipped defaults, which must hold every setting its
 * schema names but those `files.optional` names (`shippedSettingsSchema`).
 *
 * @param {SettingsFiles} files - The tool's settings files
 * @returns {Object<string, *>} The shipped defaults
 * @throws {Error} When the file is missing, cannot be read, is not JSON, holds no JSON object, or has a problem its schema finds, a setting left out among them, every problem listed
 */
export function readShippedSettings(files) {
  return readSettingsFile(files.shippedFile, {
    required: true,
    schema:
      files.schema === undefined
        ? undefined
        : shippedSettingsSchema(files.schema, files.groups, files.optional),
    formats: files.formats,
    name: files.shippedName,
  });
}

/**
 * Reads the owner's settings file, which may give only some settings, and
 * gives no settings when it is missing, unless it is required.
 *
 * @param {SettingsFiles} files - The tool's settings files
 * @returns {Object<string, *>} The owner's settings
 * @throws {Error} When the file cannot be read, or is missing and required, is not JSON, holds no JSON object, or has a problem its schema finds, every problem listed
 */
export function readOwnSettings(files) {
  return readSettingsFile(files.ownFile, {
    required: files.ownRequired ?? false,
    schema: files.schema,
    formats: files.formats,
    name: files.ownName,
  });
}

/**
 * Reads a tool's settings: its shipped defaults, with the owner's settings
 * laid over them (`laySettings`). The shipped defaults are read first, so
 * a problem in them is the one named.
 *
 * @param {SettingsFiles} files - The tool's settings files
 * @returns {Object<string, *>} The settings
 * @throws {Error} When either file has a problem `readShippedSettings` or `readOwnSettings` refuses, every problem listed
 */
export function readLaidSettings(files) {
  const shipped = readShippedSettings(files);
  const own = readOwnSettings(files);
  return laySettings(shipped, own, files.groups);
}
