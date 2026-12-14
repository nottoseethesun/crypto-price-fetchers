/**
 * Tests for actionlint/, the command line of `run-actionlint`, which runs
 * actionlint, the checker of GitHub Actions workflow files, from its
 * official release, checked against the SHA-256 this repo pins, and the
 * release it pins. The steps it shares with `run-zizmor` are tested in
 * test/pinned-release.test.js.
 * @module test/actionlint.test
 *
 * The tests ask no outside service: a stand-in fetch serves archives built
 * here, each a tar file compressed with gzip that holds a stand-in
 * program, a shell script, with the SHA-256 of each worked out here. The
 * programs are kept in temp folders of the test's own.
 */

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { runActionlint } from "../actionlint/index.js";
import { ACTIONLINT } from "../actionlint/release.js";
import { archiveUrl } from "../lib/pinned-release.js";
import { capturedOutput } from "./helpers/captured-output.js";
import { archiveOf, serving, sha256 } from "./helpers/release-archives.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** The stand-in program: prints its arguments, and exits as actionlint does on finding a problem. */
const PROGRAM = '#!/bin/sh\necho "stand-in actionlint $*"\nexit 1\n';

/** A stand-in archive, as a release's: docs first, then the program. */
const ARCHIVE = archiveOf("actionlint", PROGRAM);

/** A stand-in release of actionlint with two archives, each the stand-in archive. */
const RELEASE = Object.freeze({
  ...ACTIONLINT,
  version: "9.9.9",
  archives: {
    "linux-x64": {
      file: "actionlint_9.9.9_linux_amd64.tar.gz",
      sha256: sha256(ARCHIVE),
      programSha256: sha256(Buffer.from(PROGRAM)),
    },
    "darwin-arm64": {
      file: "actionlint_9.9.9_darwin_arm64.tar.gz",
      sha256: sha256(ARCHIVE),
      programSha256: sha256(Buffer.from(PROGRAM)),
    },
  },
});

/** The stand-in release's archives, served at their urls. */
const SERVED = Object.fromEntries(
  Object.values(RELEASE.archives).map((archive) => [
    archiveUrl(RELEASE, archive.file),
    ARCHIVE,
  ]),
);

describe("runActionlint, the command line", () => {
  it("runs the kept program on the files given, and exits with its exit code", async () => {
    const output = { stdout: capturedOutput(), stderr: capturedOutput() };
    const ran = [];
    const exitCode = await runActionlint(
      ["node", "bin/run-actionlint.js", ".github/workflows/ci.yml", "a.yml"],
      {
        fetch: serving(SERVED),
        release: RELEASE,
        cacheTop: makeTempFolder("actionlint-run"),
        platform: "linux",
        arch: "x64",
        run: (programPath, files) => {
          const result = spawnSync(programPath, files, { encoding: "utf8" });
          ran.push(result.stdout);
          return result;
        },
        stdout: output.stdout,
        stderr: output.stderr,
      },
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(ran, [
      "stand-in actionlint .github/workflows/ci.yml a.yml\n",
    ]);
    assert.equal(output.stderr.text, "");
  });

  it("checks every archive with --check, running nothing, and exits with 1 when one fails", async () => {
    const output = { stdout: capturedOutput(), stderr: capturedOutput() };
    let ran = false;
    const options = {
      release: RELEASE,
      cacheTop: makeTempFolder("actionlint-check"),
      run: () => {
        ran = true;
        return { status: 0 };
      },
      stdout: output.stdout,
      stderr: output.stderr,
      limitMs: 1000,
    };
    assert.equal(
      await runActionlint(["node", "bin/run-actionlint.js", "--check"], {
        ...options,
        fetch: serving(SERVED),
      }),
      0,
    );
    assert.equal(
      output.stdout.text,
      "actionlint 9.9.9's 2 archives, and the program in each, match the SHA-256 crypto-price-fetchers pins.\n",
    );
    assert.equal(
      await runActionlint(["node", "bin/run-actionlint.js", "--check"], {
        ...options,
        fetch: serving({}),
      }),
      1,
    );
    assert.match(
      output.stderr.text,
      /fail the check:\n.*status 404\n.*status 404\n$/,
    );
    assert.equal(ran, false);
  });

  it("exits with 1, saying why, when the program cannot be had", async () => {
    const output = { stdout: capturedOutput(), stderr: capturedOutput() };
    const exitCode = await runActionlint(
      ["node", "bin/run-actionlint.js", "ci.yml"],
      {
        fetch: serving({}),
        release: RELEASE,
        cacheTop: makeTempFolder("actionlint-none"),
        platform: "linux",
        arch: "x64",
        stdout: output.stdout,
        stderr: output.stderr,
      },
    );
    assert.equal(exitCode, 1);
    assert.match(output.stderr.text, /^Could not download .*: status 404\n$/);
  });
});

describe("ACTIONLINT", () => {
  it("names one release of actionlint and the SHA-256 of its archives for Linux and macOS, on x64 and arm64, and of the program in each", () => {
    assert.equal(ACTIONLINT.program, "actionlint");
    assert.equal(ACTIONLINT.pinsFile, "actionlint/release.js");
    assert.match(ACTIONLINT.version, /^\d+\.\d+\.\d+$/);
    assert.deepEqual(Object.keys(ACTIONLINT.archives).sort(), [
      "darwin-arm64",
      "darwin-x64",
      "linux-arm64",
      "linux-x64",
    ]);
    for (const [system, archive] of Object.entries(ACTIONLINT.archives)) {
      const [platform, arch] = system.split("-");
      const name = arch === "x64" ? "amd64" : arch;
      assert.equal(
        archive.file,
        `actionlint_${ACTIONLINT.version}_${platform}_${name}.tar.gz`,
      );
      assert.match(archive.sha256, /^[0-9a-f]{64}$/);
      assert.match(archive.programSha256, /^[0-9a-f]{64}$/);
    }
    assert.equal(
      archiveUrl(ACTIONLINT, "a.tar.gz"),
      `https://github.com/rhysd/actionlint/releases/download/v${ACTIONLINT.version}/a.tar.gz`,
    );
  });
});
