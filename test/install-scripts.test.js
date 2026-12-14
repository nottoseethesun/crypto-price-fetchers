/**
 * Tests that `allowScripts` in package.json decides for every package with
 * an install script: npm 12 runs no dependency's install script that the
 * install does not allow, and ends an install by naming each it skipped,
 * so every package the lockfile marks as having one is allowed or refused
 * by name, and none is skipped unnamed, on any system.
 * @module test/install-scripts.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/**
 * A JSON file of the repo's, read.
 *
 * @param {string} name - Its name, at the repo's top folder
 * @returns {object} What it holds
 */
function repoJson(name) {
  const top = path.resolve(import.meta.dirname, "..");
  return JSON.parse(fs.readFileSync(path.join(top, name), "utf8"));
}

describe("the install scripts of the packages the repo installs", () => {
  it("are each allowed or refused by name in allowScripts, on every system the lockfile installs a package on", () => {
    const { allowScripts } = repoJson("package.json");
    const { packages } = repoJson("package-lock.json");
    const withScripts = new Set(
      Object.entries(packages)
        .filter(([, entry]) => entry.hasInstallScript === true)
        .map(([where]) => where.replace(/^.*node_modules\//, "")),
    );
    assert.deepEqual([...withScripts].sort(), Object.keys(allowScripts).sort());
  });

  it("allow esbuild's, which finds or fetches its program, and refuse fsevents', which the lockfile marks though its package holds none", () => {
    assert.deepEqual(repoJson("package.json").allowScripts, {
      esbuild: true,
      fsevents: false,
    });
  });
});
