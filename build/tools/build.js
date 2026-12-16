/**
 * The build step of crypto-price-fetchers: `npm run build apps-script`.
 * @module build/tools/build
 *
 * What: gives the Sheets scripts as the sheet should run them, joined into
 * one file with the user's saved api keys set in it, on the clipboard
 * or in `dist/apps-script/`; `--help` gives the rest.
 *
 * How: the build is `apps-script-build/`'s, beside this file, run with the
 * repo's top folder, two folders up, and the folder of the user's own
 * files (`lib/own-folder.js`), which holds the user's settings and keys.
 * A run stops, with exit code 1, while the clone holds a file of the
 * user's, naming it and the program that moves it, unless it asks for a
 * help (`leftInCloneStop`, `util/migration/files-left-in-clone.js`).
 */

import { fileURLToPath } from "node:url";
import { runBuild } from "./apps-script-build/index.js";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import { ownFolder } from "../../lib/own-folder.js";
import { CLONE_FILES } from "../../util/migration/clone-files.js";
import { leftInCloneStop } from "../../util/migration/files-left-in-clone.js";

/** The repo's top folder, two above this one. */
const PROJECT_TOP = fileURLToPath(new URL("../..", import.meta.url));

endQuietlyWhenOutputCloses();

const left = leftInCloneStop(
  process.argv,
  PROJECT_TOP,
  CLONE_FILES,
  ownFolder(),
);
if (left === null) {
  process.exitCode = await runBuild(process.argv, {
    projectTop: PROJECT_TOP,
    ownFolder: ownFolder(),
  });
} else {
  process.stderr.write(`Error: ${left}\n`);
  process.exitCode = 1;
}
