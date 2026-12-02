/**
 * The runner's shipped defaults: `config-example.json` beside this file.
 * @module apps-script-runner/runner-defaults
 *
 * What: the values the runner takes when its caller or the script gives
 * none: `requestTimeoutMs`, how long a script's request may take before it
 * counts as having no response, and `cacheSecondsWhenNoneGiven`, how long
 * Apps Script's cache keeps a value a script puts in it without a time of
 * its own. A key whose name starts with `_` is a comment, the json
 * convention of the owner's projects, and the schema names the one the
 * file holds.
 *
 * How: `readRunnerDefaults` reads the file with `readSettingsFile`
 * (`lib/settings-file.js`) and holds it to `SHIPPED_SCHEMA`, every value
 * required, when it is called, never as this module loads, so no default
 * is written in the code.
 *
 * Fit: `run-apps-script.js` reads the time limit as a script opens, and
 * `apps-script-services.js` the cache's time as it builds the services.
 */

import { fileURLToPath } from "node:url";
import { readSettingsFile } from "../lib/settings-file.js";
import { KINDS } from "../lib/settings-schema.js";

/** The runner's shipped defaults, beside this file. */
const SHIPPED_FILE = fileURLToPath(
  new URL("./config-example.json", import.meta.url),
);

/**
 * The JSON Schema of the runner's shipped defaults: each value, required,
 * the comment beside the cache's time, and no other key. The cache keeps a
 * value at most six hours, whatever time it is given
 * (`apps-script-services.js`), as Apps Script's does.
 */
const SHIPPED_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["requestTimeoutMs", "cacheSecondsWhenNoneGiven"],
  properties: {
    requestTimeoutMs: KINDS.timeLimitMs,
    cacheSecondsWhenNoneGiven: KINDS.wholeAbove0,
    _cacheSecondsWhenNoneGiven_comment: KINDS.text,
  },
});

/**
 * Reads the runner's shipped defaults, checked against their schema.
 *
 * @param {string} [file] - The file: `config-example.json` beside this file, unless a test names another
 * @returns {{requestTimeoutMs: number, cacheSecondsWhenNoneGiven: number}} The defaults
 * @throws {Error} When the file is missing, cannot be read, is not JSON, or has a problem the schema finds, every problem listed
 */
export function readRunnerDefaults(file = SHIPPED_FILE) {
  return readSettingsFile(file, {
    required: true,
    schema: SHIPPED_SCHEMA,
    name: "apps-script-runner/config-example.json",
  });
}
