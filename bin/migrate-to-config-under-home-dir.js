/**
 * Moves the files of a user's that a clone of crypto-price-fetchers kept
 * in its own folders to the folder of the user's own files, where every
 * program reads them now: `node bin/migrate-to-config-under-home-dir.js`,
 * run in the clone's top folder.
 * @module bin/migrate-to-config-under-home-dir
 *
 * What: each start file in `bin/end-user/`, and the build, stops while the
 * clone holds one of the files (`util/migration/clone-files.js`), and
 * names this program. It moves each to the same path in the folder of the
 * user's own files (`lib/own-folder.js`), and prints each move; when any
 * file is there already, it moves none, and names each, for the user to
 * keep the one wanted (`runMigration`,
 * `util/migration/files-left-in-clone.js`).
 *
 * Fit: only a clone has such files, so the package on npm does not ship
 * this program.
 */

import { fileURLToPath } from "node:url";
import { endQuietlyWhenOutputCloses } from "../lib/closed-output.js";
import { ownFolder } from "../lib/own-folder.js";
import { CLONE_FILES } from "../util/migration/clone-files.js";
import { runMigration } from "../util/migration/files-left-in-clone.js";

endQuietlyWhenOutputCloses();

process.exitCode = await runMigration(process.argv, {
  projectTop: fileURLToPath(new URL("..", import.meta.url)),
  files: CLONE_FILES,
  ownFolder: ownFolder(),
});
