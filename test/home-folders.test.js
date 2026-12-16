/**
 * Tests for the folder in the user's home that keeps a project's files of
 * the user's (`lib/home-folders.js`): the one `XDG_CONFIG_HOME` names when
 * it is an absolute path, else `~/.config`, each holding a folder of the
 * project's name, and a name that is not one folder's refused.
 * @module test/home-folders.test
 *
 * Each test hands the function an environment and a home folder of its
 * own, but the one that checks what it reads when given none, which reads
 * the process's and Node's, and no test makes or reads a folder.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { settingsFolder } from "../lib/home-folders.js";

/** A home folder of the tests' own, which no test makes. */
const HOME = path.join(path.sep, "home", "someone");

describe("settingsFolder", () => {
  it("is the folder of the project's name in the one XDG_CONFIG_HOME names, when that is an absolute path", () => {
    const named = path.join(path.sep, "settings");
    assert.equal(
      settingsFolder("some-project", { XDG_CONFIG_HOME: named }, HOME),
      path.join(named, "some-project"),
    );
  });

  it("is in ~/.config when XDG_CONFIG_HOME is unset, empty or not an absolute path, as the specification says", () => {
    const expected = path.join(HOME, ".config", "some-project");
    for (const environment of [
      {},
      { XDG_CONFIG_HOME: "" },
      { XDG_CONFIG_HOME: "relative/settings" },
    ]) {
      assert.equal(
        settingsFolder("some-project", environment, HOME),
        expected,
        JSON.stringify(environment),
      );
    }
  });

  it("reads the process's environment and Node's home folder when given none", () => {
    const named = process.env.XDG_CONFIG_HOME;
    const base =
      typeof named === "string" && path.isAbsolute(named)
        ? named
        : path.join(os.homedir(), ".config");
    assert.equal(
      settingsFolder("some-project"),
      path.join(base, "some-project"),
    );
  });

  it("refuses a project's name that is not one folder's name, so no folder outside the settings' is named", () => {
    for (const name of ["", ".", "..", "a/b", "../elsewhere", undefined]) {
      assert.throws(
        () => settingsFolder(name, {}, HOME),
        /named for the project, one folder's name/,
        String(name),
      );
    }
  });
});
