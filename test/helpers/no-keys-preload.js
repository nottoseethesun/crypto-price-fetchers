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
 *
 * `XDG_CONFIG_HOME` names a folder that is never written, so no program
 * finds a file in the folder of the user's own files, the owner's own
 * (`lib/own-folder.js`). And `NODE_OPTIONS` loads, in each test file's
 * process and in every program a test starts with this process's
 * environment, the preload that hides the files of a user's that a clone
 * may hold (`util/migration/clone-files-hidden.js`), so no program stops
 * on one the owner's clone holds; a test that sets `NODE_OPTIONS` itself
 * names that preload too.
 */

import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import {
  CLONE_FILES_HIDDEN_PRELOAD,
  cloneFilesHidden,
} from "../../util/migration/clone-files-hidden.js";

/** The repo's top folder, two above this one. */
const REPO_TOP = fileURLToPath(new URL("../..", import.meta.url));

/** The hiding preload's import, as `NODE_OPTIONS` names it. */
const HIDE = `--import=${CLONE_FILES_HIDDEN_PRELOAD}`;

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
process.env.XDG_CONFIG_HOME = path.join(
  os.tmpdir(),
  "crypto-price-fetchers-test-no-config-home",
);
Object.assign(process.env, cloneFilesHidden(REPO_TOP, CLONE_FILES));
const options = process.env.NODE_OPTIONS ?? "";
if (!options.includes(HIDE)) {
  process.env.NODE_OPTIONS = `${options} ${HIDE}`.trim();
}
