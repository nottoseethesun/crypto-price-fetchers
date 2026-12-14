/**
 * Tests for lib/pinned-release.js, the steps that run a program from its
 * author's release on GitHub, checked against the SHA-256 this repo pins,
 * which `run-actionlint` and `run-zizmor` share.
 * @module test/pinned-release.test
 *
 * The tests ask no outside service: a stand-in fetch serves archives built
 * here, each a tar file compressed with gzip that holds a stand-in
 * program, a shell script, with the SHA-256 of each worked out here. The
 * programs are kept in temp folders of the test's own.
 */

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
  archiveFor,
  archiveUrl,
  checkArchives,
  fileFromTar,
  installedProgram,
  programFromArchive,
  runPinnedProgram,
} from "../lib/pinned-release.js";
import { capturedOutput } from "./helpers/captured-output.js";
import {
  archiveOf,
  serving,
  sha256,
  tarOf,
} from "./helpers/release-archives.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** The stand-in program: prints its arguments, and exits with 1, as a checker does on finding a problem. */
const PROGRAM = '#!/bin/sh\necho "stand-in checker $*"\nexit 1\n';

/** A stand-in archive of the stand-in program. */
const ARCHIVE = archiveOf("checker", PROGRAM);

/** A stand-in release with two archives, each the stand-in archive. */
const RELEASE = Object.freeze({
  program: "checker",
  repo: "someone/checker",
  pinsFile: "checker/release.js",
  version: "9.9.9",
  archives: {
    "linux-x64": {
      file: "checker_9.9.9_linux_amd64.tar.gz",
      sha256: sha256(ARCHIVE),
      programSha256: sha256(Buffer.from(PROGRAM)),
    },
    "darwin-arm64": {
      file: "checker_9.9.9_darwin_arm64.tar.gz",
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

/**
 * Keeps the stand-in release's program for Linux on x64, as a run would.
 *
 * @param {function(string, Object): Promise<Response>} fetch - Serves the downloads
 * @param {string} [cacheTop] - The folder that keeps the programs
 * @returns {Promise<string>} The program's path
 */
function install(fetch, cacheTop = makeTempFolder("pinned-release")) {
  return installedProgram({
    release: RELEASE,
    cacheTop,
    platform: "linux",
    arch: "x64",
    fetch,
    limitMs: 1000,
  });
}

describe("archiveUrl", () => {
  it("names an archive at the release's tag on GitHub, its version with a v", () => {
    assert.equal(
      archiveUrl(RELEASE, "a.tar.gz"),
      "https://github.com/someone/checker/releases/download/v9.9.9/a.tar.gz",
    );
  });
});

describe("fileFromTar and programFromArchive", () => {
  it("gives the bytes of a file among others, past an extended header, and null for a file the archive lacks", () => {
    const tar = tarOf([
      {
        name: "PaxHeader",
        bytes: Buffer.from("27 path=checker\n"),
        type: "x",
      },
      { name: "docs/usage.md", bytes: Buffer.alloc(700, 65) },
      { name: "checker", bytes: Buffer.from(PROGRAM) },
    ]);
    assert.equal(fileFromTar(tar, "checker").toString(), PROGRAM);
    assert.equal(fileFromTar(tar, "docs/usage.md").length, 700);
    assert.equal(fileFromTar(tar, "missing"), null);
  });

  it("refuses an archive that holds no file of the program's name", () => {
    const empty = gzipSync(
      tarOf([{ name: "README.md", bytes: Buffer.from("x") }]),
    );
    assert.throws(
      () => programFromArchive(RELEASE, empty, RELEASE.archives["linux-x64"]),
      /checker_9\.9\.9_linux_amd64\.tar\.gz holds no file named checker/,
    );
  });

  it("refuses a program whose SHA-256 differs from the one pinned for it, naming the one it has", () => {
    const other = gzipSync(
      tarOf([{ name: "checker", bytes: Buffer.from("#!/bin/sh\nexit 0\n") }]),
    );
    assert.throws(
      () => programFromArchive(RELEASE, other, RELEASE.archives["linux-x64"]),
      /The program in checker_9\.9\.9_linux_amd64\.tar\.gz is not the one crypto-price-fetchers pins: its SHA-256 is [0-9a-f]{64}, not the [0-9a-f]{64} written in checker\/release\.js/,
    );
  });
});

describe("installedProgram", () => {
  it("downloads the archive for the system the first time, checks its SHA-256, and keeps the program, which later runs use without downloading", async () => {
    const fetch = serving(SERVED);
    const cacheTop = makeTempFolder("pinned-release-cache");
    const programPath = await install(fetch, cacheTop);
    assert.equal(
      programPath,
      path.join(cacheTop, "9.9.9", "linux-x64", "checker"),
    );
    assert.deepEqual(fetch.requests, [
      "https://github.com/someone/checker/releases/download/v9.9.9/checker_9.9.9_linux_amd64.tar.gz",
    ]);
    assert.equal(fs.readFileSync(programPath, "utf8"), PROGRAM);
    assert.equal(fs.statSync(programPath).mode & 0o111, 0o111);
    assert.equal(await install(fetch, cacheTop), programPath);
    assert.equal(fetch.requests.length, 1);
    assert.deepEqual(fs.readdirSync(path.dirname(programPath)), ["checker"]);
  });

  it("downloads the archive again when the kept program has changed since it was checked, and keeps the pinned one", async () => {
    const fetch = serving(SERVED);
    const cacheTop = makeTempFolder("pinned-release-tampered");
    const programPath = await install(fetch, cacheTop);
    fs.writeFileSync(programPath, "#!/bin/sh\necho changed\n");
    assert.equal(await install(fetch, cacheTop), programPath);
    assert.equal(fetch.requests.length, 2);
    assert.equal(fs.readFileSync(programPath, "utf8"), PROGRAM);
  });

  it("refuses an archive whose SHA-256 differs, keeping nothing", async () => {
    const changed = Object.fromEntries(
      Object.keys(SERVED).map((url) => [url, gzipSync(Buffer.from("other"))]),
    );
    const cacheTop = makeTempFolder("pinned-release-changed");
    await assert.rejects(
      install(serving(changed), cacheTop),
      /checker_9\.9\.9_linux_amd64\.tar\.gz is not the archive crypto-price-fetchers pins: its SHA-256 is [0-9a-f]{64}, not the [0-9a-f]{64} written in checker\/release\.js/,
    );
    assert.equal(fs.existsSync(path.join(cacheTop, "9.9.9")), false);
  });

  it("names the system when the release has no archive for it", async () => {
    await assert.rejects(
      installedProgram({
        release: RELEASE,
        cacheTop: makeTempFolder("pinned-release-system"),
        platform: "win32",
        arch: "x64",
        fetch: serving(SERVED),
        limitMs: 1000,
      }),
      /checker 9\.9\.9 has no archive for win32-x64 among those crypto-price-fetchers' checker\/release\.js pins \(linux-x64, darwin-arm64\)/,
    );
    assert.equal(
      archiveFor(RELEASE, "darwin", "arm64"),
      RELEASE.archives["darwin-arm64"],
    );
  });

  it("names the url of a download that fails at once, as on a status of 404, after one try", async () => {
    const notFound = serving({});
    await assert.rejects(
      install(notFound),
      /Could not download https:\/\/github\.com\/someone\/checker\/releases\/download\/v9\.9\.9\/checker_9\.9\.9_linux_amd64\.tar\.gz: status 404/,
    );
    assert.equal(notFound.requests.length, 1);
  });

  it("tries a download that has no answer in time again, three tries in all, and keeps the program from a later try that goes through", async () => {
    const tries = [];
    // AbortSignal.timeout's timer keeps no process alive, as an open
    // socket would, so the stand-in holds an interval until the abort
    const stalling = (stallsLeft) => (url, init) => {
      tries.push(url);
      if (tries.length > stallsLeft) return serving(SERVED)(url, init);
      return new Promise((resolve, reject) => {
        const openSocket = setInterval(() => {}, 1000);
        init.signal.addEventListener("abort", () => {
          clearInterval(openSocket);
          reject(init.signal.reason);
        });
      });
    };
    const options = {
      release: RELEASE,
      platform: "linux",
      arch: "x64",
      limitMs: 50,
    };
    const cacheTop = makeTempFolder("pinned-release-stalled");
    await assert.rejects(
      installedProgram({ ...options, cacheTop, fetch: stalling(3) }),
      /Could not download .*linux_amd64\.tar\.gz, in 3 tries: GitHub gave no answer within 0\.05 seconds/,
    );
    assert.equal(tries.length, 3);
    tries.length = 0;
    const programPath = await installedProgram({
      ...options,
      cacheTop,
      fetch: stalling(1),
    });
    assert.equal(tries.length, 2);
    assert.equal(fs.readFileSync(programPath, "utf8"), PROGRAM);
  });
});

describe("checkArchives", () => {
  it("downloads every archive and checks each SHA-256, naming each that fails, one to a line", async () => {
    assert.equal(
      await checkArchives({
        release: RELEASE,
        fetch: serving(SERVED),
        limitMs: 1000,
      }),
      2,
    );
    const linuxOnly = {
      [archiveUrl(RELEASE, RELEASE.archives["linux-x64"].file)]: ARCHIVE,
    };
    await assert.rejects(
      checkArchives({
        release: RELEASE,
        fetch: serving(linuxOnly),
        limitMs: 1000,
      }),
      (error) => {
        const lines = error.message.split("\n");
        assert.equal(lines[0], "checker 9.9.9's archives fail the check:");
        assert.equal(lines.length, 2);
        assert.match(lines[1], /darwin_arm64\.tar\.gz: status 404/);
        return true;
      },
    );
  });
});

describe("runPinnedProgram", () => {
  /**
   * The options of a run of the stand-in release, with stand-in output.
   *
   * @param {Object} overrides - The options that differ
   * @returns {Object} The options
   */
  function runOptions(overrides) {
    return {
      release: RELEASE,
      check: false,
      args: [],
      cacheTop: makeTempFolder("pinned-release-run"),
      platform: "linux",
      arch: "x64",
      fetch: serving(SERVED),
      limitMs: 1000,
      run: () => ({ status: 0 }),
      stdout: capturedOutput(),
      stderr: capturedOutput(),
      ...overrides,
    };
  }

  it("runs the kept program on the arguments, and gives its exit code", async () => {
    const ran = [];
    const options = runOptions({
      args: ["--flag", "a.yml"],
      run: (programPath, args) => {
        const result = spawnSync(programPath, args, { encoding: "utf8" });
        ran.push(result.stdout);
        return result;
      },
    });
    assert.equal(await runPinnedProgram(options), 1);
    assert.deepEqual(ran, ["stand-in checker --flag a.yml\n"]);
    assert.equal(options.stderr.text, "");
  });

  it("gives 1, saying why, when the program cannot be had, or cannot be started", async () => {
    const missing = runOptions({ fetch: serving({}) });
    assert.equal(await runPinnedProgram(missing), 1);
    assert.match(missing.stderr.text, /^Could not download .*: status 404\n$/);
    const unstarted = runOptions({
      run: () => ({ status: null, error: new Error("spawn EACCES") }),
    });
    assert.equal(await runPinnedProgram(unstarted), 1);
    assert.equal(unstarted.stderr.text, "spawn EACCES\n");
  });

  it("checks every archive when asked, running nothing, and gives 1 when one fails", async () => {
    let ran = false;
    const run = () => {
      ran = true;
      return { status: 0 };
    };
    const passing = runOptions({ check: true, run });
    assert.equal(await runPinnedProgram(passing), 0);
    assert.equal(
      passing.stdout.text,
      "checker 9.9.9's 2 archives, and the program in each, match the SHA-256 crypto-price-fetchers pins.\n",
    );
    const failing = runOptions({ check: true, run, fetch: serving({}) });
    assert.equal(await runPinnedProgram(failing), 1);
    assert.match(
      failing.stderr.text,
      /fail the check:\n.*status 404\n.*status 404\n$/,
    );
    assert.equal(ran, false);
  });
});
