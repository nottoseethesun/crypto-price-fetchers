/**
 * Preload for tests: makes a program a test starts, in a child process,
 * find none of the files of a user's that a clone kept in its own
 * folders.
 * @module util/migration/clone-files-hidden-preload
 *
 * What: a test starts `node --import <this file> <program> ...`, or puts
 * the import in `NODE_OPTIONS`, with `CLONE_FILES_HIDDEN` in the child's
 * environment (`clone-files-hidden.js`): a JSON array of files, each by
 * its full path. Whether the computer holds one of them or not,
 * `fs.existsSync` says it is not there, as a program asks before it stops
 * on a file left in the clone (`files-left-in-clone.js`). So a run goes
 * the same way in a clone that still holds such files, as a developer's
 * may, as in one that holds none.
 *
 * How: a file is known by its full path through any link on its way, so a
 * program a test runs through a link to its folder finds none of them
 * either. The swap is made as this file loads, as a preload's must be,
 * and `syncBuiltinESMExports` hands it to a module that imports
 * `existsSync` by name. Loaded before the preload of stand-in settings
 * (`lib/stand-in-settings-preload.js`), whose `existsSync` asks this one
 * for every file it does not stand in for, a stand-in is still found.
 *
 * Fit: no test's own process imports this file; `clone-files-hidden.js`
 * names it for `--import`, for the tests of this repo and of the projects
 * that install it.
 */

import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The call the swap below replaces, kept to answer every other file, and
 * to find a file's full path without asking the swap.
 */
const { existsSync } = fs;

/**
 * A file's full path through any link on its way: the file's own when the
 * computer holds it, else its folder's with its name.
 *
 * @param {string|URL} file - The file, as a call names it
 * @returns {string} Its full path
 */
function realPathOf(file) {
  const asPath = path.resolve(
    file instanceof URL ? fileURLToPath(file) : String(file),
  );
  if (existsSync(asPath)) return fs.realpathSync(asPath);
  const folder = path.dirname(asPath);
  return existsSync(folder)
    ? path.join(fs.realpathSync(folder), path.basename(asPath))
    : asPath;
}

/** Each file hidden, by its full path. */
const HIDDEN = new Set(
  JSON.parse(process.env.CLONE_FILES_HIDDEN ?? "[]").map(realPathOf),
);

/*-
 *  TEST-ONLY global swap: a program asks `fs.existsSync` whether its
 *  clone holds a file of a user's, at paths fixed from its own files, and
 *  offers no seam for it. This file runs only in a process a test starts,
 *  so the swap is never seen outside that process, and it ends with the
 *  process.
 */
fs.existsSync = (file) => !HIDDEN.has(realPathOf(file)) && existsSync(file);
syncBuiltinESMExports();
