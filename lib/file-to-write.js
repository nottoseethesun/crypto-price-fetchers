/**
 * Checks the option that names a file a command line will write, as
 * commander parses it.
 * @module lib/file-to-write
 *
 * What: a run that writes a file only at its end can spend its time,
 * and its requests to a service, before a mistake in the file's name
 * stops it. `fileToWriteArgument`, given to commander as the option's
 * parser, refuses such a mistake at once, with commander's
 * `InvalidArgumentError`, so commander names the option: an empty name,
 * as a shell gives for a variable that is not set; a file in a folder
 * that does not exist; a file in a folder that exists but takes no new
 * file, which `newFileRefusal` (`lib/new-file.js`) tells by making one
 * there and removing it; and, when something is already at the path, a
 * folder, a link that leads nowhere, through which a write would make a
 * file wherever the link points, and a file that cannot be written over,
 * such as a read-only one, which Node's `fs.accessSync` tells, with
 * `W_OK`. Root writes over a file whatever its modes, so for root a
 * read-only file passes.
 *
 * Fit: summ-csv's `--out`, crypto-price-filler's `--output`, its
 * backfill's `--output` and its Summ price filler's `--output` take it; the package exports it as
 * `crypto-price-fetchers/lib/file-to-write` for the projects that install
 * this repo.
 */

import fs from "node:fs";
import path from "node:path";
import { InvalidArgumentError } from "commander";
import { newFileRefusal } from "./new-file.js";

/**
 * Why what is already at a path cannot be written over, in the words
 * commander prints after the option's name, the folder it is in being
 * one that takes a new file.
 *
 * @param {string} value - The path
 * @returns {?string} The words, or null when nothing is there or it is a
 *   file that can be written over
 */
function writtenOverRefusal(value) {
  let found;
  try {
    found = fs.lstatSync(value, { throwIfNoEntry: false });
  } catch (thrown) {
    return `It cannot be written (${thrown.code}).`;
  }
  if (found === undefined) return null;
  let entry;
  try {
    entry = fs.statSync(value);
  } catch (thrown) {
    return `It is a link that leads nowhere (${thrown.code}).`;
  }
  if (entry.isDirectory()) return "It is a folder, not a file.";
  try {
    fs.accessSync(value, fs.constants.W_OK);
  } catch (thrown) {
    return `It is a file that cannot be written over (${thrown.code}).`;
  }
  return null;
}

/**
 * Reads the option of a file to write: a path in a folder that exists
 * and takes a new file, at which nothing is yet, or a file that can be
 * written over.
 *
 * @param {string} value - The option's text
 * @returns {string} The path, as given
 * @throws {InvalidArgumentError} When it is empty, its folder does not
 *   exist or takes no new file, or what is already at the path is a
 *   folder, a link that leads nowhere or a file that cannot be written
 *   over
 */
export function fileToWriteArgument(value) {
  if (value === "") throw new InvalidArgumentError("It names no file.");
  const folder = path.dirname(path.resolve(value));
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory())
    throw new InvalidArgumentError(`Its folder, ${folder}, does not exist.`);
  const refusal = newFileRefusal(folder);
  if (refusal !== null)
    throw new InvalidArgumentError(
      `Its folder, ${folder}, takes no new file (${refusal}).`,
    );
  const writtenOver = writtenOverRefusal(value);
  if (writtenOver !== null) throw new InvalidArgumentError(writtenOver);
  return value;
}
