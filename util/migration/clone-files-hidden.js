/**
 * What a test hands a program it starts, so the program finds none of a
 * project's files of a user's left in a clone's folders: the preload to
 * load, and the environment variable that preload reads.
 * @module util/migration/clone-files-hidden
 *
 * What: a program stops while a clone holds a file of a user's that it
 * would read (`leftInCloneProblem`, `files-left-in-clone.js`), and a
 * developer's clone may hold such files. A test starts the program with
 * `CLONE_FILES_HIDDEN_PRELOAD` in `node --import`, or in `NODE_OPTIONS`,
 * and `cloneFilesHidden`'s variable in its environment, so the program
 * finds none of them, and the run goes as in a clone that holds none, as
 * CI's checkout holds none. Loaded before crypto-price-fetchers' preload
 * of stand-in settings (`lib/stand-in-settings.js`), whose stand-ins are
 * found first, it lets a test hand a program such a file through a
 * stand-in.
 *
 * How: nothing runs as this module loads but working out the preload's
 * path from this file's own.
 *
 * Fit: it serves a one-time migration, so it is in `util/migration/`.
 * The tests of this repo and of the projects that install it import it as
 * `crypto-price-fetchers/util/migration/clone-files-hidden`.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

/** The preload that hides a clone's files of a user's, for `node --import`. */
export const CLONE_FILES_HIDDEN_PRELOAD = fileURLToPath(
  new URL("./clone-files-hidden-preload.js", import.meta.url),
);

/**
 * The environment variable that hands a program, run with
 * `CLONE_FILES_HIDDEN_PRELOAD`, the files it is not to find.
 *
 * @param {string} cloneTop - The clone's top folder
 * @param {string[]} files - The project's files of a user's, each by its path from the top folder
 * @returns {{CLONE_FILES_HIDDEN: string}} The variable, to lay into the program's environment
 */
export function cloneFilesHidden(cloneTop, files) {
  return {
    CLONE_FILES_HIDDEN: JSON.stringify(
      files.map((file) => path.resolve(cloneTop, file)),
    ),
  };
}
