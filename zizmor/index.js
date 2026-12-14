/**
 * Runs zizmor, the checker of GitHub Actions workflows for security
 * problems, from its official release, checked against the SHA-256 this
 * repo pins: the bin `run-zizmor`.
 * @module zizmor
 *
 * What: zizmor (zizmorcore/zizmor) reads a repo's workflow files and the
 * actions it defines and reports what an attacker could use: an action
 * named by a tag, which its owner can move to other code, rather than by
 * a commit; a permission broader than a job needs; a checkout that leaves
 * its credentials where a later step can read them; a cache that a
 * release reads and another workflow can write; an expression an outsider
 * controls, run as shell. Each finding has a severity: informational,
 * low, medium or high. Its author publishes it as a program built for each
 * system. `run-zizmor` takes the release `release.js` names, which the
 * steps of `lib/pinned-release.js` download, check and keep in
 * `node_modules/.cache/zizmor/` of the project it runs in, then runs the
 * program with `--offline` on the inputs given, so it asks GitHub nothing
 * and needs no token, and exits with its exit code. With `--min-severity`
 * zizmor reports only the findings of that severity or worse. With
 * `--check` it runs nothing: it downloads every archive `release.js` names
 * and checks each SHA-256 and its program's, the check
 * `npm run audit:zizmor` runs beside npm audit, which covers only what npm
 * installs.
 *
 * Fit: `bin/run-zizmor.js` is the bin. This repo's `npm run lint` runs it
 * with `--min-severity high` on the repo's top folder, and its
 * `npm run audit:deps` runs it with `--check`.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { Command, CommanderError, Option } from "commander";
import {
  DOWNLOAD_LIMIT_MS,
  DOWNLOAD_TRIES,
  runPinnedProgram,
} from "../lib/pinned-release.js";
import { fetchOnOwnConnection } from "../lib/fetch-on-own-connection.js";
import { ZIZMOR } from "./release.js";

/** zizmor's severities, least severe first: the values of `--min-severity`. */
export const SEVERITIES = Object.freeze([
  "informational",
  "low",
  "medium",
  "high",
]);

/** What the help says after the options: examples and exit codes. */
const HELP_AFTER = `
The first run downloads zizmor ${ZIZMOR.version} for this system from its
GitHub release, checks the archive's SHA-256, and the program's in it,
against those written in crypto-price-fetchers' zizmor/release.js, and
keeps the program in node_modules/.cache/zizmor/. Later runs check the
kept program's SHA-256 again and run it, or download it again when it has
changed. A download with no answer within ${DOWNLOAD_LIMIT_MS / 1000} seconds is stopped
and tried again over a new connection, ${DOWNLOAD_TRIES} tries in all, and is then
counted as failed.
zizmor runs with --offline: it asks GitHub nothing, so it needs no token,
and leaves out the audits that would ask.

Examples:
  From crypto-price-fetchers' top folder, check its workflows and actions,
  reporting only findings of high severity, as npm run lint does:
    $ node bin/run-zizmor.js --min-severity high .
  Check one workflow file, reporting every finding:
    $ node bin/run-zizmor.js .github/workflows/ci.yml
  Check every archive of the release, and its program, against their
  SHA-256, running nothing, as npm run audit:zizmor does:
    $ node bin/run-zizmor.js --check
  From the top folder of a project that installs crypto-price-fetchers,
  check its workflows and actions, as its npm run lint does:
    $ node_modules/.bin/run-zizmor --min-severity high .

Exit codes: zizmor's own: 0 when it reports no finding; from 10 to 14
when it does, by the severity of the worst it reports, 13 for medium and
14 for high; 2 when it refuses an argument; 3 when the inputs hold no
workflow or action to check; 1 when an input cannot be read. 1 also when
an option run-zizmor does not take is typed, --min-severity names no
severity, an archive cannot be downloaded, its SHA-256 or its program's
differs, or the release has no archive for this system; 0 for --check
when every archive and program matches.`;

/**
 * Runs the command line of `run-zizmor`, declared with commander.
 *
 * @param {string[]} argv - The arguments, as `process.argv`
 * @param {Object} [options] - What it uses, for tests
 * @param {function(string, Object): Promise<Response>} [options.fetch] - Does a download: by default, over a connection of its own
 * @param {import('../lib/pinned-release.js').PinnedRelease} [options.release] - The release
 * @param {string} [options.cacheTop] - The folder that keeps each version's program
 * @param {string} [options.platform] - Node's name of the system
 * @param {string} [options.arch] - Node's name of the processor
 * @param {number} [options.limitMs] - How long a download may take
 * @param {function(string, string[]): {status: ?number, error?: Error}} [options.run] - Runs the program on its arguments
 * @param {{write: function(string): void}} [options.stdout] - Takes what it prints
 * @param {{write: function(string): void}} [options.stderr] - Takes its messages
 * @returns {Promise<number>} The exit code
 */
export async function runZizmor(
  argv,
  {
    fetch = fetchOnOwnConnection,
    release = ZIZMOR,
    cacheTop = path.join(process.cwd(), "node_modules", ".cache", "zizmor"),
    platform = process.platform,
    arch = process.arch,
    limitMs = DOWNLOAD_LIMIT_MS,
    run = (program, args) => spawnSync(program, args, { stdio: "inherit" }),
    stdout = process.stdout,
    stderr = process.stderr,
  } = {},
) {
  let exitCode = 0;
  const program = new Command()
    .name("run-zizmor")
    .description(
      "Checks a repo's GitHub Actions workflows and actions for security problems with zizmor, from its official release, whose SHA-256 this repo pins.",
    )
    .argument(
      "[inputs...]",
      "the workflow files, action files and folders to check; a folder is checked for every workflow and action in it",
    )
    .addOption(
      new Option(
        "--min-severity <level>",
        "report only the findings of this severity or worse",
      ).choices(SEVERITIES),
    )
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
    .action(async (inputs, options) => {
      const severity =
        options.minSeverity === undefined
          ? []
          : ["--min-severity", options.minSeverity];
      exitCode = await runPinnedProgram({
        release,
        check: options.check === true,
        args: ["--offline", ...severity, ...inputs],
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
