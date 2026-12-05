/**
 * Rows, a template and settings for the tests of the Summ csv utility.
 * @module test/helpers/summ-csv-rows
 *
 * The rows are made up. Their wallets and transaction hashes are made-up
 * patterns of digits, so no address of the owner's is in this public
 * repo; their tokens are PulseChain's HEX and wrapped PLS, whose contracts
 * are public. The SVM wallets and signature are the base58 text of
 * zero bytes and a last byte of a digit, 32 bytes for an address and 64
 * for a signature, so the SVM checks take them, and their text, mostly
 * 1s, shows they are made up. `tokenRow` gives a row that passes every rule,
 * which a test changes in the values it is about. `summTemplate` is the
 * template `test/fixtures/summ-template.csv`, whose header pads two names.
 * `testSettings` is the shipped settings with a made-up SVM chain beside
 * them, `svmchain`, so the rules of each style are tested whatever chains
 * the settings ship.
 */

import { fileURLToPath } from "node:url";
import {
  readSummCsvSettings,
  readTemplateHeader,
} from "../../summ-csv/index.js";

/**
 * The owner's wallet, in a row: made up, and in mixed case, the case
 * EIP-55's checksum gives its digits, as the repo's check of its files
 * asks of an address it writes.
 */
export const WALLET = "0xabCDeF0123456789AbcdEf0123456789aBCDEF01";

/** A pool the wallet trades with: made up. */
export const POOL = "0x2222222222222222222222222222222222222222";

/** HEX's contract on PulseChain. */
export const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** Wrapped PLS's contract on PulseChain. */
export const WPLS = "0xA1077a294dDE1B09bB078844df40758a5D0f9a27";

/** A transaction's hash: made up. */
export const HASH = `0x${"ab".repeat(32)}`;

/** Another transaction's hash: made up. */
export const OTHER_HASH = `0x${"cd".repeat(32)}`;

/** A wallet on an SVM chain: made up, 31 zero bytes then a 1, in base58. */
export const SVM_WALLET = "11111111111111111111111111111112";

/** A pool on an SVM chain: made up, 31 zero bytes then a 2, in base58. */
export const SVM_POOL = "11111111111111111111111111111113";

/** A transaction's signature on an SVM chain: made up, 63 zero bytes then a 1, in base58. */
export const SVM_SIGNATURE =
  "1111111111111111111111111111111111111111111111111111111111111112";

/** 2026-03-15 11:38:05 UTC, in seconds since 1970. */
export const MARCH_15 = 1773574685;

/**
 * The template, as a path.
 *
 * @returns {string} `test/fixtures/summ-template.csv`
 */
export function summTemplate() {
  return fileURLToPath(
    new URL("../fixtures/summ-template.csv", import.meta.url),
  );
}

/**
 * The template's header.
 *
 * @returns {string} Its first line
 */
export function summHeader() {
  return readTemplateHeader(summTemplate());
}

/**
 * The shipped settings, with a made-up chain whose hashes and addresses
 * are in the SVM style, and whose own coin is `TST`.
 *
 * @returns {object} The settings
 */
export function testSettings() {
  const shipped = readSummCsvSettings();
  return {
    ...shipped,
    chains: {
      ...shipped.chains,
      svmchain: { ownCoin: "TST", style: "svm" },
    },
  };
}

/**
 * A row that passes every rule: HEX received as income on PulseChain,
 * changed by what the test gives.
 *
 * @param {object} [changes] - The values to set in place of the row's
 * @returns {object} The row
 */
export function tokenRow(changes = {}) {
  return {
    timestamp: MARCH_15,
    type: "income",
    baseCurrency: "HEX",
    baseAmount: { raw: 8355037234293n, decimals: 8 },
    from: POOL,
    to: WALLET,
    blockchain: "pulsechain",
    id: HASH,
    description: "Fees collected from a 9mm V3 position",
    contractAddress: HEX,
    ...changes,
  };
}
