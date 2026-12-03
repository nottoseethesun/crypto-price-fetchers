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
 * text each is to give. Whether the computer holds one of those files or
 * not, a read of it with `fs.readFileSync` gives that text, and
 * `fs.existsSync` says it is there, as a tool that notes a missing
 * `config.json` asks first. So a test hands a tool settings of its own
 * without writing a file of the repo, an empty object's text for a tool's
 * `config.json` keeps the owner's from being read, and a run goes the same
 * way on a computer that holds no `config.json`, as CI's checkout holds
 * none.
 *
 * How: a file is known by its full path through any link on its way, so a
 * tool a test runs through a link to its folder, as a test of a start file
 * makes one, reads the test's text too. The swaps are made as this file
 * loads, as a preload's must be, and `syncBuiltinESMExports` hands them to
 * a module that imports `readFileSync` or `existsSync` by name.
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
 * The calls the swaps below replace, kept to answer every file the test
 * does not stand in for, and to find a file's full path without asking a
 * swap, which would ask it again.
 */
const { existsSync, readFileSync } = fs;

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
  if (existsSync(asPath)) return fs.realpathSync(asPath);
  const folder = path.dirname(asPath);
  return existsSync(folder)
    ? path.join(fs.realpathSync(folder), path.basename(asPath))
    : asPath;
}

/** Each file the test stands in for, by its full path, with the text it gives. */
const STAND_INS = new Map(
  Object.entries(JSON.parse(process.env.STAND_IN_SETTINGS ?? "{}")).map(
    ([file, text]) => [realPathOf(file), text],
  ),
);

/*-
 *  TEST-ONLY global swaps: the tools read their settings with
 *  `fs.readFileSync`, through `readSettingsFile` (`lib/settings-file.js`),
 *  at paths fixed beside their own files, a tool that notes a missing
 *  `config.json` asking first with `fs.existsSync` whether it is there,
 *  and offer no seam for them. This file runs only in a child process a
 *  test starts, so the swaps are never seen outside that process, and they
 *  end with the process.
 */
fs.readFileSync = (file, ...rest) =>
  STAND_INS.get(realPathOf(file)) ?? readFileSync(file, ...rest);
fs.existsSync = (file) => {
  if (STAND_INS.has(realPathOf(file))) return true;
  return existsSync(file);
};
syncBuiltinESMExports();
