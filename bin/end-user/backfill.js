#!/usr/bin/env node
/**
 * crypto-price-filler's backfill: `node bin/end-user/backfill.js`, or the
 * command `crypto-price-backfill` the package on npm gives.
 * @module bin/end-user/backfill
 *
 * What: fills the prices crypto-price-filler marked `Error` in a CSV file
 * it wrote, from the nearest priced rows, asking no service; `--help`
 * gives its options, examples and exit codes.
 *
 * How: runs `backfillCommandLine` of the package's `backfill.js`, after the
 * run is set to end quietly when the program reading its output stops
 * reading.
 * A run stops, with exit code 1, while the clone holds a file of the
 * user's, naming it and the program that moves it, unless it asks for a
 * help (`leftInCloneStop`, `util/migration/files-left-in-clone.js`).
 */

import { fileURLToPath } from "node:url";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import { ownFolder } from "../../lib/own-folder.js";
import { backfillCommandLine } from "../../fetch-from-any-exchange/crypto-price-filler/backfill.js";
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
  await backfillCommandLine();
} else {
  process.stderr.write(`Error: ${left}\n`);
  process.exitCode = 1;
}
