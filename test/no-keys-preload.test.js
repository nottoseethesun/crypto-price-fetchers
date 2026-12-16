/**
 * Tests of `helpers/no-keys-preload.js`, which takes the key store's
 * password out of each process of the top-level tests, hides the user's
 * files from them, and of the npm targets that load it.
 * @module test/no-keys-preload.test
 *
 * One test starts Node with the preload and a made-up password in its
 * environment, and has it print what it finds; the others read the
 * repo's `package.json` and this process's own environment, which the
 * preload has been through when the tests run by their npm target.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLONE_FILES } from "../util/migration/clone-files.js";

/** The preload, as a path. */
const PRELOAD = fileURLToPath(
  new URL("./helpers/no-keys-preload.js", import.meta.url),
);

/** The repo's top folder, one above this one. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** The repo's package.json. */
const MANIFEST = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

describe("the preload of the top-level tests", () => {
  it("takes API_KEYS_PASSWORD out of the process, and of any program it starts, and names a key file and a project settings file of the tests' own", () => {
    const program = `
      const { execFileSync } = require("node:child_process");
      const started = execFileSync(
        process.execPath,
        ["-e", "console.log(process.env.API_KEYS_PASSWORD ?? 'none')"],
        { encoding: "utf8" },
      ).trim();
      console.log(JSON.stringify({
        own: process.env.API_KEYS_PASSWORD ?? "none",
        started,
        keyFile: process.env.API_KEYS_FILE_PATH,
        settingsFile: process.env.PROJECT_CONFIG_FILE_PATH,
      }));
    `;
    const found = JSON.parse(
      execFileSync(process.execPath, ["--import", PRELOAD, "-e", program], {
        encoding: "utf8",
        env: {
          ...process.env,
          API_KEYS_PASSWORD: "a-made-up-password",
          API_KEYS_FILE_PATH: "/the/owners/api-keys.json",
          PROJECT_CONFIG_FILE_PATH: "/the/owners/config.json",
        },
      }),
    );
    assert.equal(found.own, "none");
    assert.equal(found.started, "none");
    assert.match(
      found.keyFile,
      /crypto-price-fetchers-test-no-api-keys\.json$/,
    );
    assert.equal(fs.existsSync(found.keyFile), false);
    assert.match(
      found.settingsFile,
      /crypto-price-fetchers-test-no-config\.json$/,
    );
    assert.equal(fs.existsSync(found.settingsFile), false);
  });

  it("names a folder of the user's own files that is never written, and hides each file of the user's a clone kept, from the process and from any program it starts", () => {
    const program = `
      const { execFileSync } = require("node:child_process");
      const fs = require("node:fs");
      const path = require("node:path");
      const asked = ${JSON.stringify(CLONE_FILES.map((file) => path.join(REPO_TOP, file)))};
      const found = (files) => files.filter((file) => fs.existsSync(file));
      const started = execFileSync(
        process.execPath,
        ["-e", \`console.log(JSON.stringify(\${JSON.stringify(asked)}.filter((file) => require("node:fs").existsSync(file))))\`],
        { encoding: "utf8" },
      ).trim();
      console.log(JSON.stringify({
        ownFolder: process.env.XDG_CONFIG_HOME,
        own: found(asked),
        started: JSON.parse(started),
      }));
    `;
    const found = JSON.parse(
      execFileSync(process.execPath, ["--import", PRELOAD, "-e", program], {
        cwd: REPO_TOP,
        encoding: "utf8",
        env: { ...process.env, XDG_CONFIG_HOME: "/the/owners/config-home" },
      }),
    );
    assert.match(found.ownFolder, /crypto-price-fetchers-test-no-config-home$/);
    assert.equal(fs.existsSync(found.ownFolder), false);
    assert.deepEqual(found.own, []);
    assert.deepEqual(found.started, []);
  });

  it("is loaded by both npm targets that run these tests", () => {
    for (const target of ["test", "test:coverage"]) {
      assert.match(
        MANIFEST.scripts[target],
        /^node --import \.\/test\/helpers\/no-keys-preload\.js --test /,
        target,
      );
    }
  });
});
