/**
 * The files of a user's that a clone of a project kept in its own
 * folders: finding them, the problem that stops a program that would read
 * one, and their move to the folder of the user's own files, where the
 * project's programs read them now.
 * @module util/migration/files-left-in-clone
 *
 * What: a project's programs once read a user's settings and keys beside
 * their code, in a clone's folders, and now read them from the folder of
 * the user's own files, the project's folder in the home folder
 * (`settingsFolder`, `lib/home-folders.js`). A file's path from the
 * clone's top folder is its path from that folder too. Each function
 * takes the project's list of such files, as paths from its top folder.
 * `filesLeftInClone` finds those left in a clone; `leftInCloneProblem`
 * words the problem that stops a program that would read one, naming the
 * project's migrate program, `node bin/migrate-to-config-under-home-dir.js`,
 * and `leftInCloneStop` gives it for a run that asks for more than a help,
 * which reads no file of the user's, so the help still prints;
 * `moveFilesLeftInClone` moves each to the same path in the folder of the
 * user's own files, or none when any is there already: each is copied
 * without writing over a file, which keeps its mode, such as a key file's
 * 600, then removed. `runMigration` is that program's command line.
 *
 * How: nothing runs as this module loads.
 *
 * Fit: it serves a one-time migration, so it is in `util/migration/`,
 * apart from `lib/`. This repo's programs and those of the projects that
 * install it import it as
 * `crypto-price-fetchers/util/migration/files-left-in-clone`; the tests
 * hide such files from the programs they start
 * (`clone-files-hidden.js`).
 */

import fs from "node:fs";
import path from "node:path";
import { Command, CommanderError } from "commander";
import { messageOf } from "../../lib/message-of.js";

/** The command that moves the files, run in the clone's top folder. */
export const MIGRATE_COMMAND = "node bin/migrate-to-config-under-home-dir.js";

/**
 * The files of a project's list that a clone holds.
 *
 * @param {string} cloneTop - The clone's top folder
 * @param {string[]} files - The project's files of a user's, each by its path from the top folder
 * @returns {string[]} Each file the clone holds, by its full path
 */
export function filesLeftInClone(cloneTop, files) {
  return files
    .map((file) => path.join(cloneTop, file))
    .filter((file) => fs.existsSync(file));
}

/**
 * The problem that stops a program that would read one of the files while
 * the clone holds it, since the program reads them from the folder of the
 * user's own files.
 *
 * @param {string} cloneTop - The clone's top folder
 * @param {string[]} files - The files the program reads, each by its path from the top folder
 * @param {string} ownTop - The folder of the user's own files
 * @returns {?string} The problem, naming each file left and the migrate program; null when none is left
 */
export function leftInCloneProblem(cloneTop, files, ownTop) {
  const left = filesLeftInClone(cloneTop, files);
  if (left.length === 0) return null;
  const are = left.length === 1 ? "is" : "are";
  return `${left.join(", ")} ${are} no longer read: the programs read your files from ${ownTop}. Run ${MIGRATE_COMMAND} in the clone's top folder to move them there.`;
}

/**
 * The problem that stops a run of a program while the clone holds one of
 * the files: none for a run that asks for a help, with `-h` or `--help`,
 * which reads no file of the user's, so the help still prints.
 *
 * @param {string[]} argv - The run's arguments, shaped as `process.argv`
 * @param {string} cloneTop - The clone's top folder
 * @param {string[]} files - The files the program reads, each by its path from the top folder
 * @param {string} ownTop - The folder of the user's own files
 * @returns {?string} The problem (`leftInCloneProblem`); null when none is left, or the run asks for a help
 */
export function leftInCloneStop(argv, cloneTop, files, ownTop) {
  const asksForHelp = argv
    .slice(2)
    .some((arg) => arg === "-h" || arg === "--help");
  return asksForHelp ? null : leftInCloneProblem(cloneTop, files, ownTop);
}

/**
 * Moves each file the clone holds to the same path in the folder of the
 * user's own files, or none when any is there already.
 *
 * @param {string} cloneTop - The clone's top folder
 * @param {string[]} files - The project's files of a user's, each by its path from the top folder
 * @param {string} ownTop - The folder of the user's own files
 * @returns {{moved: Array<{from: string, to: string}>, refused: Array<{from: string, to: string}>}} The moves made, or, when any file is there already, none, and each such file
 */
export function moveFilesLeftInClone(cloneTop, files, ownTop) {
  const moves = filesLeftInClone(cloneTop, files).map((from) => ({
    from,
    to: path.join(ownTop, path.relative(cloneTop, from)),
  }));
  const refused = moves.filter(({ to }) => fs.existsSync(to));
  if (refused.length > 0) return { moved: [], refused };
  for (const { from, to } of moves) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    fs.rmSync(from);
  }
  return { moved: moves, refused: [] };
}

/**
 * The help's closing text: the files the program moves, where to, an
 * example and the exit codes.
 *
 * @param {{files: string[], ownFolder: string}} project - The project's files of a user's, and the folder of the user's own files
 * @returns {string} The text
 */
function migrationHelpAfter({ files, ownFolder }) {
  return `
The files it moves, each from the clone's top folder to the same path in
${ownFolder}:
${files.map((file) => `  ${file}`).join("\n")}
When any of them is there already, it moves none, and names each, so you
keep the one you want.

Examples:
  Move the files, in the clone's top folder:
    $ ${MIGRATE_COMMAND}

Exit codes:
  0  the files were moved, or none was left in the clone's folders
  1  a file was there already, so none was moved, or a move failed
`;
}

/**
 * Moves the files and says what it did.
 *
 * @param {{projectTop: string, files: string[], ownFolder: string}} project - The project
 * @param {{stdout: {write: function(string): void}, stderr: {write: function(string): void}}} io - Where the lines go
 * @returns {number} The exit code
 */
function migrate({ projectTop, files, ownFolder }, io) {
  const { moved, refused } = moveFilesLeftInClone(projectTop, files, ownFolder);
  for (const { from, to } of refused) {
    io.stderr.write(`Error: ${to} is there already, so ${from} stays.\n`);
  }
  if (refused.length > 0) {
    io.stderr.write("No file was moved.\n");
    return 1;
  }
  if (moved.length === 0) {
    io.stdout.write("No file of yours is left in the clone's folders.\n");
  }
  for (const { from, to } of moved) io.stdout.write(`Moved ${from} to ${to}\n`);
  return 0;
}

/**
 * Runs the migrate program's command line, in process: each project's
 * `bin/migrate-to-config-under-home-dir.js` calls it.
 *
 * @param {string[]} argv - The arguments, shaped as `process.argv`
 * @param {Object} project - The project
 * @param {string} project.projectTop - The clone's top folder
 * @param {string[]} project.files - The project's files of a user's, each by its path from the top folder
 * @param {string} project.ownFolder - The folder of the user's own files
 * @param {Object} [deps] - What a test replaces
 * @param {{write: function(string): void}} [deps.stdout=process.stdout] - Where the moves go
 * @param {{write: function(string): void}} [deps.stderr=process.stderr] - Where problems go
 * @returns {Promise<number>} The exit code
 */
export async function runMigration(argv, project, deps = {}) {
  const io = {
    stdout: deps.stdout ?? process.stdout,
    stderr: deps.stderr ?? process.stderr,
  };
  let exitCode = 0;
  const program = new Command()
    .name("migrate-to-config-under-home-dir")
    .description(
      `Moves the files of yours that a clone of the project kept in its own folders to ${project.ownFolder}, where its programs read them now: each to the same path, or none when any is there already.`,
    )
    .exitOverride()
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    })
    .addHelpText("after", migrationHelpAfter(project))
    .allowExcessArguments(false)
    .action(() => {
      exitCode = migrate(project, io);
    });
  try {
    await program.parseAsync(argv);
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    io.stderr.write(`Error: ${messageOf(thrown)}\n`);
    return 1;
  }
  return exitCode;
}
