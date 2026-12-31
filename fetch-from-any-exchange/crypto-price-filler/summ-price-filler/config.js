/**
 * The Summ price filler's settings, each checked against their JSON
 * Schema before the tool takes it.
 * @module summ-price-filler/config
 *
 * `config-example.json` beside this file holds the settings as committed,
 * the tool's shipped defaults: every setting it reads. `config.json`
 * beside it is the owner's own copy, which git ignores, and needs only
 * the settings that differ; without it, the tool runs on the committed
 * settings. Both are read with the shared reader of settings files,
 * `readLaidSettings` (`lib/settings-file.js`), and held to
 * `SETTINGS_SCHEMA`, which names each setting and refuses any other, so a
 * misspelled setting or a value of the wrong kind stops the run, with
 * every problem listed, before a price is asked.
 *
 * - `pricedTypes`: the types of rows that get a price, each a type Summ's
 *   csv import takes (`SUMM_TYPES`, `summ-csv/rules.js`), each once.
 * - `priceTarget`: the price a row takes when `--mode` is not typed:
 *   high, low or close (`PRICE_TARGETS`, crypto-price-filler's
 *   `config.js`).
 * - `farApartPricesRatio`: how many times a token's lowest price of a UTC
 *   day its highest price that day must be for the run to warn of the
 *   two, a number above 1 (`utils/far-apart-prices.js`).
 *
 * The facts of each chain the tool reads, its GeckoTerminal id and the
 * tokens that price a reference price's currencies, are summ-csv's
 * settings (`summ-csv/settings.json`), beside the chain's other facts.
 *
 * Nothing is read as this module loads: the command line calls
 * `loadSummPriceFillerConfig` (`start-up.js`).
 */

import path from "path";
import { fileURLToPath } from "url";
import { ownFolderFile } from "../../../lib/own-folder.js";
import { readLaidSettings } from "../../../lib/settings-file.js";
import { KINDS } from "../../../lib/settings-schema.js";
import { SUMM_TYPES } from "../../../summ-csv/rules.js";
import { PRICE_TARGETS } from "../config.js";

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
function ownSettingsFile() {
  return ownFolderFile(
    "fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config.json",
  );
}

/**
 * The JSON Schema of both settings files: the settings the tool reads,
 * each of its kind, and no other.
 */
export const SETTINGS_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: {
    pricedTypes: Object.freeze({
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: {
        enum: [...SUMM_TYPES],
        description: "a type Summ's csv import takes",
      },
      description:
        "a list of one or more of the types Summ's csv import takes, each once",
    }),
    priceTarget: Object.freeze({
      enum: [...PRICE_TARGETS],
      description: `one of ${PRICE_TARGETS.join(", ")}`,
    }),
    farApartPricesRatio: KINDS.above1,
  },
});

/**
 * A settings file's name in a problem, such as
 * 'summ-price-filler/config.json'.
 *
 * @param {string} file - The file's path
 * @returns {string} The name
 */
function nameOf(file) {
  return `summ-price-filler/${path.basename(file)}`;
}

/**
 * Reads the settings: the committed ones, with the owner's own laid over
 * them when `config.json` exists, each file checked against
 * `SETTINGS_SCHEMA`, and the committed one held to hold every setting.
 *
 * @param {Object} [files] - The files to read, which a test names
 * @param {string} [files.committedFile] - The committed settings, `config-example.json` beside this file
 * @param {string} [files.ownFile] - The owner's own settings, `config.json` in the folder of the user's own files
 * @returns {{pricedTypes: string[], priceTarget: string}} The settings
 * @throws {Error} When a file cannot be read or is not JSON, the committed one is missing or leaves a setting out, or the schema finds a problem in either, every problem listed
 */
export function loadSummPriceFillerConfig({
  committedFile = COMMITTED_SETTINGS,
  ownFile = ownSettingsFile(),
} = {}) {
  return readLaidSettings({
    shippedFile: committedFile,
    ownFile,
    schema: SETTINGS_SCHEMA,
    shippedName: nameOf(committedFile),
    ownName: ownFile,
  });
}
