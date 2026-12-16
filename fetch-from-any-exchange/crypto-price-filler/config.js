/**
 * The tool's settings, each checked against the settings' JSON Schema
 * before the tool takes it.
 * @module config
 *
 * `config-example.json` holds the settings as committed, the tool's
 * shipped defaults: every setting it reads. `config.json`, beside it, is
 * the owner's own copy, which git ignores. Each setting in `config.json`
 * takes the place of the same setting in `config-example.json`, so
 * `config.json` needs only the settings that differ, and without it the
 * tool runs on the committed settings. No api key is a setting: the keys
 * are kept in the repo's key store (`api-key-store/`).
 *
 * Both files are read with the shared reader of settings files,
 * `readLaidSettings` (`lib/settings-file.js`), and held to
 * `SETTINGS_SCHEMA`, which names each setting the tool reads and refuses
 * any other, so a misspelled setting or a value of the wrong kind stops
 * the run, with every problem listed, before a price is asked. The
 * committed file must also hold every setting, which the reader requires
 * of shipped defaults, so no setting takes its default from anywhere
 * else.
 *
 * Nothing is read as this module loads: the entry point, `index.js`, and
 * the pool source, when it first needs a setting, call `loadConfig`.
 *
 * @author Christopher M. Balz with Grok and Claude.ai
 */

import path from "path";
import { fileURLToPath } from "url";
import { ownFolderFile } from "../../lib/own-folder.js";
import { readLaidSettings } from "../../lib/settings-file.js";
import { KINDS } from "../../lib/settings-schema.js";
import { canonicalTimeZone } from "./utils/date.js";

/** The prices a row can take from its candle, as `--mode` and `PRICE_TARGET` name them. */
export const PRICE_TARGETS = Object.freeze(["high", "low", "close"]);

/** The formats of the settings' schema the tool checks itself: a time zone named in full. */
export const SETTINGS_FORMATS = Object.freeze({
  "time-zone": (text) => canonicalTimeZone(text) !== null,
});

/** The settings as committed. */
const COMMITTED_SETTINGS = fileURLToPath(
  new URL("./config-example.json", import.meta.url),
);

/**
 * The owner's own settings, in the folder of the user's own files
 * (`lib/own-folder.js`), worked out when they are read.
 *
 * @returns {string} The file's full path
 */
export function ownSettingsFile() {
  return ownFolderFile(
    "fetch-from-any-exchange/crypto-price-filler/config.json",
  );
}

/**
 * A column the file given to the tool needs, as `INPUT_COLUMNS` names it:
 * the text its name holds, in any letter case, and, to choose among
 * several such columns, a text the one to take also holds, as written.
 */
const INPUT_COLUMN = Object.freeze({
  type: "object",
  description:
    "an object with NAME_HOLDS, the text the column's name holds, and, if wanted, PREFERRED_NAME_HOLDS, a text the column to take also holds",
  additionalProperties: false,
  required: ["NAME_HOLDS"],
  properties: {
    NAME_HOLDS: KINDS.text,
    PREFERRED_NAME_HOLDS: KINDS.text,
  },
});

/**
 * The JSON Schema of both settings files: the settings the tool reads,
 * each of its kind, and no other. `INPUT_COLUMNS` is the specification of
 * the columns the file given to the tool needs (`utils/columns.js`), which
 * a `config.json` that sets it sets whole.
 */
export const SETTINGS_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: {
    GECKOTERMINAL_TOP_POOLS_CONSIDERED: KINDS.wholeAbove0,
    GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES: KINDS.wholeAbove0,
    BACKFILL_HIGHEST: KINDS.bool,
    BACKFILL_LOWEST: KINDS.bool,
    INPUT_COLUMNS: Object.freeze({
      type: "object",
      description:
        "an object with DATES and AMOUNTS, the columns the file given to the tool needs",
      additionalProperties: false,
      required: ["DATES", "AMOUNTS"],
      properties: { DATES: INPUT_COLUMN, AMOUNTS: INPUT_COLUMN },
    }),
    OUTPUT_FILE: KINDS.text,
    PRICE_TARGET: Object.freeze({
      enum: [...PRICE_TARGETS],
      description: `one of ${PRICE_TARGETS.join(", ")}`,
    }),
    TIME_ZONE: Object.freeze({
      type: "string",
      format: "time-zone",
      description: "a time zone named in full, such as America/Chicago, or UTC",
    }),
  },
});

/**
 * A settings file's name in a problem, such as
 * 'crypto-price-filler/config.json'.
 *
 * @param {string} file - The file's path
 * @returns {string} The name
 */
function nameOf(file) {
  return `crypto-price-filler/${path.basename(file)}`;
}

/**
 * Reads the settings: the committed ones, with the owner's own laid over
 * them when `config.json` exists, each file checked against
 * `SETTINGS_SCHEMA`, and the committed one held to hold every setting.
 *
 * @param {Object} [files] - The files to read, which a test names
 * @param {string} [files.committedFile] - The committed settings, `config-example.json` beside this file
 * @param {string} [files.ownFile] - The owner's own settings, `config.json` in the folder of the user's own files
 * @returns {Object} The settings
 * @throws {Error} When a file cannot be read or is not JSON, the committed one is missing or leaves a setting out, or the schema finds a problem in either, every problem listed
 */
export function loadConfig({
  committedFile = COMMITTED_SETTINGS,
  ownFile = ownSettingsFile(),
} = {}) {
  return readLaidSettings({
    shippedFile: committedFile,
    ownFile,
    schema: SETTINGS_SCHEMA,
    formats: SETTINGS_FORMATS,
    shippedName: nameOf(committedFile),
    ownName: ownFile,
  });
}
