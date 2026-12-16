/**
 * Tests of the files of a user's that a clone kept in its own folders
 * (`util/migration/files-left-in-clone.js`): finding them, the problem
 * that stops a program that would read one, their move to the folder of
 * the user's own files (`lib/own-folder.js`), the migrate program's
 * command line, the tests' hiding of them
 * (`util/migration/clone-files-hidden.js`), and the stop of each of this
 * repo's programs while its clone holds one.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ownFolder, ownFolderFile } from "../lib/own-folder.js";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../lib/stand-in-settings.js";
import { CLONE_FILES } from "../util/migration/clone-files.js";
import {
  CLONE_FILES_HIDDEN_PRELOAD,
  cloneFilesHidden,
} from "../util/migration/clone-files-hidden.js";
import {
  MIGRATE_COMMAND,
  filesLeftInClone,
  leftInCloneProblem,
  leftInCloneStop,
  moveFilesLeftInClone,
  runMigration,
} from "../util/migration/files-left-in-clone.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

/** The repo's top folder, one above this one. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** A project's files of a user's, as the tests' clones hold them. */
const FILES = Object.freeze([
  "config.json",
  "api-keys.json",
  "tool/config.json",
]);

/**
 * A clone of the test's own, holding the files named, each with text of
 * its own, `api-keys.json` with mode 600 as the key store writes it, and
 * a folder of the user's own files beside it, not yet made.
 *
 * @param {string[]} files - The files the clone holds, each by its path from its top folder
 * @returns {{clone: string, own: string}} The clone's top folder, and the folder of the user's own files
 */
function cloneHolding(files) {
  const top = makeTempFolder("migration");
  const clone = path.join(top, "clone");
  for (const file of files) {
    const full = path.join(clone, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, `{"file": "${file}"}`, {
      mode: file === "api-keys.json" ? 0o600 : 0o644,
    });
  }
  return { clone, own: path.join(top, "own") };
}

/**
 * Stand-ins for a run's standard output and error, which keep what is
 * written.
 *
 * @returns {{stdout: {write: function(string): void}, stderr: {write: function(string): void}, out: string[], err: string[]}} The stand-ins, and what each was handed
 */
function io() {
  const out = [];
  const err = [];
  return {
    stdout: { write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
    out,
    err,
  };
}

after(removeTempFolders);

describe("the files of a user's left in a clone", () => {
  it("finds the files of the list a clone holds, and no other", () => {
    const { clone } = cloneHolding([
      "config.json",
      "tool/config.json",
      "other.json",
    ]);
    assert.deepEqual(filesLeftInClone(clone, FILES), [
      path.join(clone, "config.json"),
      path.join(clone, "tool/config.json"),
    ]);
  });

  it("words no problem while the clone holds none of the files", () => {
    const { clone, own } = cloneHolding(["other.json"]);
    assert.equal(leftInCloneProblem(clone, FILES, own), null);
  });

  it("names each file left, the folder of the user's own files and the migrate program", () => {
    const one = cloneHolding(["api-keys.json"]);
    assert.equal(
      leftInCloneProblem(one.clone, FILES, one.own),
      `${path.join(one.clone, "api-keys.json")} is no longer read: the programs read your files from ${one.own}. Run ${MIGRATE_COMMAND} in the clone's top folder to move them there.`,
    );
    const two = cloneHolding(["config.json", "api-keys.json"]);
    assert.match(
      leftInCloneProblem(two.clone, FILES, two.own),
      /config\.json, .*api-keys\.json are no longer read: /,
    );
  });

  it("gives no problem for a run that asks for a help, with -h or --help, and the problem for any other run", () => {
    const { clone, own } = cloneHolding(["config.json"]);
    assert.equal(
      leftInCloneStop(["node", "program", "--help"], clone, FILES, own),
      null,
    );
    assert.equal(
      leftInCloneStop(["node", "program", "set", "-h"], clone, FILES, own),
      null,
    );
    assert.equal(
      leftInCloneStop(["node", "program", "set"], clone, FILES, own),
      leftInCloneProblem(clone, FILES, own),
    );
  });

  it("moves each file to the same path in the folder of the user's own files, keeping its text and its mode, and a second run moves none", () => {
    const { clone, own } = cloneHolding(FILES);
    const { moved, refused } = moveFilesLeftInClone(clone, FILES, own);
    assert.deepEqual(refused, []);
    assert.deepEqual(
      moved.map(({ to }) => path.relative(own, to)),
      FILES.map((file) => path.normalize(file)),
    );
    for (const file of FILES) {
      assert.equal(
        fs.readFileSync(path.join(own, file), "utf8"),
        `{"file": "${file}"}`,
      );
      assert.equal(fs.existsSync(path.join(clone, file)), false);
    }
    assert.equal(
      fs.statSync(path.join(own, "api-keys.json")).mode & 0o777,
      0o600,
    );
    assert.deepEqual(moveFilesLeftInClone(clone, FILES, own), {
      moved: [],
      refused: [],
    });
  });

  it("moves none when any file is in the folder of the user's own files already, and names that one", () => {
    const { clone, own } = cloneHolding(["config.json", "api-keys.json"]);
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(path.join(own, "api-keys.json"), "the user's");
    const { moved, refused } = moveFilesLeftInClone(clone, FILES, own);
    assert.deepEqual(moved, []);
    assert.deepEqual(refused, [
      {
        from: path.join(clone, "api-keys.json"),
        to: path.join(own, "api-keys.json"),
      },
    ]);
    assert.ok(fs.existsSync(path.join(clone, "config.json")));
    assert.equal(fs.existsSync(path.join(own, "config.json")), false);
    assert.equal(
      fs.readFileSync(path.join(own, "api-keys.json"), "utf8"),
      "the user's",
    );
  });
});

describe("runMigration, the migrate program's command line", () => {
  it("prints each move and ends with 0", async () => {
    const { clone, own } = cloneHolding(["config.json", "tool/config.json"]);
    const run = io();
    const project = { projectTop: clone, files: FILES, ownFolder: own };
    assert.equal(await runMigration(["node", "migrate"], project, run), 0);
    assert.deepEqual(run.out, [
      `Moved ${path.join(clone, "config.json")} to ${path.join(own, "config.json")}\n`,
      `Moved ${path.join(clone, "tool/config.json")} to ${path.join(own, "tool/config.json")}\n`,
    ]);
    assert.deepEqual(run.err, []);
  });

  it("says that no file is left, and ends with 0", async () => {
    const { clone, own } = cloneHolding([]);
    const run = io();
    const project = { projectTop: clone, files: FILES, ownFolder: own };
    assert.equal(await runMigration(["node", "migrate"], project, run), 0);
    assert.deepEqual(run.out, [
      "No file of yours is left in the clone's folders.\n",
    ]);
  });

  it("names each file there already, moves none, and ends with 1", async () => {
    const { clone, own } = cloneHolding(["config.json"]);
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(path.join(own, "config.json"), "{}");
    const run = io();
    const project = { projectTop: clone, files: FILES, ownFolder: own };
    assert.equal(await runMigration(["node", "migrate"], project, run), 1);
    assert.deepEqual(run.err, [
      `Error: ${path.join(own, "config.json")} is there already, so ${path.join(clone, "config.json")} stays.\n`,
      "No file was moved.\n",
    ]);
    assert.ok(fs.existsSync(path.join(clone, "config.json")));
  });

  it("refuses an argument, with exit code 1", async () => {
    const { clone, own } = cloneHolding([]);
    const run = io();
    const project = { projectTop: clone, files: FILES, ownFolder: own };
    assert.equal(
      await runMigration(["node", "migrate", "extra"], project, run),
      1,
    );
  });
});

describe("the tests' hiding of the files", () => {
  it("hides each file named from a program a test starts, and no other, and a stand-in loaded after it is still found", () => {
    const { clone } = cloneHolding(["config.json", "tool/config.json"]);
    const asked = [
      path.join(clone, "config.json"),
      path.join(clone, "tool/config.json"),
      path.join(clone, "api-keys.json"),
    ];
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        CLONE_FILES_HIDDEN_PRELOAD,
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        "--input-type=module",
        "-e",
        `import fs from "node:fs"; console.log(JSON.stringify(${JSON.stringify(asked)}.map((file) => fs.existsSync(file))));`,
      ],
      {
        env: {
          ...process.env,
          ...cloneFilesHidden(clone, ["config.json", "api-keys.json"]),
          ...standInSettings({ [path.join(clone, "api-keys.json")]: "{}" }),
        },
        encoding: "utf8",
      },
    );
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), [false, true, true]);
  });
});

describe("the folder of the user's own files", () => {
  it("is crypto-price-fetchers/ in the folder XDG_CONFIG_HOME names, each file at the path its example has in the repo", () => {
    const env = { XDG_CONFIG_HOME: "/config-home" };
    assert.equal(
      ownFolder(env),
      path.join("/config-home", "crypto-price-fetchers"),
    );
    assert.equal(
      ownFolderFile("crypto-price-fetchers/config.json", env),
      path.join(
        "/config-home",
        "crypto-price-fetchers",
        "crypto-price-fetchers",
        "config.json",
      ),
    );
  });

  it("is crypto-price-fetchers/ in ~/.config when XDG_CONFIG_HOME names none", () => {
    assert.equal(
      ownFolder({}),
      path.join(os.homedir(), ".config", "crypto-price-fetchers"),
    );
  });

  it("git ignores each of this repo's files of a user's in the clone's folders, so one left there is never committed", () => {
    for (const file of CLONE_FILES) {
      assert.equal(
        spawnSync("git", ["check-ignore", "-q", file], { cwd: REPO_TOP })
          .status,
        0,
        file,
      );
    }
  });
});

/**
 * Each of this repo's programs that reads a file of the user's, and a
 * file of `CLONE_FILES` a test hands it as left in the clone.
 */
const PROGRAMS = Object.freeze([
  { file: "bin/end-user/manage-api-keys.js", left: "api-keys.json" },
  {
    file: "bin/end-user/crypto-price-fetchers.js",
    left: "crypto-price-fetchers/config.json",
  },
  {
    file: "bin/end-user/getPriceOfAnyCryptoAtAnyTime.js",
    left: "fetch-from-any-exchange/config.json",
  },
  {
    file: "bin/end-user/crypto-price-filler.js",
    left: "fetch-from-any-exchange/crypto-price-filler/config.json",
  },
  { file: "bin/end-user/backfill.js", left: "config.json" },
  {
    file: "bin/end-user/summ-price-filler.js",
    left: "fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config.json",
  },
  { file: "build/tools/build.js", left: "api-keys.json" },
]);

/**
 * Runs one of the programs with a file of the user's handed it as left in
 * the clone: every other file of `CLONE_FILES` hidden, as in any test's
 * run, and that one given by a stand-in, loaded after.
 *
 * @param {{file: string, left: string}} program - The program, and the file
 * @param {string[]} args - The arguments
 * @returns {import('node:child_process').SpawnSyncReturns<string>} The run
 */
function runWithFileLeft({ file, left }, args) {
  return spawnSync(process.execPath, [path.join(REPO_TOP, file), ...args], {
    cwd: REPO_TOP,
    env: {
      ...process.env,
      NODE_OPTIONS: `--import=${CLONE_FILES_HIDDEN_PRELOAD} --import=${STAND_IN_SETTINGS_PRELOAD}`,
      ...cloneFilesHidden(REPO_TOP, CLONE_FILES),
      ...standInSettings({ [path.join(REPO_TOP, left)]: "{}" }),
    },
    input: "",
    encoding: "utf8",
    timeout: 30000,
  });
}

describe("each program's stop while the clone holds a file of the user's", () => {
  for (const program of PROGRAMS) {
    it(`${program.file} stops with exit code 1, naming the file and the migrate program`, () => {
      const run = runWithFileLeft(program, []);
      assert.equal(run.status, 1, run.stderr);
      assert.ok(
        run.stderr.includes(
          `Error: ${path.join(REPO_TOP, program.left)} is no longer read: the programs read your files from ${ownFolder()}.`,
        ),
        run.stderr,
      );
      assert.ok(run.stderr.includes(MIGRATE_COMMAND), run.stderr);
    });
  }

  it("lets a run that asks for a help through", () => {
    const run = runWithFileLeft(PROGRAMS[0], ["--help"]);
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^Usage: /);
  });
});
