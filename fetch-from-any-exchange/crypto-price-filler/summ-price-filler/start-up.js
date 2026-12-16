/**
 * Reads every settings file the Summ price filler reads, each checked
 * against its JSON Schema, as the run starts, before it reads its input,
 * opens a key or asks a price.
 * @module summ-price-filler/start-up
 *
 * What: `readStartUpSettings` reads, and Ajv checks against each one's
 * JSON Schema (`lib/settings-file.js`):
 *
 * 1. The tool's own settings, its `config-example.json` with the owner's
 *    `config.json` laid over it (`config.js`).
 * 2. summ-csv's settings, `summ-csv/settings.json`: each chain's own coin,
 *    the style of its addresses, its GeckoTerminal id and the tokens that
 *    price a reference price's currencies.
 * 3. crypto-price-filler's token list, `supported-tokens.json`.
 * 4. crypto-price-filler's settings, which its pool source reads at each
 *    price (`../config.js`).
 * 5. The any-time script's settings, which its sources read when they
 *    open, at the first price (`checkExchangeSettings`).
 * 6. The services the repo's programs send keys to, the `apiKeys` of the
 *    repo's top settings files, which the key store reads as it opens the
 *    keys (`readNeededKeys`).
 *
 * It then checks what no one schema can: each chain's reference tokens
 * are in the token list, on the chain, in its style, and no two tokens
 * share a contract on one network (`tokenIndex`, `token-match.js`). Every
 * problem of them all is listed at once, in one error, which the command
 * line prints before it stops.
 *
 * Fit: the command line (`command-line.js`) calls it once its options are
 * parsed, so `--help` answers whatever the files hold.
 */

import { fileURLToPath } from "url";
import { SERVICES, readNeededKeys } from "../../../api-key-store/index.js";
import { ownFolder } from "../../../lib/own-folder.js";
import { messageOf } from "../../../lib/message-of.js";
import { readSummCsvSettings } from "../../../summ-csv/index.js";
import { loadConfig } from "../config.js";
import { checkExchangeSettings } from "../sources/exchange.js";
import { readSupportedTokens } from "../supported-tokens.js";
import { loadSummPriceFillerConfig } from "./config.js";
import { tokenIndex } from "./token-match.js";

/** The repo's top folder, which holds the settings the key store reads. */
export const PROJECT_TOP = fileURLToPath(new URL("../../..", import.meta.url));

/**
 * The settings a run takes.
 *
 * @typedef {Object} StartUpSettings
 * @property {{pricedTypes: string[], priceTarget: string}} config - The tool's own settings
 * @property {{chains: Object<string, Object>, referencePriceCurrencies: string[]}} summSettings - summ-csv's settings
 * @property {Object<string, Object>} tokens - The token list's tokens, by key
 * @property {Map<string, string>} index - The tokens' keys, by network and contract (`tokenIndex`)
 */

/**
 * Reads and checks every settings file the run reads.
 *
 * @returns {StartUpSettings} The settings
 * @throws {Error} When any file cannot be read, is not JSON or breaks its schema, or the chains' reference tokens or the token list's contracts cannot be matched, every problem of them all listed, one a line; then `problems` lists each
 */
export function readStartUpSettings() {
  const problems = [];
  const read = (readFile) => {
    try {
      return readFile();
    } catch (error) {
      problems.push(messageOf(error));
      return undefined;
    }
  };
  const config = read(() => loadSummPriceFillerConfig());
  const summSettings = read(() => readSummCsvSettings());
  const tokenList = read(() => readSupportedTokens());
  read(() => loadConfig());
  read(() => checkExchangeSettings());
  read(() => readNeededKeys(PROJECT_TOP, SERVICES, process.env, ownFolder()));
  if (summSettings !== undefined && tokenList !== undefined) {
    const matching = tokenIndex(tokenList.tokens, summSettings.chains);
    problems.push(...matching.problems);
    if (problems.length === 0)
      return {
        config,
        summSettings,
        tokens: tokenList.tokens,
        index: matching.index,
      };
  }
  throw Object.assign(new Error(problems.join("\n")), { problems });
}
