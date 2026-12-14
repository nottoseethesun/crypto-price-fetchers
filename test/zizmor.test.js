/**
 * Tests for zizmor/, the command line of `run-zizmor`, which runs zizmor,
 * the checker of GitHub Actions workflows for security problems, from its
 * official release, checked against the SHA-256 this repo pins, and the
 * release it pins. The steps it shares with `run-actionlint` are tested in
 * test/pinned-release.test.js.
 * @module test/zizmor.test
 *
 * The tests ask no outside service: a stand-in fetch serves archives built
 * here, each a tar file compressed with gzip that holds a stand-in
 * program, a shell script, with the SHA-256 of each worked out here. The
 * programs are kept in temp folders of the test's own.
 */

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { runZizmor, SEVERITIES } from "../zizmor/index.js";
import { ZIZMOR } from "../zizmor/release.js";
import { archiveUrl } from "../lib/pinned-release.js";
import { capturedOutput } from "./helpers/captured-output.js";
import { archiveOf, serving, sha256 } from "./helpers/release-archives.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** The stand-in program: prints its arguments, and exits as zizmor does on a finding of high severity. */
const PROGRAM = '#!/bin/sh\necho "stand-in zizmor $*"\nexit 14\n';

/** A stand-in archive, as a release's: docs first, then the program. */
const ARCHIVE = archiveOf("zizmor", PROGRAM);

/** A stand-in release of zizmor with one archive, the stand-in archive. */
const RELEASE = Object.freeze({
  ...ZIZMOR,
  version: "9.9.9",
  archives: {
    "linux-x64": {
      file: "zizmor-x86_64-unknown-linux-gnu.tar.gz",
      sha256: sha256(ARCHIVE),
      programSha256: sha256(Buffer.from(PROGRAM)),
    },
  },
});

/** The stand-in release's archive, served at its url. */
const SERVED = {
  [archiveUrl(RELEASE, RELEASE.archives["linux-x64"].file)]: ARCHIVE,
};

/**
 * Runs the command line on arguments, with the stand-in release, keeping
 * what the program printed and what the command line wrote.
 *
 * @param {string[]} args - The arguments after the file's name
 * @param {Object} [served] - The bytes the stand-in fetch serves, by url
 * @returns {Promise<{exitCode: number, ran: string[], stdout: string, stderr: string}>} What happened
 */
async function runWith(args, served = SERVED) {
  const output = { stdout: capturedOutput(), stderr: capturedOutput() };
  const ran = [];
  const exitCode = await runZizmor(["node", "bin/run-zizmor.js", ...args], {
    fetch: serving(served),
    release: RELEASE,
    cacheTop: makeTempFolder("zizmor-run"),
    platform: "linux",
    arch: "x64",
    limitMs: 1000,
    run: (programPath, programArgs) => {
      const result = spawnSync(programPath, programArgs, { encoding: "utf8" });
      ran.push(result.stdout);
      return result;
    },
    stdout: output.stdout,
    stderr: output.stderr,
  });
  return {
    exitCode,
    ran,
    stdout: output.stdout.text,
    stderr: output.stderr.text,
  };
}

describe("runZizmor, the command line", () => {
  it("runs the kept program offline on the inputs given, with the severity asked for, and exits with its exit code", async () => {
    const withSeverity = await runWith(["--min-severity", "high", "."]);
    assert.equal(withSeverity.exitCode, 14);
    assert.deepEqual(withSeverity.ran, [
      "stand-in zizmor --offline --min-severity high .\n",
    ]);
    assert.equal(withSeverity.stderr, "");
    const everySeverity = await runWith([".github/workflows/ci.yml"]);
    assert.deepEqual(everySeverity.ran, [
      "stand-in zizmor --offline .github/workflows/ci.yml\n",
    ]);
  });

  it("refuses a severity zizmor does not have before anything is downloaded, naming those it has", async () => {
    const refused = await runWith(["--min-severity", "severe", "."], {});
    assert.equal(refused.exitCode, 1);
    assert.deepEqual(refused.ran, []);
    assert.match(
      refused.stderr,
      /option '--min-severity <level>' argument 'severe' is invalid\. Allowed choices are informational, low, medium, high\./,
    );
  });

  it("checks every archive with --check, running nothing, and exits with 1 when one fails", async () => {
    const passing = await runWith(["--check"]);
    assert.equal(passing.exitCode, 0);
    assert.equal(
      passing.stdout,
      "zizmor 9.9.9's 1 archives, and the program in each, match the SHA-256 crypto-price-fetchers pins.\n",
    );
    const failing = await runWith(["--check"], {});
    assert.equal(failing.exitCode, 1);
    assert.match(failing.stderr, /fail the check:\n.*status 404\n$/);
    assert.deepEqual([...passing.ran, ...failing.ran], []);
  });
});

describe("ZIZMOR", () => {
  it("names one release of zizmor and the SHA-256 of its archives for Linux and macOS, on x64 and arm64, and of the program in each", () => {
    assert.equal(ZIZMOR.program, "zizmor");
    assert.equal(ZIZMOR.pinsFile, "zizmor/release.js");
    assert.match(ZIZMOR.version, /^\d+\.\d+\.\d+$/);
    const targets = {
      "linux-x64": "x86_64-unknown-linux-gnu",
      "linux-arm64": "aarch64-unknown-linux-gnu",
      "darwin-x64": "x86_64-apple-darwin",
      "darwin-arm64": "aarch64-apple-darwin",
    };
    assert.deepEqual(
      Object.keys(ZIZMOR.archives).sort(),
      Object.keys(targets).sort(),
    );
    for (const [system, archive] of Object.entries(ZIZMOR.archives)) {
      assert.equal(archive.file, `zizmor-${targets[system]}.tar.gz`);
      assert.match(archive.sha256, /^[0-9a-f]{64}$/);
      assert.match(archive.programSha256, /^[0-9a-f]{64}$/);
    }
    assert.equal(
      archiveUrl(ZIZMOR, "a.tar.gz"),
      `https://github.com/zizmorcore/zizmor/releases/download/v${ZIZMOR.version}/a.tar.gz`,
    );
  });

  it("orders the severities --min-severity takes from the least severe", () => {
    assert.deepEqual(SEVERITIES, ["informational", "low", "medium", "high"]);
  });
});
