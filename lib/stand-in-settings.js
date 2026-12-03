/**
 * What a test hands a program it starts, so the program reads settings
 * files of the test's own: the preload to load, and the environment
 * variable that preload reads.
 * @module lib/stand-in-settings
 *
 * What: `STAND_IN_SETTINGS_PRELOAD` is the file a test names to
 * `node --import` (`stand-in-settings-preload.js`), and `standInSettings`
 * gives `STAND_IN_SETTINGS`, the variable that preload reads: each file a
 * tool reads its settings from, by its full path, with the text the test
 * gives it. The text "{}" for a tool's `config.json` keeps the owner's own
 * from being read, so the run takes the tool's shipped defaults; text for
 * its `config-example.json` hands it shipped defaults of the test's own.
 * A command line's help, run through `helpOf` or `helpIntoClosedPipe`
 * (`lib/command-line-help.js`), takes the preload in `NODE_OPTIONS` and
 * the variable in the command line's `env`.
 *
 * How: nothing runs as this module loads but working out the preload's
 * path from this file's own, so a test's process that imports it is left
 * as it was.
 *
 * Fit: the tests of this repo and of the projects that install it, which
 * import it as `crypto-price-fetchers/lib/stand-in-settings`.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

/** The preload that hands a program the settings files a test gives, for `node --import`. */
export const STAND_IN_SETTINGS_PRELOAD = fileURLToPath(
  new URL("./stand-in-settings-preload.js", import.meta.url),
);

/**
 * The environment variable that hands a program, run with
 * `STAND_IN_SETTINGS_PRELOAD`, the settings files a test gives.
 *
 * @param {Object<string, string>} files - Each file the program reads its settings from, by its path, with the text it is to give
 * @returns {{STAND_IN_SETTINGS: string}} The variable, to lay into the program's environment
 */
export function standInSettings(files) {
  return {
    STAND_IN_SETTINGS: JSON.stringify(
      Object.fromEntries(
        Object.entries(files).map(([file, text]) => [path.resolve(file), text]),
      ),
    ),
  };
}
