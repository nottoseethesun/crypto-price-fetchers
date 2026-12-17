#!/usr/bin/env node
/**
 * crypto-price-filler's command line: `node bin/end-user/crypto-price-filler.js`,
 * or the command `crypto-price-filler` the package on npm gives.
 * @module bin/end-user/crypto-price-filler
 *
 * What: prices each row of a CSV file, as crypto-price-filler, the package
 * in `fetch-from-any-exchange/crypto-price-filler/`, does;
 * `--help` gives its options, examples and exit codes.
 *
 * How: loading the package's `index.js` runs it, with this process's
 * arguments, after the run is set to end quietly when the program reading
 * its output stops reading. The package's own imports resolve from its own
 * folder's packages.
 * A run stops, with exit code 1, while the clone holds a file of the
 * user's, naming it and the program that moves it, unless it asks for a
 * help (`leftInCloneStop`, `util/migration/files-left-in-clone.js`).
 */

import { fileURLToPath } from "node:url";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import { ownFolder } from "../../lib/own-folder.js";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import { leftInCloneStop } from "../../util/migration/files-left-in-clone.js";

endQuietlyWhenOutputCloses();
const left = leftInCloneStop(
  process.argv,
  fileURLToPath(new URL("../..", import.meta.url)),
  CLONE_FILES,
  ownFolder(),
);
if (left === null) {
  await import("../../fetch-from-any-exchange/crypto-price-filler/index.js");
} else {
  process.stderr.write(`Error: ${left}\n`);
  process.exitCode = 1;
}
