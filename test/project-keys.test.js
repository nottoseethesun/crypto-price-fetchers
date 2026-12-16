/**
 * Tests for a project's key list and key file
 * (`api-key-store/project-keys.js`): the services its settings list under
 * `apiKeys`, from its shipped `config-example.json`, or from the owner's
 * `config.json` in their place, or from the file `PROJECT_CONFIG_FILE_PATH`
 * names in place of that one; the refusals of either file, a key of the
 * owner's that the shipped defaults do not hold among them; the price
 * services its settings list for each job, under `priceServices`, and
 * their refusals; the key file's name, and git's ignoring it; the
 * owner's `config.json` and key file in a folder the project names for
 * them, apart from its top folder; and this project's own list.
 * @module test/project-keys.test
 *
 * Each project folder is a temp folder of its own
 * (`helpers/key-manager-runs.js`), removed afterwards. A test of a
 * project's own `config.json` reads it with no `PROJECT_CONFIG_FILE_PATH`,
 * and the test of this project's list names a settings file no test
 * writes, so no test reads the owner's.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  keyFileFor,
  projectConfigFileFor,
  projectPriorities,
  readNeededKeys,
  readPriceServices,
  saveEncryptedKey,
  savePriority,
  SERVICES,
  unlockProjectKeys,
} from "../api-key-store/index.js";
import { makeProject, standInServices } from "./helpers/key-manager-runs.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** An environment whose settings file of the owner's is one no test writes, so the key store reads the shipped defaults alone. */
const SHIPPED_ONLY = Object.freeze({
  PROJECT_CONFIG_FILE_PATH: path.join(os.tmpdir(), "no-such-config.json"),
});

after(removeTempFolders);

/**
 * The services a project's settings list, read with no
 * `PROJECT_CONFIG_FILE_PATH`, so the owner's file is the project's own
 * `config.json`, which the tests here write in the project's temp folder.
 *
 * @param {string} top - The project's top folder
 * @returns {string[]} The services' names, in the order listed
 */
function listedServices(top) {
  return readNeededKeys(top, SERVICES, {}).map((service) => service.service);
}

describe("a project's key list and key file", () => {
  it("name the owner's settings file config.json in the project's top folder, unless PROJECT_CONFIG_FILE_PATH names another, which is read in its place", () => {
    assert.equal(
      projectConfigFileFor("/project", {}),
      path.join("/project", "config.json"),
    );
    assert.equal(
      projectConfigFileFor("/project", { PROJECT_CONFIG_FILE_PATH: "" }),
      path.join("/project", "config.json"),
    );
    const top = makeProject(["x1ninja", "coingecko"]);
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apiKeys: ["x1ninja"] }),
    );
    const elsewhere = path.join(top, "elsewhere.json");
    fs.writeFileSync(elsewhere, JSON.stringify({ apiKeys: ["coingecko"] }));
    assert.deepEqual(
      readNeededKeys(top, SERVICES, {
        PROJECT_CONFIG_FILE_PATH: elsewhere,
      }).map((service) => service.service),
      ["coingecko"],
    );
  });

  it("name the key file api-keys.json in the project's top folder, unless API_KEYS_FILE_PATH names another", () => {
    assert.equal(
      keyFileFor("/project", {}),
      path.join("/project", "api-keys.json"),
    );
    assert.equal(
      keyFileFor("/project", { API_KEYS_FILE_PATH: "" }),
      path.join("/project", "api-keys.json"),
    );
    assert.equal(
      keyFileFor("/project", { API_KEYS_FILE_PATH: "/elsewhere/keys.json" }),
      "/elsewhere/keys.json",
    );
  });

  it("read the services the shipped defaults list under apiKeys, in order", () => {
    const top = makeProject(["x1ninja", "coingecko"]);
    assert.deepEqual(listedServices(top), ["x1ninja", "coingecko"]);
  });

  it("read the services the owner's config.json lists in place of the shipped ones, when it lists them", () => {
    const top = makeProject(["x1ninja", "coingecko"]);
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apiKeys: ["coingecko"] }),
    );
    assert.deepEqual(listedServices(top), ["coingecko"]);
    fs.writeFileSync(path.join(top, "config.json"), "{}");
    assert.deepEqual(listedServices(top), ["x1ninja", "coingecko"]);
  });

  it("refuse shipped defaults that are missing or list no apiKeys, and a list of either file that names a service twice or an unknown one, as their schema says", () => {
    assert.throws(
      () => listedServices(path.join(os.tmpdir(), "no-such-project")),
      /: Cannot read \S*no-such-project\/config-example\.json: ENOENT/,
    );
    assert.throws(
      () => listedServices(makeProject(undefined)),
      /config-example\.json → apiKeys is missing$/,
    );
    assert.throws(
      () => listedServices(makeProject(["dextools", "dextools"])),
      /config-example\.json → apiKeys must be a list of the services the project's programs use, each once; it is \["dextools","dextools"\]$/,
    );
    const top = makeProject(["coingecko"]);
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apiKeys: ["dexscreener"] }),
    );
    assert.throws(
      () => listedServices(top),
      /config\.json → apiKeys\[0\] must be a service the key store knows: coingecko, coinpaprika, dextools, moralis, x1ninja; it is "dexscreener"$/,
    );
  });

  it("refuse a key of the owner's config.json that the shipped defaults do not hold, such as a misspelled apiKeys, rather than pass it over, and take one they hold, which is the project's own", () => {
    const top = makeProject(["x1ninja", "coingecko"]);
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apikeys: ["coingecko"] }),
    );
    assert.throws(
      () => listedServices(top),
      /config\.json → apikeys is not a setting this tool reads$/,
    );
    fs.writeFileSync(
      path.join(top, "config-example.json"),
      JSON.stringify({ apiKeys: ["x1ninja", "coingecko"], pulsechain: {} }),
    );
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apiKeys: ["coingecko"], pulsechain: { rpc: "mine" } }),
    );
    assert.deepEqual(listedServices(top), ["coingecko"]);
  });

  it("read the price services the shipped defaults rank for each job, a job's list of the owner's config.json in place of the shipped one, and none for a project whose defaults name no priceServices", () => {
    const top = makeProject(["coingecko"], {
      current: ["dextools", "coingecko"],
      historical: ["coingecko"],
    });
    assert.deepEqual(readPriceServices(top, { env: {} }), {
      current: ["dextools", "coingecko"],
      historical: ["coingecko"],
    });
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({
        priceServices: { current: ["coingecko", "dexscreener"] },
      }),
    );
    assert.deepEqual(readPriceServices(top, { env: {} }), {
      current: ["coingecko", "dexscreener"],
      historical: ["coingecko"],
    });
    assert.equal(
      readPriceServices(makeProject(["coingecko"]), { env: {} }),
      null,
    );
  });

  it("refuse a price service its job does not have, a service named twice, a job no service does, and priceServices in the owner's config.json when the shipped defaults name none", () => {
    const refusal = (shipped, own) => {
      const top = makeProject(["coingecko"], shipped);
      if (own !== undefined) {
        fs.writeFileSync(path.join(top, "config.json"), JSON.stringify(own));
      }
      return () => readPriceServices(top, { env: {} });
    };
    assert.throws(
      refusal({ historical: ["dextools"] }),
      /config-example\.json → priceServices\.historical\[0\] must be a service that gives historical values: coingecko, coinpaprika, moralis; it is "dextools"$/,
    );
    assert.throws(
      refusal({ current: ["coingecko", "coingecko"] }),
      /config-example\.json → priceServices\.current must be the services the project ranks for current values, each once/,
    );
    assert.throws(
      refusal({ future: ["coingecko"] }),
      /config-example\.json → priceServices\.future is not a setting this tool reads$/,
    );
    assert.throws(
      refusal(undefined, { priceServices: { current: ["coingecko"] } }),
      /config\.json → priceServices is not a setting this tool reads$/,
    );
  });

  it("refuse to open a key the project's apiKeys does not list, so the manager offers every key a program uses", async () => {
    const top = makeProject(["coingecko"]);
    await assert.rejects(
      unlockProjectKeys({
        projectTop: top,
        services: ["dextools"],
        env: { API_KEYS_FILE_PATH: path.join(top, "api-keys.json") },
      }),
      /The project's apiKeys, in \S*config-example\.json or \S*config\.json, does not list dextools, which a program uses/,
    );
  });

  it("read the owner's config.json, and keep the key file, in the folder the project names for its owner's files, apart from the shipped defaults in its top folder", () => {
    const top = makeProject(["alpha", "beta", "gamma"], {
      current: ["coingecko", "dextools"],
    });
    const own = makeTempFolder("own-folder");
    fs.writeFileSync(
      path.join(top, "config.json"),
      JSON.stringify({ apiKeys: ["gamma"] }),
    );
    fs.writeFileSync(
      path.join(own, "config.json"),
      JSON.stringify({
        apiKeys: ["beta", "alpha"],
        priceServices: { current: ["dextools", "coingecko"] },
      }),
    );
    const known = standInServices();
    assert.deepEqual(
      readNeededKeys(top, known, {}, own).map((service) => service.service),
      ["beta", "alpha"],
    );
    assert.equal(keyFileFor(own, {}), path.join(own, "api-keys.json"));
    assert.equal(projectConfigFileFor(own, {}), path.join(own, "config.json"));
    assert.deepEqual(
      readPriceServices(top, { env: {}, known, ownFolder: own }),
      {
        current: ["dextools", "coingecko"],
      },
    );
    const single = makeProject(["alpha", "beta"]);
    const singleOwn = makeTempFolder("own-folder");
    savePriority(path.join(singleOwn, "api-keys.json"), ["alpha", "beta"]);
    assert.deepEqual(
      projectPriorities(single, { env: {}, known, ownFolder: singleOwn }),
      [{ job: null, services: ["alpha", "beta"], saved: true }],
    );
    assert.deepEqual(projectPriorities(single, { env: {}, known }), [
      { job: null, services: ["alpha", "beta"], saved: false },
    ]);
  });

  it("open a program's keys from the key file in the project's own folder, and name the owner's config.json there when apiKeys does not list a service", async () => {
    const top = makeProject(["alpha"]);
    const own = makeTempFolder("own-folder");
    await saveEncryptedKey(
      path.join(own, "api-keys.json"),
      "alpha",
      "a-key",
      "pw",
    );
    const keys = await unlockProjectKeys({
      projectTop: top,
      ownFolder: own,
      services: ["alpha"],
      known: standInServices(),
      env: { API_KEYS_PASSWORD: "pw" },
      say: () => {},
    });
    assert.equal(keys.alpha, "a-key");
    await assert.rejects(
      unlockProjectKeys({
        projectTop: top,
        ownFolder: own,
        services: ["beta"],
        known: standInServices(),
        env: {},
      }),
      {
        message: `The project's apiKeys, in ${path.join(top, "config-example.json")} or ${path.join(own, "config.json")}, does not list beta, which a program uses`,
      },
    );
  });

  it("list in this project's config-example.json the services whose keys its programs use, in the order the key manager numbers them in", () => {
    assert.deepEqual(
      readNeededKeys(REPO_TOP, SERVICES, SHIPPED_ONLY).map(
        (service) => service.service,
      ),
      ["moralis", "coingecko", "coinpaprika", "dextools", "x1ninja"],
    );
  });

  it("keep the key file where git ignores it, as it does the temp file it is written through", () => {
    for (const ignored of ["api-keys.json", "api-keys.json.tmp"]) {
      const check = spawnSync("git", ["check-ignore", "-q", ignored], {
        cwd: REPO_TOP,
      });
      assert.equal(check.status, 0, `git does not ignore ${ignored}`);
    }
  });
});
