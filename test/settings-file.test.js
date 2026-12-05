/**
 * Tests for `lib/settings-file.js`, which reads a file of settings written
 * in JSON: a missing file gives no settings unless it is required, a file
 * that cannot be read, is not JSON or holds no JSON object is an error
 * that names it, and a file its schema finds a problem in is refused,
 * every problem listed; checks settings about to be written by the same
 * rule (`checkSettings`); and reads a tool's two settings files, its
 * shipped defaults with the owner's file laid over them
 * (`readLaidSettings`); reads shipped defaults that may leave out the
 * settings named optional (`readShippedSettings`); and lays one object of
 * settings over another (`laySettings`).
 * @module test/settings-file.test
 *
 * The files are written in a temp folder of the tests' own
 * (`helpers/temp-folders.js`), removed afterwards.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  checkSettings,
  laySettings,
  readLaidSettings,
  readOwnSettings,
  readSettingsFile,
  readShippedSettings,
} from "../lib/settings-file.js";
import { KINDS } from "../lib/settings-schema.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

let folder;

before(() => {
  folder = makeTempFolder("settings");
});

after(removeTempFolders);

/**
 * Writes a file in the tests' folder.
 *
 * @param {string} name - The file's name
 * @param {string} text - Its text
 * @returns {string} Its path
 */
function write(name, text) {
  const file = path.join(folder, name);
  fs.writeFileSync(file, text);
  return file;
}

describe("readSettingsFile", () => {
  it("gives the file's JSON object, every field kept", () => {
    const file = write(
      "config.json",
      '{ "rpcUrl": "https://rpc.test", "apiKeys": ["dextools"], "epochs": null }',
    );
    assert.deepEqual(readSettingsFile(file), {
      rpcUrl: "https://rpc.test",
      apiKeys: ["dextools"],
      epochs: null,
    });
  });

  it("gives no settings for a missing file, unless the caller marks it required", () => {
    const file = path.join(folder, "missing.json");
    assert.deepEqual(readSettingsFile(file), {});
    assert.throws(
      () => readSettingsFile(file, { required: true }),
      (error) => error.message.startsWith(`Cannot read ${file}: ENOENT`),
    );
  });

  it("refuses a file it cannot read, though it is not required", () => {
    // A folder exists but cannot be read as a file
    const file = path.join(folder, "a-folder.json");
    fs.mkdirSync(file);
    assert.throws(
      () => readSettingsFile(file),
      (error) => error.message.startsWith(`Cannot read ${file}: EISDIR`),
    );
  });

  it("refuses a file that is not JSON, naming it, though it is not required", () => {
    const file = write("broken.json", '{ "rpcUrl": ');
    assert.throws(
      () => readSettingsFile(file),
      (error) => error.message.startsWith(`${file} is not valid JSON: `),
    );
  });

  it("refuses JSON that is not an object", () => {
    for (const [name, text] of [
      ["list.json", '["dextools"]'],
      ["null.json", "null"],
      ["number.json", "7"],
    ]) {
      const file = write(name, text);
      assert.throws(() => readSettingsFile(file), {
        message: `${file} holds no JSON object`,
      });
    }
  });

  describe("with the file's schema", () => {
    /** A schema of two settings, one required. */
    const SCHEMA = {
      type: "object",
      additionalProperties: false,
      required: ["rpcUrl"],
      properties: { rpcUrl: KINDS.url, maxCandles: KINDS.wholeAbove0 },
    };

    it("gives the settings when the schema finds no problem", () => {
      const file = write("good.json", '{ "rpcUrl": "https://rpc.test" }');
      assert.deepEqual(readSettingsFile(file, { schema: SCHEMA }), {
        rpcUrl: "https://rpc.test",
      });
    });

    it("refuses the file, listing every problem at once under the name given", () => {
      const file = write("bad.json", '{ "maxCandles": 0, "colour": "red" }');
      assert.throws(
        () => readSettingsFile(file, { schema: SCHEMA, name: "config.json" }),
        (error) => {
          assert.deepEqual(error.problems, [
            "config.json → rpcUrl is missing",
            "config.json → colour is not a setting this tool reads",
            "config.json → maxCandles must be a whole number above 0; it is 0",
          ]);
          assert.equal(error.message, error.problems.join("\n"));
          return true;
        },
      );
    });

    it("gives no settings for a missing file that is not required, checking nothing", () => {
      assert.deepEqual(
        readSettingsFile(path.join(folder, "absent.json"), { schema: SCHEMA }),
        {},
      );
    });
  });
});

describe("checkSettings", () => {
  const SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["rpcUrl"],
    properties: { rpcUrl: KINDS.url },
  };

  it("passes settings the schema finds no problem in, and hands them back", () => {
    assert.deepEqual(
      checkSettings({ rpcUrl: "https://rpc.test" }, SCHEMA, {
        name: "keys.json",
      }),
      { rpcUrl: "https://rpc.test" },
    );
  });

  it("refuses settings as readSettingsFile refuses a file, listing every problem under the name given", () => {
    assert.throws(
      () => checkSettings({ colour: "red" }, SCHEMA, { name: "keys.json" }),
      (error) => {
        assert.deepEqual(error.problems, [
          "keys.json → rpcUrl is missing",
          "keys.json → colour is not a setting this tool reads",
        ]);
        assert.equal(error.message, error.problems.join("\n"));
        return true;
      },
    );
  });
});

describe("readLaidSettings, a tool's shipped defaults with the owner's file laid over them", () => {
  const SCHEMA = {
    type: "object",
    additionalProperties: false,
    properties: {
      rpcUrl: KINDS.url,
      maxCandles: KINDS.wholeAbove0,
      moralis: {
        type: "object",
        additionalProperties: false,
        properties: { chain: KINDS.text, days: KINDS.wholeAbove0 },
      },
      _maxCandles_comment: KINDS.text,
    },
  };
  const SHIPPED = {
    rpcUrl: "https://rpc.test",
    maxCandles: 1000,
    moralis: { chain: "pulse", days: 7 },
    _maxCandles_comment: "How many candles to read.",
  };

  /**
   * Writes a tool's two settings files, the owner's only when given.
   *
   * @param {Object} shipped - The shipped defaults
   * @param {Object} [own] - The owner's settings; with none, the owner keeps no file
   * @returns {import('../lib/settings-file.js').SettingsFiles} The files, as the reader takes them
   */
  function files(shipped, own) {
    const ownFile = path.join(folder, "config.json");
    fs.rmSync(ownFile, { force: true });
    if (own !== undefined) fs.writeFileSync(ownFile, JSON.stringify(own));
    return {
      shippedFile: write("config-example.json", JSON.stringify(shipped)),
      ownFile,
      schema: SCHEMA,
      groups: ["moralis"],
      shippedName: "tool/config-example.json",
      ownName: "tool/config.json",
    };
  }

  it("gives the shipped defaults when the owner keeps no config.json", () => {
    assert.deepEqual(readLaidSettings(files(SHIPPED)), SHIPPED);
  });

  it("lays the owner's settings over them: a setting given replaces the shipped one whole, and in a group each field given replaces the same field, the group's other fields kept", () => {
    assert.deepEqual(
      readLaidSettings(
        files(SHIPPED, { maxCandles: 77, moralis: { days: 30 } }),
      ),
      { ...SHIPPED, maxCandles: 77, moralis: { chain: "pulse", days: 30 } },
    );
  });

  it("refuses shipped defaults that leave out a setting or a field of a group, listing every one, and takes them without a comment", () => {
    assert.throws(
      () =>
        readLaidSettings(
          files({ rpcUrl: "https://rpc.test", moralis: { chain: "pulse" } }),
        ),
      (error) => {
        assert.deepEqual(error.problems, [
          "tool/config-example.json → maxCandles is missing",
          "tool/config-example.json → moralis.days is missing",
        ]);
        return true;
      },
    );
    const uncommented = {
      rpcUrl: "https://rpc.test",
      maxCandles: 1000,
      moralis: { chain: "pulse", days: 7 },
    };
    assert.deepEqual(readLaidSettings(files(uncommented)), uncommented);
  });

  it("refuses an owner's file that holds a key the schema does not name, or a value of the wrong kind, listing every problem", () => {
    assert.throws(
      () =>
        readLaidSettings(
          files(SHIPPED, { maxcandles: 77, moralis: { days: 0 } }),
        ),
      (error) => {
        assert.deepEqual(error.problems, [
          "tool/config.json → maxcandles is not a setting this tool reads",
          "tool/config.json → moralis.days must be a whole number above 0; it is 0",
        ]);
        return true;
      },
    );
  });

  it("reads either file alone, for a tool that answers --help from its shipped defaults when the owner's file is refused", () => {
    const refused = files(SHIPPED, { maxCandles: 0 });
    assert.deepEqual(readShippedSettings(refused), SHIPPED);
    assert.throws(() => readOwnSettings(refused), {
      message:
        "tool/config.json → maxCandles must be a whole number above 0; it is 0",
    });
  });

  it("refuses a missing owner's file when it is required, as when the owner names one", () => {
    assert.throws(
      () => readLaidSettings({ ...files(SHIPPED), ownRequired: true }),
      /: Cannot read \S*config\.json: ENOENT/,
    );
  });
});

describe("readShippedSettings, with settings the shipped defaults may leave out", () => {
  const SCHEMA = {
    type: "object",
    properties: { apiKeys: KINDS.text, ranked: KINDS.wholeAbove0 },
  };

  it("requires every setting but those named optional, and holds an optional one to its kind when it is there", () => {
    const shippedFile = write(
      "config-example.json",
      JSON.stringify({ apiKeys: "coingecko" }),
    );
    assert.throws(
      () => readShippedSettings({ shippedFile, schema: SCHEMA }),
      /config-example\.json → ranked is missing$/,
    );
    assert.deepEqual(
      readShippedSettings({
        shippedFile,
        schema: SCHEMA,
        optional: ["ranked"],
      }),
      { apiKeys: "coingecko" },
    );
    const withRanked = write(
      "config-example.json",
      JSON.stringify({ apiKeys: "coingecko", ranked: 0 }),
    );
    assert.throws(
      () =>
        readShippedSettings({
          shippedFile: withRanked,
          schema: SCHEMA,
          optional: ["ranked"],
        }),
      /config-example\.json → ranked must be/,
    );
  });
});

describe("laySettings", () => {
  it("keeps a group's shipped fields when the settings laid over them hold the group with no value, as a program's own may", () => {
    assert.deepEqual(
      laySettings({ CONFIG: { a: 1, b: 2 } }, { CONFIG: undefined }, [
        "CONFIG",
      ]),
      { CONFIG: { a: 1, b: 2 } },
    );
  });
});

describe("the addresses of a settings file", () => {
  /** HEX's contract, in EIP-55's case. */
  const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

  /** The wrapped-SOL mint, an SVM address. */
  const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

  const SCHEMA = {
    type: "object",
    additionalProperties: false,
    properties: {
      contract: KINDS.contractAddress,
      wallets: {
        type: "object",
        propertyNames: { type: "string", format: "eip55-address" },
        additionalProperties: KINDS.text,
        description: "the wallets' names, by address",
      },
      list: {
        type: "array",
        items: KINDS.contractAddress,
        description: "a list of addresses",
      },
    },
  };

  it("are handed on in their canonical form, an EVM address in EIP-55's case, a value or a key, whatever case the file writes it in, and an SVM address as written", () => {
    assert.deepEqual(
      checkSettings(
        {
          contract: HEX.toLowerCase(),
          wallets: { [`0x${HEX.slice(2).toUpperCase()}`]: "Mine" },
          list: [WRAPPED_SOL, HEX.toLowerCase()],
        },
        SCHEMA,
        { name: "config.json" },
      ),
      { contract: HEX, wallets: { [HEX]: "Mine" }, list: [WRAPPED_SOL, HEX] },
    );
  });

  it("refuse an object that names one address twice, in different letter cases, with every other problem", () => {
    assert.throws(
      () =>
        checkSettings(
          {
            wallets: { [HEX]: "Mine", [HEX.toLowerCase()]: "Mine too" },
            colour: "red",
          },
          SCHEMA,
          { name: "config.json" },
        ),
      (error) => {
        assert.deepEqual(error.problems, [
          `config.json → wallets names the address ${HEX} twice, in different letter cases`,
          "config.json → colour is not a setting this tool reads",
        ]);
        return true;
      },
    );
  });

  it("are handed on in their canonical form by readSettingsFile, with no schema too", () => {
    const file = path.join(makeTempFolder("settings-addresses"), "config.json");
    fs.writeFileSync(file, JSON.stringify({ token: HEX.toLowerCase() }));
    assert.deepEqual(readSettingsFile(file), { token: HEX });
    assert.deepEqual(
      readSettingsFile(file, {
        schema: { type: "object", properties: { token: KINDS.address } },
      }),
      { token: HEX },
    );
  });
});
