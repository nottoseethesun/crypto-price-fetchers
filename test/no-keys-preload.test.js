/**
 * Tests of `helpers/no-keys-preload.js`, which takes the key store's
 * password out of each process of the top-level tests, and of the npm
 * targets that load it.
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
import { fileURLToPath } from "node:url";

/** The preload, as a path. */
const PRELOAD = fileURLToPath(
  new URL("./helpers/no-keys-preload.js", import.meta.url),
);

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
