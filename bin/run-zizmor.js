#!/usr/bin/env node
/**
 * The bin of crypto-price-fetchers that runs zizmor, the checker of GitHub
 * Actions workflows for security problems: `run-zizmor [inputs...]`,
 * which each repo's `npm run lint` runs with `--min-severity high` on the
 * repo's top folder, and `run-zizmor --check`, which
 * `npm run audit:zizmor` runs.
 * @module bin/run-zizmor
 *
 * What: it runs zizmor from the official release that `zizmor/release.js`
 * pins, downloaded once and checked against the SHA-256 written there,
 * rather than from a package that wraps it, so no package between the
 * release and the run can change what runs.
 *
 * How: `runZizmor` in `zizmor/index.js` declares the command line with
 * commander: `--help` gives the rest, its exit codes included.
 */

import { runZizmor } from "../zizmor/index.js";
import { endQuietlyWhenOutputCloses } from "../lib/closed-output.js";

endQuietlyWhenOutputCloses();

process.exitCode = await runZizmor(process.argv);
