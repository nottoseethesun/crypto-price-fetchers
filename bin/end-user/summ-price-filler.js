#!/usr/bin/env node
/**
 * The Summ price filler's command line: `npm run summ-price-filler`, or
 * `node bin/end-user/summ-price-filler.js`, from the repo's top folder.
 * @module bin/end-user/summ-price-filler
 *
 * What: fills the USD reference prices of a csv file for Summ whose rows
 * hold many tokens, each row priced by its own token at its own time, and
 * writes the file again through summ-csv; `--help` gives its options,
 * examples and exit codes.
 *
 * How: runs `runSummPriceFiller` of crypto-price-filler's
 * `summ-price-filler/command-line.js`, after the run is set to end
 * quietly when the program reading its output stops reading. The run
 * ends with exit code 1 until its file is written, so one that stops
 * early never ends with the 0 of a file written. The package's own
 * imports resolve from its own folder's packages.
 * A run stops, with exit code 1, while the clone holds a file of the
 * user's, naming it and the program that moves it, unless it asks for a
 * help (`leftInCloneStop`, `util/migration/files-left-in-clone.js`).
 */

import { fileURLToPath } from "node:url";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import { ownFolder } from "../../lib/own-folder.js";
import { runSummPriceFiller } from "../../fetch-from-any-exchange/crypto-price-filler/summ-price-filler/command-line.js";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import { leftInCloneStop } from "../../util/migration/files-left-in-clone.js";

endQuietlyWhenOutputCloses();
process.exitCode = 1;
const left = leftInCloneStop(
  process.argv,
  fileURLToPath(new URL("../..", import.meta.url)),
  CLONE_FILES,
  ownFolder(),
);
if (left === null) {
  process.exitCode = await runSummPriceFiller(process.argv);
} else {
  process.stderr.write(`Error: ${left}\n`);
}
