/**
 * Preload for the top-level tests: takes the key store's password out of
 * each test process, and names a key file and a project settings file of
 * the tests' own.
 * @module test/helpers/no-keys-preload
 *
 * `npm test` and `npm run test:coverage` start Node's test runner with
 * `--import <this file>`, so it runs in each test file's process before
 * the file loads. A terminal that has unlocked the keys holds their
 * password in `API_KEYS_PASSWORD`, and a process hands its environment to
 * every program it starts: git, npm, a shell, or one of this repo's own.
 * With the variable gone from the test's process, nothing a test starts,
 * or a helper it calls starts, can be handed it; and `API_KEYS_FILE_PATH`
 * names a key file that is never written, so code that reads the
 * environment by itself finds no key of the owner's either. In the same
 * way, `PROJECT_CONFIG_FILE_PATH` names a settings file that is never
 * written in place of the project's top `config.json`, the owner's own,
 * so the key store reads only the shipped `config-example.json`, and no
 * test passes or fails on the owner's settings. A test that needs a
 * password, a key file or a settings file passes its own, as before.
 */

import os from "node:os";
import path from "node:path";

/*-
 *  TEST-ONLY change to the process's environment, made as this file
 *  loads: a preload has no entry point to wait for, and the change has to
 *  be in place before any test file loads. It lasts for the test process
 *  alone.
 */
delete process.env.API_KEYS_PASSWORD;
process.env.API_KEYS_FILE_PATH = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-api-keys.json",
);
process.env.PROJECT_CONFIG_FILE_PATH = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-config.json",
);
