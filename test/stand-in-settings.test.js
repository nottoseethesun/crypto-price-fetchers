/**
 * Tests for `lib/stand-in-settings.js` and the preload it names,
 * `lib/stand-in-settings-preload.js`, which make a program a test starts
 * read settings files of the test's own in place of the ones beside its
 * code.
 * @module test/stand-in-settings.test
 *
 * The files are written in a temp folder of the test's own
 * (`helpers/temp-folders.js`), removed afterwards, and the program that
 * reads them is a few lines run in a child process with the preload, so
 * the test's own process is never given the preload's swap.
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

describe("the stand-in settings preload", () => {
  it("gives a program the text a test gives for each file it names, there or not, read through a link to its folder or by readFileSync imported by name, and every other file as it is", () => {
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
    };
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        STAND_IN_SETTINGS_PRELOAD,
        "--input-type=module",
        "-e",
        READER,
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
    assert.deepEqual(JSON.parse(run.stdout), {
      kept: "{}",
      missing: '{ "shipped": 1 }',
      other: '{ "kept": "as it is" }',
      linked: "{}",
      named: "{}",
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
