/**
 * Tests for bin/end-user/crypto-price-fetchers.js, the Node version of the
 * current-price script, crypto-price-fetchers/src/crypto-price-fetchers.gs
 * and crypto-price-fetchers-current.gs.
 * @module test/crypto-price-fetchers.test
 *
 * The real `.gs` runs under the real runner. Its requests go to a stand-in
 * fetch (`helpers/stand-in-web.js`) that answers for DexTools and x1.ninja,
 * and, in a test of current-price, CoinGecko,
 * so the tests ask nothing outside the computer. Each test opens
 * the script afresh, so its first request never waits for the script's
 * spacing of calls, 0.7 seconds after the last one; a test that makes
 * several requests waits that long between them.
 *
 * The command line's keys are in a key file in a temp folder, removed
 * afterwards, and every environment a test passes names that file and
 * holds no `API_KEYS_PASSWORD` the test did not set, so no test opens the
 * owner's keys.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { saveEncryptedKey } from "../api-key-store/index.js";
import {
  DEFAULT_CONFIG_FILE,
  openCryptoPriceFetchers,
  runCommandLine,
} from "../bin/end-user/crypto-price-fetchers.js";
import { createAppsScriptServices } from "../apps-script-runner/apps-script-services.js";
import { loadAppsScript } from "../apps-script-runner/load-apps-script.js";
import { capturedOutput } from "./helpers/captured-output.js";
import { standInFetch } from "./helpers/stand-in-web.js";
import {
  childEnvironment,
  keyStoreEnvironment,
} from "./helpers/child-environment.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

const DEXTOOLS = "https://public-api.dextools.io/standard/v2";
const X1_NINJA = "https://api.x1.ninja/v1";
const TOKEN = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";
const POOL = "0x69D91B94f0AaF8e8A2586909fA77A5c2c89818d5";
const X1_POOL = "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR";
const X1_MINT = "So11111111111111111111111111111111111111112";
const KEYS = { dextools: "dextools-key", x1ninja: "x1-ninja-key" };

/**
 * Answers as the stand-in DexTools and x1.ninja do for the tests' token and pools. The
 * DexTools key check, its list of blockchains, takes the key
 * `dextools-key` alone.
 *
 * @param {{url: string, headers: Object<string, string>}} request - The request
 * @returns {*} The response (`standInFetch`)
 */
function answerAsDexToolsAndX1Ninja({ url, headers }) {
  if (url === `${DEXTOOLS}/blockchain?sort=name&order=asc`) {
    return headers["x-api-key"] === "dextools-key"
      ? { statusCode: 200, data: [] }
      : { status: 403, text: '{"message":"Forbidden"}' };
  }
  if (url === `${DEXTOOLS}/token/ether/${TOKEN.toLowerCase()}/price`)
    return { statusCode: 200, data: { price: 1.23 } };
  if (url === `${DEXTOOLS}/pool/ether/${POOL.toLowerCase()}/price`)
    return { statusCode: 200, data: { price: 4.56 } };
  if (url === `${DEXTOOLS}/token/pulse/${TOKEN.toLowerCase()}/info`)
    return { statusCode: 200, data: { fdv: 5000000 } };
  if (url === `${X1_NINJA}/pools/${X1_POOL}`)
    return { pool: { address: X1_POOL, priceUsd: "0.27", fdv: 123456 } };
  return null;
}

/**
 * Opens the Node version with the keys given and the stand-in fetch, runs
 * `use` on it, and closes it.
 *
 * @param {function(Object, function): Promise<void>} use - Takes the open functions and the stand-in fetch
 * @param {Object} [apiKeys=KEYS] - The keys the script sends
 * @returns {Promise<void>} Settles once closed
 */
async function withFetchers(use, apiKeys = KEYS) {
  const fetch = standInFetch(answerAsDexToolsAndX1Ninja);
  const fetchers = await openCryptoPriceFetchers({
    config: {},
    apiKeys,
    fetch,
  });
  try {
    await use(fetchers, fetch);
  } finally {
    await fetchers.close();
  }
}

describe("openCryptoPriceFetchers", () => {
  it("prices a token from DexTools, sending the DexTools key it is given", async () => {
    await withFetchers(async (fetchers, fetch) => {
      assert.equal(await fetchers.dexToolsGetTokenPrice("ether", TOKEN), 1.23);
      assert.equal(fetch.requests[0].headers["x-api-key"], "dextools-key");
    });
  });

  it("asks DexTools for an EVM address in lower case, whatever case it was given in, and x1.ninja for an X1 address as given", async () => {
    await withFetchers(async (fetchers, fetch) => {
      await fetchers.dexToolsGetTokenPrice("ether", TOKEN);
      await fetchers.dexToolsGetTokenPrice(
        "ether",
        TOKEN.toUpperCase().replace("0X", "0x"),
      );
      await fetchers.dexToolsGetTokenFDV("pulse", TOKEN);
      await fetchers.dexToolsGetTokenPrice("x1", X1_MINT, [[X1_POOL, 0]]);
      const asked = fetch.requests.map((request) => request.url);
      assert.ok(
        asked.includes(`${DEXTOOLS}/token/ether/${TOKEN.toLowerCase()}/price`),
      );
      assert.ok(
        asked.includes(`${DEXTOOLS}/token/pulse/${TOKEN.toLowerCase()}/info`),
      );
      assert.ok(asked.every((url) => !url.includes(TOKEN)));
      assert.ok(asked.some((url) => url.includes(X1_POOL)));
    });
  });

  it("prices a token in the pool given, as a Sheets range gives it", async () => {
    await withFetchers(async (fetchers) => {
      assert.equal(
        await fetchers.dexToolsGetTokenPrice("ether", TOKEN, [[POOL, 0]]),
        4.56,
      );
    });
  });

  it("prices the token itself when the pool's cell is empty, or the range names no pool", async () => {
    await withFetchers(async (fetchers) => {
      for (const noPool of [[[""]], [["", 0]], [[0, 0]], [], undefined]) {
        assert.equal(
          await fetchers.dexToolsGetTokenPrice("ether", TOKEN, noPool),
          1.23,
        );
      }
    });
  });

  it("gives a token's current price from the first service, in the order of priority for current values, that has one, and a symbol's from the repo's token list", async () => {
    const fetch = standInFetch(({ url }) => {
      if (url.includes("api.coingecko.com"))
        return [{ current_price: 70000, fully_diluted_valuation: 1.4e12 }];
      return answerAsDexToolsAndX1Ninja({ url, headers: {} });
    });
    const fetchers = await openCryptoPriceFetchers({
      config: {},
      apiKeys: { ...KEYS, currentPriority: ["dextools", "coingecko"] },
      fetch,
    });
    try {
      assert.equal(await fetchers.getTokenCurrentPrice("ether", TOKEN), 1.23);
      assert.equal(
        await fetchers.getTokenCurrentPrice("bitcoin", "btc"),
        70000,
      );
      assert.equal(await fetchers.getTokenCurrentFDV("bitcoin", "btc"), 1.4e12);
      assert.match(
        await fetchers.getTokenCurrentPrice("ether", "no-such-token"),
        /^Unknown token "no-such-token"/,
      );
    } finally {
      await fetchers.close();
    }
  });

  it("gives a token's FDV from DexTools", async () => {
    await withFetchers(async (fetchers) => {
      assert.equal(await fetchers.dexToolsGetTokenFDV("pulse", TOKEN), 5000000);
    });
  });

  it("prices an X1 pool through x1.ninja, sending the x1.ninja key it is given", async () => {
    await withFetchers(async (fetchers, fetch) => {
      assert.equal(
        await fetchers.dexToolsGetTokenPrice("x1", X1_MINT, [[X1_POOL, 0]]),
        0.27,
      );
      assert.equal(
        fetch.requests[0].headers.authorization,
        "Bearer x1-ninja-key",
      );
    });
  });

  it("gives 0 when the stand-in DexTools gives no price for the token, as the sheet does", async () => {
    await withFetchers(async (fetchers) => {
      assert.equal(await fetchers.dexToolsGetTokenPrice("bsc", TOKEN), 0);
    });
  });

  it("sends the placeholder written in the script when it is given no key", async () => {
    await withFetchers(async (fetchers, fetch) => {
      await fetchers.dexToolsGetTokenPrice("ether", TOKEN);
      assert.equal(
        fetch.requests[0].headers["x-api-key"],
        "set_by_the_build_step",
      );
    }, {});
  });

  it("reads crypto-price-fetchers/config.json when no other file is named, a file git ignores", () => {
    const repoTop = fileURLToPath(new URL("..", import.meta.url));
    assert.equal(
      DEFAULT_CONFIG_FILE,
      path.join(repoTop, "crypto-price-fetchers", "config.json"),
    );
    assert.equal(
      spawnSync("git", ["check-ignore", "-q", DEFAULT_CONFIG_FILE], {
        cwd: repoTop,
      }).status,
      0,
    );
  });
});

describe("getSeaCreatureSize", () => {
  it("gives the size of each range of a share of the fully diluted total, an empty cell as 0, and a message for text", () => {
    const script = loadAppsScript(
      [
        {
          source: fs.readFileSync(
            new URL(
              "../crypto-price-fetchers/src/crypto-price-fetchers.gs",
              import.meta.url,
            ),
            "utf8",
          ),
          filename: "crypto-price-fetchers/src/crypto-price-fetchers.gs",
        },
      ],
      createAppsScriptServices({ fetchSync: () => ({ failure: "no web" }) }),
    );
    const size = (fraction) => script.getSeaCreatureSize(fraction);
    assert.deepEqual(
      [0, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1, 1].map(size),
      [
        "🐚 Silent Shell",
        "🦐 Shy Shrimp",
        "🦀 Cool Crab",
        "🐢 Tinkering Turtle",
        "🦑 Swifty Squid",
        "🐬 Dabbing Dolphin",
        "🦈 Super Shark",
        "🐋 Winning Whale",
        "🔱 Prosperous Poseidon",
        "🌊 Wide Ocean",
      ],
    );
    assert.equal(size(0.99999), "🔱 Prosperous Poseidon");
    assert.equal(size(""), "🐚 Silent Shell");
    assert.equal(
      size("big"),
      'The fractional ownership must be a number, not "big"',
    );
  });
});

describe("crypto-price-fetchers.js, the command line", () => {
  let folder;
  let configFile;
  let keyFile;

  before(async () => {
    folder = makeTempFolder("cli");
    configFile = path.join(folder, "config.json");
    fs.writeFileSync(configFile, JSON.stringify({}));
    keyFile = path.join(folder, "api-keys.json");
    await saveEncryptedKey(keyFile, "dextools", KEYS.dextools, "pw");
    await saveEncryptedKey(keyFile, "x1ninja", KEYS.x1ninja, "pw");
  });

  after(removeTempFolders);

  /**
   * A password prompt that must not be shown.
   *
   * @param {string} prompt - The prompt
   * @returns {Promise<string>} Never: it fails the test
   */
  async function askNothing(prompt) {
    assert.fail(`Asked ${prompt}`);
  }

  /**
   * Runs the command line with the stand-in fetch, and the key file and
   * password given.
   *
   * @param {string[]} args - The arguments after the file's name
   * @param {Object} [keys] - The environment and the password prompt: by default the tests' key file, unlocked
   * @param {function} [answer=answerAsDexToolsAndX1Ninja] - The stand-in's answers
   * @returns {Promise<{exitCode: number, stdout: string, stderr: string, fetch: function}>} What it did, and the stand-in fetch
   */
  async function run(args, keys = {}, answer = answerAsDexToolsAndX1Ninja) {
    const stdout = capturedOutput();
    const stderr = capturedOutput();
    const fetch = standInFetch(answer);
    const exitCode = await runCommandLine(
      ["node", "crypto-price-fetchers.js", ...args],
      {
        fetch,
        stdout,
        stderr,
        env: keyStoreEnvironment(
          keys.env ?? { API_KEYS_FILE_PATH: keyFile, API_KEYS_PASSWORD: "pw" },
        ),
        ask: keys.ask ?? askNothing,
        sleep: async () => {},
      },
    );
    return { exitCode, stdout: stdout.text, stderr: stderr.text, fetch };
  }

  /**
   * What a run printed, without its stand-in fetch.
   *
   * @param {{exitCode: number, stdout: string, stderr: string}} result - What `run` gave
   * @returns {{exitCode: number, stdout: string, stderr: string}} The exit code and what it printed
   */
  function printed({ exitCode, stdout, stderr }) {
    return { exitCode, stdout, stderr };
  }

  it("prints the price, with exit code 0, sending the DexTools key it opened with API_KEYS_PASSWORD", async () => {
    const result = await run(["price", "ether", TOKEN, "--config", configFile]);
    assert.deepEqual(printed(result), {
      exitCode: 0,
      stdout: "1.23\n",
      stderr: "",
    });
    assert.deepEqual(
      result.fetch.requests.map((request) => [
        new URL(request.url).pathname,
        request.headers["x-api-key"],
      ]),
      [
        ["/standard/v2/blockchain", "dextools-key"],
        [
          `/standard/v2/token/ether/${TOKEN.toLowerCase()}/price`,
          "dextools-key",
        ],
      ],
    );
  });

  it("asks for the password when API_KEYS_PASSWORD is not set", async () => {
    const asked = [];
    const ask = async (prompt) => {
      asked.push(prompt);
      return "pw";
    };
    const result = await run(
      ["price", "ether", TOKEN, "--config", configFile],
      { env: { API_KEYS_FILE_PATH: keyFile }, ask },
    );
    assert.equal(result.stdout, "1.23\n");
    assert.deepEqual(asked, [`Password for the api keys in ${keyFile}: `]);
  });

  it("stops before asking a price, with exit code 1, when the stand-in DexTools refuses the saved key", async () => {
    const refusing = (request) =>
      request.url.includes("/blockchain?")
        ? { status: 403, text: '{"message":"Forbidden"}' }
        : answerAsDexToolsAndX1Ninja(request);
    const result = await run(
      ["price", "ether", TOKEN, "--config", configFile],
      {},
      refusing,
    );
    assert.equal(result.exitCode, 1);
    assert.match(
      result.stderr,
      /^DexTools refused the api key saved in .*api-keys\.json\. Save a new one, in the project's top folder: npm run api-keys -- set dextools\n$/,
    );
    assert.ok(
      result.fetch.requests.every((request) =>
        request.url.includes("/blockchain?"),
      ),
    );
  });

  it("sends the placeholder written in the script, asking nothing, when no key is saved", async () => {
    const env = {
      API_KEYS_FILE_PATH: path.join(folder, "no-such-api-keys.json"),
    };
    const result = await run(
      ["price", "ether", TOKEN, "--config", configFile],
      { env },
    );
    assert.equal(
      result.fetch.requests[0].headers["x-api-key"],
      "set_by_the_build_step",
    );
  });

  it("prints current-price's number from the services in the order of priority for current values, opening the keys it sends", async () => {
    const result = await run([
      "current-price",
      "ether",
      TOKEN,
      "--config",
      configFile,
    ]);
    assert.deepEqual(printed(result), {
      exitCode: 0,
      stdout: "1.23\n",
      stderr: "",
    });
    const priceRequest = result.fetch.requests.find((request) =>
      request.url.endsWith("/price"),
    );
    assert.equal(priceRequest.headers["x-api-key"], "dextools-key");
  });

  it("takes on current-price an EVM address whose EIP-55 checksum fails, through the address checks the runner hands the script, and asks for it in lower case", async () => {
    const flipped = "0x2b591e99afE9f32eAA6214f7B7629768c40eeb39";
    const result = await run([
      "current-price",
      "ether",
      flipped,
      "--config",
      configFile,
    ]);
    assert.deepEqual(printed(result), {
      exitCode: 0,
      stdout: "1.23\n",
      stderr: "",
    });
    const priceRequest = result.fetch.requests.find((request) =>
      request.url.endsWith("/price"),
    );
    assert.ok(
      priceRequest.url.endsWith(`/${flipped.toLowerCase()}/price`),
      priceRequest.url,
    );
  });

  it("prints a holding's sea creature size on stdout, with exit code 0, opening no key and asking nothing", async () => {
    const result = await run(["sea-creature-size", "0.0005"]);
    assert.equal(result.stdout, "🐬 Dabbing Dolphin\n");
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.fetch.requests, []);
  });

  it("refuses a sea creature size's fraction that is no number, naming the argument", async () => {
    const result = await run(["sea-creature-size", "big"]);
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /argument 'fraction'\. It is not a number\./);
  });

  it("prints an X1 pool's FDV, sending x1.ninja's key and opening no DexTools key", async () => {
    const result = await run([
      "fdv",
      "x1",
      X1_MINT,
      "--pool",
      X1_POOL,
      "--config",
      configFile,
    ]);
    assert.equal(result.stdout, "123456\n");
    assert.equal(result.exitCode, 0);
    assert.ok(
      result.fetch.requests.every((request) =>
        request.url.startsWith(X1_NINJA),
      ),
    );
    assert.ok(
      result.fetch.requests.every(
        (request) => request.headers.authorization === "Bearer x1-ninja-key",
      ),
    );
  });

  it("shows the script's log on stderr with --verbose", async () => {
    const result = await run([
      "price",
      "ether",
      TOKEN,
      "--config",
      configFile,
      "--verbose",
    ]);
    assert.match(
      result.stderr,
      /^log: \[PRICE\] Fetching: https:\/\/public-api\.dextools\.io/m,
    );
    assert.equal(result.stdout, "1.23\n");
  });

  it("answers --help on stdout, with exit code 0, asking no password", async () => {
    const result = await run(["--help"], {
      env: { API_KEYS_FILE_PATH: keyFile },
      ask: askNothing,
    });
    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /Usage: crypto-price-fetchers/);
    assert.match(result.stdout, /price .*<chain> <token>/);
    assert.match(result.stdout, /fdv .*<chain> <token>/);
    assert.match(result.stdout, /Api keys:/);
    assert.match(result.stdout, /Exit codes:/);
    assert.equal(result.stderr, "");
  });

  it("says, in its help and each price command's, what a 0 it prints means, and lists the whole command's options in each command's", async () => {
    for (const command of [
      [],
      ["price"],
      ["fdv"],
      ["current-price"],
      ["current-fdv"],
    ]) {
      const result = await run([...command, "--help"], {
        env: { API_KEYS_FILE_PATH: keyFile },
        ask: askNothing,
      });
      assert.match(
        result.stdout,
        /What it prints:\n {2}The number the script would give a cell: the price, or the FDV, in USD\.\n {2}A 0 means that DexTools, or x1\.ninja for x1, has no data for the token or\n {2}pool, or refused the request/,
      );
      if (command.length > 0) {
        const globalOptions = result.stdout.indexOf("\nGlobal Options:\n");
        assert.ok(globalOptions > 0, "it has a Global Options section");
        const listed = result.stdout.slice(globalOptions);
        assert.ok(listed.includes("\n  -c, --config <file> "));
        assert.ok(listed.includes("\n  -v, --verbose "));
      }
    }
  });

  it("refuses a missing argument on stderr, with exit code 1", async () => {
    const result = await run(["price", "ether", "--config", configFile]);
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /missing required argument 'token'/);
  });

  it("refuses an empty argument, naming it", async () => {
    const result = await run(["price", " ", TOKEN, "--config", configFile]);
    assert.equal(result.exitCode, 1);
    assert.match(
      result.stderr,
      /is invalid for argument 'chain'\. It is empty\./,
    );
  });

  it("refuses a config file named on purpose that is missing, naming --config", async () => {
    const missing = path.join(folder, "missing.json");
    const result = await run(["price", "ether", TOKEN, "--config", missing]);
    assert.equal(result.exitCode, 1);
    assert.equal(
      result.stderr,
      `error: option '-c, --config <file>' argument '${missing}' is invalid. No file is at ${missing}.\n`,
    );
  });

  it("refuses a config file that sets a field the script reads as it loads, naming it, before it asks anything", async () => {
    const refused = path.join(folder, "refused.json");
    fs.writeFileSync(
      refused,
      JSON.stringify({ DEXTOOLS_CONFIG: { API_HOST: "https://example.com" } }),
    );
    const result = await run(["price", "ether", TOKEN, "--config", refused], {
      env: { API_KEYS_FILE_PATH: keyFile },
      ask: askNothing,
    });
    assert.equal(result.exitCode, 1);
    assert.ok(
      result.stderr.includes(
        `${refused} → DEXTOOLS_CONFIG.API_HOST is not a setting this tool reads`,
      ),
    );
    assert.deepEqual(result.fetch.requests, []);
  });

  it("runs as a program: node bin/end-user/crypto-price-fetchers.js --help", () => {
    const file = fileURLToPath(
      new URL("../bin/end-user/crypto-price-fetchers.js", import.meta.url),
    );
    const output = execFileSync(process.execPath, [file, "--help"], {
      encoding: "utf8",
      env: childEnvironment(),
      timeout: 15000,
    });
    assert.match(output, /Usage: crypto-price-fetchers/);
  });
});
