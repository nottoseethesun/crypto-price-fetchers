/**
 * The environment a test gives a program it starts.
 * @module test/helpers/child-environment
 *
 * A program started with no environment named gets the terminal's whole
 * one, and with it `API_KEYS_PASSWORD`, the key store's password, in a
 * terminal that has unlocked the keys. `childEnvironment` gives the
 * terminal's environment without that variable, with
 * `API_KEYS_FILE_PATH` naming a key file of the tests' own, which is never
 * written, so a program a test starts finds neither the owner's keys nor
 * the password that opens them, and with `PROJECT_CONFIG_FILE_PATH`
 * naming a settings file of the tests' own, which is never written, in
 * place of the owner's top `config.json`, so the program reads only the
 * shipped `config-example.json`. `keyStoreEnvironment` gives the same two
 * files to the key store when a test calls it in its own thread with an
 * environment of its own.
 */

import os from "node:os";
import path from "node:path";

/** A key file of the tests' own, in the temp folder, which no test writes. */
const NO_KEYS_FILE = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-api-keys.json",
);

/** A project settings file of the tests' own, in the temp folder, which no test writes. */
const NO_CONFIG_FILE = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-config.json",
);

/**
 * The environment for a program a test starts.
 *
 * @returns {Object<string, string>} The terminal's environment, without `API_KEYS_PASSWORD`, with `API_KEYS_FILE_PATH` naming a key file that does not exist, and with `PROJECT_CONFIG_FILE_PATH` naming a settings file that does not exist
 */
export function childEnvironment() {
  const env = {
    ...process.env,
    API_KEYS_FILE_PATH: NO_KEYS_FILE,
    PROJECT_CONFIG_FILE_PATH: NO_CONFIG_FILE,
  };
  delete env.API_KEYS_PASSWORD;
  return env;
}

/**
 * The environment a test hands the key store in its own thread, in place
 * of the process's: the variables the test sets, over a key file and a
 * project settings file of the tests' own, which are never written, so
 * the key store reads only the project's shipped `config-example.json`
 * unless the test names a settings file of its own.
 *
 * @param {Object<string, string>} [env={}] - The variables the test sets, such as its key file in `API_KEYS_FILE_PATH`
 * @returns {Object<string, string>} The environment
 */
export function keyStoreEnvironment(env = {}) {
  return {
    API_KEYS_FILE_PATH: NO_KEYS_FILE,
    PROJECT_CONFIG_FILE_PATH: NO_CONFIG_FILE,
    ...env,
  };
}
