/**
 * Runs actionlint, the checker of GitHub Actions workflow files, from its
 * official release, checked against the SHA-256 this repo pins: the bin
 * `run-actionlint`.
 * @module actionlint
 *
 * What: actionlint (rhysd/actionlint) reads a repo's workflow files in
 * `.github/workflows/` and reports mistakes in their syntax, their
 * expressions and the scripts their steps run. Its author publishes it as
 * a program built for each system. `run-actionlint` takes the release
 * `release.js` names, which the steps of `lib/pinned-release.js` download,
 * check and keep in `node_modules/.cache/actionlint/` of the project it
 * runs in, then runs the program on the files given and exits with its
 * exit code. With `--check` it runs nothing: it downloads every archive
 * `release.js` names and checks each SHA-256 and its program's, the check
 * `npm run audit:actionlint` runs beside npm audit, which covers only what
 * npm installs.
 *
 * Fit: `bin/run-actionlint.js` is the bin. This repo's
 * `npm run lint` runs it on `.github/workflows/*.yml`, and its
 * `npm run audit:deps` runs it with `--check`.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { Command, CommanderError } from "commander";
import {
  DOWNLOAD_LIMIT_MS,
  DOWNLOAD_TRIES,
  runPinnedProgram,
} from "../lib/pinned-release.js";
import { fetchOnOwnConnection } from "../lib/fetch-on-own-connection.js";
import { ACTIONLINT } from "./release.js";

/** What the help says after the options: examples and exit codes. */
const HELP_AFTER = `
The first run downloads actionlint ${ACTIONLINT.version} for this system from
its GitHub release, checks the archive's SHA-256, and the program's in it,
against those written in crypto-price-fetchers' actionlint/release.js, and
keeps the program in node_modules/.cache/actionlint/. Later runs check the
kept program's SHA-256 again and run it, or download it again when it has
changed. A download with no answer within ${DOWNLOAD_LIMIT_MS / 1000} seconds is stopped
and tried again over a new connection, ${DOWNLOAD_TRIES} tries in all, and is then
counted as failed.

Examples:
  From crypto-price-fetchers' top folder, check its workflow files, as npm
  run lint does:
    $ node bin/run-actionlint.js .github/workflows/*.yml
  Check one workflow file:
    $ node bin/run-actionlint.js .github/workflows/ci.yml
  Check every archive of the release, and its program, against their
  SHA-256, running nothing, as npm run audit:actionlint does:
    $ node bin/run-actionlint.js --check
  From the top folder of a project that installs crypto-price-fetchers,
  check its workflow files, as its npm run lint does:
    $ node_modules/.bin/run-actionlint .github/workflows/*.yml

Exit codes: actionlint's own. 1 also when an option run-actionlint does
not take is typed, an archive cannot be downloaded, its SHA-256 or its
program's differs, or the release has no archive for this system; 0 for
--check when every archive and program matches.`;

/**
 * Runs the command line of `run-actionlint`, declared with commander.
 *
 * @param {string[]} argv - The arguments, as `process.argv`
 * @param {Object} [options] - What it uses, for tests
 * @param {function(string, Object): Promise<Response>} [options.fetch] - Does a download: by default, over a connection of its own
 * @param {import('../lib/pinned-release.js').PinnedRelease} [options.release] - The release
 * @param {string} [options.cacheTop] - The folder that keeps each version's program
 * @param {string} [options.platform] - Node's name of the system
 * @param {string} [options.arch] - Node's name of the processor
 * @param {number} [options.limitMs] - How long a download may take
 * @param {function(string, string[]): {status: ?number, error?: Error}} [options.run] - Runs the program on the files
 * @param {{write: function(string): void}} [options.stdout] - Takes what it prints
 * @param {{write: function(string): void}} [options.stderr] - Takes its messages
 * @returns {Promise<number>} The exit code
 */
export async function runActionlint(
  argv,
  {
    fetch = fetchOnOwnConnection,
    release = ACTIONLINT,
    cacheTop = path.join(process.cwd(), "node_modules", ".cache", "actionlint"),
    platform = process.platform,
    arch = process.arch,
    limitMs = DOWNLOAD_LIMIT_MS,
    run = (program, files) => spawnSync(program, files, { stdio: "inherit" }),
    stdout = process.stdout,
    stderr = process.stderr,
  } = {},
) {
  let exitCode = 0;
  const program = new Command()
    .name("run-actionlint")
    .description(
      "Checks GitHub Actions workflow files with actionlint, from its official release, whose SHA-256 this repo pins.",
    )
    .argument("[files...]", "the workflow files to check")
    .option(
      "--check",
      "download every archive of the release and check its SHA-256 and its program's, running nothing",
    )
    .exitOverride()
    .configureOutput({
      writeOut: (text) => stdout.write(text),
      writeErr: (text) => stderr.write(text),
    })
    .addHelpText("after", HELP_AFTER)
    .action(async (files, options) => {
      exitCode = await runPinnedProgram({
        release,
        check: options.check === true,
        args: files,
        cacheTop,
        platform,
        arch,
        fetch,
        limitMs,
        run,
        stdout,
        stderr,
      });
    });
  try {
    await program.parseAsync(argv);
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    throw thrown;
  }
  return exitCode;
}
