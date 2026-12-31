/**
 * Tests for reading a Node version's config files, its shipped defaults
 * and the config file laid over them, and laying opened keys over their
 * values; and for the command line and the open function, which run the
 * script on those values, and for the lines the command line prints of
 * those the script logs, with `--verbose`. The script is `fixtures/runner-check.gs`, whose
 * requests go to a stand-in fetch (`helpers/stand-in-web.js`).
 * @module test/config-file.test
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runScriptCommandLine } from "../apps-script-runner/command-line.js";
import {
  layConfig,
  readConfigFile,
  readLaidConfig,
  readShippedConfig,
} from "../apps-script-runner/config-file.js";
import { openScriptFunctions } from "../apps-script-runner/open-script-functions.js";
import { KINDS } from "../lib/settings-schema.js";
import { warningText } from "../lib/terminal-colors.js";
import { standInFetch } from "./helpers/stand-in-web.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

/** A config object's schema, as a Node version writes one. */
const SCHEMAS = Object.freeze({
  CONFIG: Object.freeze({
    type: "object",
    additionalProperties: false,
    properties: {
      CACHE_SECONDS: KINDS.wholeAbove0,
      BASE_URL: KINDS.url,
    },
    description: "fields of CONFIG",
  }),
});

let folder;

before(() => {
  folder = makeTempFolder("config");
});

after(removeTempFolders);

/**
 * Writes a file into the tests' folder.
 *
 * @param {string} name - The file's name
 * @param {string} text - What it holds
 * @returns {string} Its path
 */
function write(name, text) {
  const file = path.join(folder, name);
  fs.writeFileSync(file, text);
  return file;
}

describe("readConfigFile", () => {
  it("reads the values for the config objects", () => {
    const file = write("config.json", '{ "CONFIG": { "CACHE_SECONDS": 60 } }');
    assert.deepEqual(readConfigFile(file), { CONFIG: { CACHE_SECONDS: 60 } });
  });

  it("reads a missing optional file as no values", () => {
    assert.deepEqual(readConfigFile(path.join(folder, "missing.json")), {});
  });

  it("refuses a missing file that is required, naming it", () => {
    const file = path.join(folder, "missing.json");
    assert.throws(
      () => readConfigFile(file, { required: true }),
      (error) => error.message.startsWith(`Cannot read ${file}: `),
    );
  });

  it("refuses a file that is not JSON", () => {
    const file = write("broken.json", '{ "CONFIG": ');
    assert.throws(() => readConfigFile(file), /is not valid JSON/);
  });

  it("refuses JSON that is not an object", () => {
    assert.throws(
      () => readConfigFile(write("list.json", '["k"]')),
      /holds no JSON object/,
    );
    assert.throws(
      () => readConfigFile(write("null.json", "null")),
      /holds no JSON object/,
    );
  });

  describe("with the Node version's schemas of its config objects", () => {
    it("reads the values that hold to the schemas", () => {
      const file = write("good.json", '{ "CONFIG": { "CACHE_SECONDS": 60 } }');
      assert.deepEqual(readConfigFile(file, { schemas: SCHEMAS }), {
        CONFIG: { CACHE_SECONDS: 60 },
      });
    });

    it("refuses an object or field the schemas do not name, an api key among them, and a value of the wrong kind, listing every problem", () => {
      const file = write(
        "wrong.json",
        JSON.stringify({
          CONFIG: { CACHE_SECONDS: 0, BASE_URL: "ftp://x", API_KEY: "k" },
          OTHER_CONFIG: {},
        }),
      );
      assert.throws(() => readConfigFile(file, { schemas: SCHEMAS }), {
        message: [
          `${file} → OTHER_CONFIG is not a setting this tool reads`,
          `${file} → CONFIG.API_KEY is not a setting this tool reads`,
          `${file} → CONFIG.CACHE_SECONDS must be a whole number above 0; it is 0`,
          `${file} → CONFIG.BASE_URL must be an http or https url; it is "ftp://x"`,
        ].join("\n"),
      });
    });

    it("reads a missing optional file as no values, checking nothing", () => {
      assert.deepEqual(
        readConfigFile(path.join(folder, "absent.json"), { schemas: SCHEMAS }),
        {},
      );
    });
  });
});

describe("readShippedConfig", () => {
  it("reads the shipped defaults when they set every config object and field the schemas name", () => {
    const file = write(
      "config-example.json",
      '{ "CONFIG": { "CACHE_SECONDS": 60, "BASE_URL": "https://example.com" } }',
    );
    assert.deepEqual(readShippedConfig(file, SCHEMAS), {
      CONFIG: { CACHE_SECONDS: 60, BASE_URL: "https://example.com" },
    });
  });

  it("refuses shipped defaults that leave out a config object or a field the schemas name, naming each", () => {
    const fieldLeftOut = write(
      "field-left-out.json",
      '{ "CONFIG": { "CACHE_SECONDS": 60 } }',
    );
    assert.throws(() => readShippedConfig(fieldLeftOut, SCHEMAS), {
      message: `${fieldLeftOut} → CONFIG.BASE_URL is missing`,
    });
    const objectLeftOut = write("object-left-out.json", "{}");
    assert.throws(() => readShippedConfig(objectLeftOut, SCHEMAS), {
      message: `${objectLeftOut} → CONFIG is missing`,
    });
  });

  it("refuses missing shipped defaults, naming the file", () => {
    const file = path.join(folder, "no-example.json");
    assert.throws(
      () => readShippedConfig(file, SCHEMAS),
      (error) => error.message.startsWith(`Cannot read ${file}: `),
    );
  });
});

describe("readLaidConfig", () => {
  it("lays a config file's values over the shipped defaults, field by field, or takes the shipped defaults when the file is missing", () => {
    const shipped = write(
      "laid-example.json",
      '{ "CONFIG": { "CACHE_SECONDS": 60, "BASE_URL": "https://example.com" } }',
    );
    const own = write(
      "laid-config.json",
      '{ "CONFIG": { "CACHE_SECONDS": 120 } }',
    );
    assert.deepEqual(readLaidConfig(shipped, own, { schemas: SCHEMAS }), {
      CONFIG: { CACHE_SECONDS: 120, BASE_URL: "https://example.com" },
    });
    assert.deepEqual(
      readLaidConfig(shipped, path.join(folder, "no-config.json"), {
        schemas: SCHEMAS,
      }),
      { CONFIG: { CACHE_SECONDS: 60, BASE_URL: "https://example.com" } },
    );
  });
});

describe("the command line and the open function, on the shipped defaults", () => {
  const RUNNER_CHECK = new URL("./fixtures/runner-check.gs", import.meta.url);

  /** The fixture's field the tests set: the address its requests go to. */
  const URL_SCHEMAS = Object.freeze({
    CONFIG: Object.freeze({
      type: "object",
      additionalProperties: false,
      properties: { BASE_URL: KINDS.url },
      description: "fields of CONFIG",
    }),
  });

  /**
   * Runs a command line that prints what the fixture's `getText` gives for
   * a path.
   *
   * @param {string[]} args - The arguments: the path, then any options
   * @param {string} shippedConfigFile - The shipped defaults
   * @param {function} fetch - The stand-in fetch
   * @returns {Promise<{exitCode: number, stderr: string}>} The exit code, and what went to stderr
   */
  async function runGetText(args, shippedConfigFile, fetch) {
    let stderr = "";
    const exitCode = await runScriptCommandLine(
      {
        argv: ["node", "get-text", ...args],
        scriptPath: RUNNER_CHECK,
        shippedConfigFile,
        defaultConfigFile: path.join(folder, "no-default-config.json"),
        configSchemas: URL_SCHEMAS,
        describe: (program, runCall) =>
          program
            .argument("<path>")
            .action((at, _options, command) =>
              runCall("getText", [at], command),
            ),
        textAnswers: ["getText"],
      },
      {
        fetch,
        stdout: { write: () => {} },
        stderr: { write: (text) => (stderr += text) },
      },
    );
    return { exitCode, stderr };
  }

  it("runs the script on the shipped defaults, in place of the values written in it, with --config's values laid over them", async () => {
    const shipped = write(
      "url-example.json",
      '{ "CONFIG": { "BASE_URL": "http://shipped.invalid" } }',
    );
    const own = write(
      "url-config.json",
      '{ "CONFIG": { "BASE_URL": "http://own.invalid" } }',
    );
    const fetch = standInFetch(() => ({ status: 200, text: "ok" }));
    assert.equal((await runGetText(["/a"], shipped, fetch)).exitCode, 0);
    assert.equal(
      (await runGetText(["/b", "--config", own], shipped, fetch)).exitCode,
      0,
    );
    assert.deepEqual(
      fetch.requests.map((request) => request.url),
      ["http://shipped.invalid/a", "http://own.invalid/b"],
    );
  });

  it("prints, with --verbose, each line the script logs on stderr, marked with its level, and a line of the level warn in LP Ranger's colors of a warning at a terminal", async () => {
    const shipped = write(
      "shout-example.json",
      '{ "CONFIG": { "BASE_URL": "http://shipped.invalid" } }',
    );
    const stderr = {
      isTTY: true,
      text: "",
      write(text) {
        stderr.text += text;
      },
    };
    const exitCode = await runScriptCommandLine(
      {
        argv: ["node", "shout", "hi", "--verbose"],
        scriptPath: RUNNER_CHECK,
        shippedConfigFile: shipped,
        defaultConfigFile: path.join(folder, "no-default-config.json"),
        configSchemas: URL_SCHEMAS,
        describe: (program, runCall) =>
          program
            .argument("<text>")
            .action((text, _options, command) =>
              runCall("shout", [text], command),
            ),
        textAnswers: ["shout"],
      },
      {
        fetch: standInFetch(() => ({ status: 200, text: "ok" })),
        stdout: { write: () => {} },
        stderr,
      },
    );
    assert.equal(exitCode, 0);
    assert.equal(
      stderr.text,
      `log: said hi\n${warningText("warn: warned hi", stderr)}\n`,
    );
  });

  it("refuses shipped defaults that leave out a field, before the script asks anything", async () => {
    const shipped = write("url-left-out.json", '{ "CONFIG": {} }');
    const fetch = standInFetch(() => ({ status: 200, text: "ok" }));
    assert.deepEqual(await runGetText(["/a"], shipped, fetch), {
      exitCode: 1,
      stderr: `${shipped} → CONFIG.BASE_URL is missing\n`,
    });
    assert.deepEqual(fetch.requests, []);
  });

  it("opens the script on the shipped defaults, with the config given laid over them", async () => {
    const shipped = write(
      "open-example.json",
      '{ "CONFIG": { "BASE_URL": "http://shipped.invalid" } }',
    );
    const fetch = standInFetch(() => ({ status: 200, text: "ok" }));
    for (const config of [
      undefined,
      { CONFIG: { BASE_URL: "http://given.invalid" } },
    ]) {
      const functions = await openScriptFunctions(RUNNER_CHECK, ["getText"], {
        shippedConfigFile: shipped,
        defaultConfigFile: path.join(folder, "no-default-config.json"),
        config,
        configSchemas: URL_SCHEMAS,
        fetch,
      });
      try {
        assert.equal(await functions.getText("/c"), "200 ok");
      } finally {
        await functions.close();
      }
    }
    assert.deepEqual(
      fetch.requests.map((request) => request.url),
      ["http://shipped.invalid/c", "http://given.invalid/c"],
    );
  });
});

describe("layConfig", () => {
  it("lays values over a config, object by object, keeping its other fields", () => {
    const config = {
      CONFIG: { CACHE_SECONDS: 60, API_KEY: "placeholder" },
      OTHER: { A: 1 },
    };
    assert.deepEqual(
      layConfig(config, {
        CONFIG: { API_KEY: "opened-key" },
        X1_CONFIG: { API_KEY: "x1-key" },
      }),
      {
        CONFIG: { CACHE_SECONDS: 60, API_KEY: "opened-key" },
        OTHER: { A: 1 },
        X1_CONFIG: { API_KEY: "x1-key" },
      },
    );
    assert.deepEqual(config.CONFIG.API_KEY, "placeholder");
  });
});
