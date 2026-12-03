/**
 * Preload for tests: makes a program a test starts, in a child process,
 * read settings files of the test's own in place of the ones beside its
 * code.
 * @module lib/stand-in-settings-preload
 *
 * What: a tool reads its settings files beside its own files: its
 * `config-example.json`, which git keeps, and its `config.json`, the
 * owner's own, which no test may read. A test starts
 * `node --import <this file> <program> ...` with `STAND_IN_SETTINGS` in
 * the child's environment (`lib/stand-in-settings.js`): a JSON object
 * whose keys are files, each by its full path, and whose values are the
 * text each is to give. A read of one of those files with
 * `fs.readFileSync` gives that text, whether the computer holds the file
 * or not, so a test hands a tool settings of its own without writing a
 * file of the repo, and an empty object's text for a tool's `config.json`
 * keeps the owner's from being read.
 *
 * How: a file is known by its full path through any link on its way, so a
 * tool a test runs through a link to its folder, as a test of a start file
 * makes one, reads the test's text too. The swap is made as this file
 * loads, as a preload's must be, and `syncBuiltinESMExports` hands it to a
 * module that imports `readFileSync` by name.
 *
 * Fit: no test's own process imports this file; `lib/stand-in-settings.js`
 * names it for `--import`, for the tests of this repo and of the projects
 * that install it.
 */

import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A file's full path through any link on its way: the file's own when the
 * computer holds it, else its folder's with its name, so a file a test
 * stands in for, which the computer may not hold, is known wherever it is
 * read from.
 *
 * @param {string|URL} file - The file, as a read names it
 * @returns {string} Its full path
 */
function realPathOf(file) {
  const asPath = path.resolve(
    file instanceof URL ? fileURLToPath(file) : String(file),
  );
  if (fs.existsSync(asPath)) return fs.realpathSync(asPath);
  const folder = path.dirname(asPath);
  return fs.existsSync(folder)
    ? path.join(fs.realpathSync(folder), path.basename(asPath))
    : asPath;
}

/** Each file the test stands in for, by its full path, with the text it gives. */
const STAND_INS = new Map(
  Object.entries(JSON.parse(process.env.STAND_IN_SETTINGS ?? "{}")).map(
    ([file, text]) => [realPathOf(file), text],
  ),
);

const readFileSync = fs.readFileSync;

/*-
 *  TEST-ONLY global swap: the tools read their settings with
 *  `fs.readFileSync`, through `readSettingsFile` (`lib/settings-file.js`),
 *  at paths fixed beside their own files, and offer no seam for them. This
 *  file runs only in a child process a test starts, so the swap is never
 *  seen outside that process, and it ends with the process.
 */
fs.readFileSync = (file, ...rest) =>
  STAND_INS.get(realPathOf(file)) ?? readFileSync(file, ...rest);
syncBuiltinESMExports();
