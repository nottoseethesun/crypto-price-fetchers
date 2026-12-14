/**
 * The files `npm pack` puts in this repo's package, for the tests that
 * check that a part ships to the projects that install the package.
 * @module test/helpers/packed-files
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

/**
 * The paths of the files `npm pack --dry-run` lists for the repo's
 * package, read from its JSON, which npm 12 prints as an object of each
 * package packed, by its name, and npm 11 as an array of them.
 *
 * @returns {string[]} Each file's path, from the package's top folder
 */
export function packedFiles() {
  const printed = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json"], {
      cwd: path.resolve(import.meta.dirname, "..", ".."),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  const [packed] = Array.isArray(printed) ? printed : Object.values(printed);
  return packed.files.map((file) => file.path);
}
