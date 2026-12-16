/**
 * Vitest's settings for crypto-price-filler's tests.
 * @file vitest.config.js
 *
 * The tests run with `API_KEYS_FILE_PATH` naming a key file that does not
 * exist, and with `API_KEYS_PASSWORD` empty, so neither a test nor a run of
 * the command line a test starts finds the owner's saved CoinGecko key or
 * the password a terminal keeps for it. A test of the key itself saves a
 * key file of its own and names that one. `PROJECT_CONFIG_FILE_PATH`
 * names a settings file that does not exist in place of the repo's top
 * `config.json`, the owner's own, so the key store reads only the shipped
 * `config-example.json`, and no test passes or fails on the owner's
 * settings. `XDG_CONFIG_HOME` names a folder that is never written, so no
 * program finds a file in the folder of the user's own files, the
 * owner's own (`lib/own-folder.js`), and `NODE_OPTIONS` loads, in every
 * program a test starts, the preload that hides the files of a user's
 * that a clone may hold (`util/migration/clone-files-hidden.js`), so no
 * program stops on one the owner's clone holds.
 *
 * A run with coverage fails below 80% of lines covered.
 */

import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import {
  CLONE_FILES_HIDDEN_PRELOAD,
  cloneFilesHidden,
} from "../../util/migration/clone-files-hidden.js";

/** The repo's top folder, two above this one. */
const REPO_TOP = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  test: {
    env: {
      API_KEYS_FILE_PATH: fileURLToPath(
        new URL("./tests/no-api-keys-saved/api-keys.json", import.meta.url),
      ),
      API_KEYS_PASSWORD: "",
      PROJECT_CONFIG_FILE_PATH: fileURLToPath(
        new URL("./tests/no-owner-settings/config.json", import.meta.url),
      ),
      XDG_CONFIG_HOME: fileURLToPath(
        new URL("./tests/no-owner-settings/config-home", import.meta.url),
      ),
      ...cloneFilesHidden(REPO_TOP, CLONE_FILES),
      NODE_OPTIONS: `--import=${CLONE_FILES_HIDDEN_PRELOAD}`,
    },
    coverage: { thresholds: { lines: 80 } },
  },
});
