/**
 * Tests for `lib/stand-in-settings.js` and the preload it names,
 * `lib/stand-in-settings-preload.js`, which make a program a test starts
 * read settings files of the test's own in place of the ones beside its
 * code, and find them there.
 * @module test/stand-in-settings.test
 *
 * The files are written in a temp folder of the test's own
 * (`helpers/temp-folders.js`), removed afterwards, and the program that
 * reads them is a few lines run in a child process with the preload, so
 * the test's own process is never given the preload's swaps.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "../lib/stand-in-settings.js";
import { childEnvironment } from "./helpers/child-environment.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** A program that reads the files `FILES` names, by `fs.readFileSync` and by its name imported, and prints what it read. */
const READER = `
  import fs, { readFileSync } from "node:fs";
  const files = JSON.parse(process.env.FILES);
  console.log(JSON.stringify({
    kept: fs.readFileSync(files.kept, "utf8"),
    missing: fs.readFileSync(files.missing, "utf8"),
    other: fs.readFileSync(files.other, "utf8"),
    linked: fs.readFileSync(files.linked, "utf8"),
    named: readFileSync(files.kept, "utf8"),
  }));
`;

/** A program that asks whether each file `FILES` names is there, by `fs.existsSync` and by its name imported, and prints the answers. */
const ASKER = `
  import fs, { existsSync } from "node:fs";
  const files = JSON.parse(process.env.FILES);
  console.log(JSON.stringify({
    kept: fs.existsSync(files.kept),
    missing: fs.existsSync(files.missing),
    other: fs.existsSync(files.other),
    linked: fs.existsSync(files.linked),
    named: existsSync(files.missing),
    absent: fs.existsSync(files.absent),
  }));
`;

/**
 * Runs a program in a child process with the preload, beside a tool's
 * folder in a temp folder of the test's own, with a link to that folder.
 * The folder holds the owner's `config.json` and another file; the test
 * stands in for that `config.json` and for a `config-example.json` the
 * folder lacks.
 *
 * @param {string} program - The program: a module's text
 * @returns {Object<string, *>} What the program prints of each file, by its role: `kept`, the `config.json` the folder holds; `missing`, the `config-example.json` it lacks; `other`, the file the test does not stand in for; `linked`, the `config.json` through the link; `absent`, a file the folder lacks and the test does not stand in for
 */
function runBesideToolFolder(program) {
  const top = makeTempFolder("stand-in-settings");
  const tool = path.join(top, "tool");
  fs.mkdirSync(tool);
  fs.writeFileSync(path.join(tool, "config.json"), '{ "owners": true }');
  fs.writeFileSync(path.join(tool, "other.json"), '{ "kept": "as it is" }');
  fs.symlinkSync(tool, path.join(top, "link"), "dir");
  const files = {
    kept: path.join(tool, "config.json"),
    missing: path.join(tool, "config-example.json"),
    other: path.join(tool, "other.json"),
    linked: path.join(top, "link", "config.json"),
    absent: path.join(tool, "absent.json"),
  };
  const run = spawnSync(
    process.execPath,
    [
      "--import",
      STAND_IN_SETTINGS_PRELOAD,
      "--input-type=module",
      "-e",
      program,
    ],
    {
      encoding: "utf8",
      env: {
        ...childEnvironment(),
        ...standInSettings({
          [files.kept]: "{}",
          [files.missing]: '{ "shipped": 1 }',
        }),
        FILES: JSON.stringify(files),
      },
    },
  );
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

describe("the stand-in settings preload", () => {
  it("gives a program the text a test gives for each file it names, there or not, read through a link to its folder or by readFileSync imported by name, and every other file as it is", () => {
    assert.deepEqual(runBesideToolFolder(READER), {
      kept: "{}",
      missing: '{ "shipped": 1 }',
      other: '{ "kept": "as it is" }',
      linked: "{}",
      named: "{}",
    });
  });

  it("tells a program each file it names is there, there or not, asked through a link to its folder or by existsSync imported by name, and every other file as the computer has it", () => {
    assert.deepEqual(runBesideToolFolder(ASKER), {
      kept: true,
      missing: true,
      other: true,
      linked: true,
      named: true,
      absent: false,
    });
  });

  it("is named, with its variable, by full paths, a relative path resolved from the folder the test runs in", () => {
    assert.ok(path.isAbsolute(STAND_IN_SETTINGS_PRELOAD));
    assert.ok(fs.existsSync(STAND_IN_SETTINGS_PRELOAD));
    assert.deepEqual(
      JSON.parse(
        standInSettings({ "tool/config.json": "{}" }).STAND_IN_SETTINGS,
      ),
      { [path.resolve("tool/config.json")]: "{}" },
    );
  });
});
