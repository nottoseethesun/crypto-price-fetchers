/**
 * The environment a test gives a program it starts.
 * @module test/helpers/child-environment
 *
 * A program started with no environment named gets the terminal's whole
 * one, and with it `API_KEYS_PASSWORD`, the key store's password, in a
 * terminal that has unlocked the keys. `childEnvironment` gives the
 * terminal's environment without that variable, and with
 * `API_KEYS_FILE_PATH` naming a key file of the tests' own, which is never
 * written, so a program a test starts finds neither the owner's keys nor
 * the password that opens them.
 */

import os from "node:os";
import path from "node:path";

/** A key file of the tests' own, in the temp folder, which no test writes. */
const NO_KEYS_FILE = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-api-keys.json",
);

/**
 * The environment for a program a test starts.
 *
 * @returns {Object<string, string>} The terminal's environment, without `API_KEYS_PASSWORD` and with `API_KEYS_FILE_PATH` naming a key file that does not exist
 */
export function childEnvironment() {
  const env = { ...process.env, API_KEYS_FILE_PATH: NO_KEYS_FILE };
  delete env.API_KEYS_PASSWORD;
  return env;
}
