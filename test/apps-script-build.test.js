/**
 * Tests for build/tools/apps-script-build/, the build step: `npm run build apps-script`.
 * @module test/apps-script-build.test
 *
 * The build runs in process on a stand-in project, with stand-ins for what
 * reaches outside it (`helpers/apps-script-build-run.js`): DEX Screener's
 * part among them, whose download and compile `dex-screener.test.js`
 * tests. The scripts themselves are the repo's. No test opens the owner's
 * key file, and none passes a password it did not set.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createAppsScriptServices } from "../apps-script-runner/apps-script-services.js";
import { loadAppsScript } from "../apps-script-runner/load-apps-script.js";
import {
  APPS_SCRIPTS,
  BUILD_FOLDER,
} from "../build/tools/apps-script-build/index.js";
import { BUILT_FILE_NAME } from "../build/tools/apps-script-build/built-script.js";
import { RETRY_ADVICE } from "../build/tools/apps-script-build/dex-screener.js";
import { DEX_SCREENER } from "../build/tools/apps-script-build/dex-screener-files.js";
import {
  assertNoKey,
  makeBuildProject,
  runTestBuild,
  STAND_IN_DEX_SCREENER,
} from "./helpers/apps-script-build-run.js";
import { removeTempFolders } from "./helpers/temp-folders.js";

/**
 * The text of one of this repo's files.
 *
 * @param {string} file - Its path, from this folder
 * @returns {string} Its text
 */
const sourceOf = (file) =>
  fs.readFileSync(new URL(file, import.meta.url), "utf8");

/** The menu, its Settings dialog and the dialog's page, the built file's first three parts. */
const MENU_SOURCES = [
  sourceOf("../src/crypto-price-fetchers-menu.gs"),
  sourceOf("../src/crypto-price-fetchers-settings.gs"),
  sourceOf("../src/crypto-price-fetchers-settings-page.gs"),
];

/** The test to run in Apps Script, which the build joins after the scripts' files. */
const TESTS_SOURCE = sourceOf("../src/crypto-price-fetchers-tests.gs");

/** The committed text of each script file the build joins after the menu, in its order. */
const COMMITTED = APPS_SCRIPTS.flatMap((spec) => spec.files).map((file) =>
  fs.readFileSync(file.path, "utf8"),
);

/** The stand-in project the tests build (`makeBuildProject`). */
let project;

before(async () => {
  project = await makeBuildProject();
});

after(removeTempFolders);

/**
 * Runs the build on the stand-in project (`runTestBuild`).
 *
 * @param {string[]} args - The arguments after `build`
 * @param {Object} [options] - What differs from a desktop with xclip and saved keys (`runTestBuild`)
 * @returns {Promise<Object>} What the run did (`runTestBuild`)
 */
function build(args, options) {
  return runTestBuild(project, args, options);
}

/**
 * Asserts that each text is in the file, each after the one before.
 *
 * @param {string} file - The file's text
 * @param {string[]} texts - The texts, in order
 * @returns {void}
 */
function assertInOrder(file, texts) {
  let from = 0;
  for (const text of texts) {
    const at = file.indexOf(text.trimEnd(), from);
    assert.ok(
      at >= from,
      `a part is missing or out of order: ${text.slice(0, 60)}`,
    );
    from = at + text.trimEnd().length;
  }
}

/**
 * Loads a built file with the runner's services.
 *
 * @param {string} text - The file
 * @returns {Object} Its context
 */
function loadBuilt(text) {
  return loadAppsScript(
    [{ source: text, filename: BUILT_FILE_NAME }],
    createAppsScriptServices({ fetchSync: () => ({ failure: "no web here" }) }),
  );
}

describe("npm run build apps-script, on a desktop with a clipboard tool", () => {
  it("asks about DEX Screener's functions first, naming the commit and saying the step is optional", async () => {
    const result = await build(["apps-script"]);
    assert.equal(result.exitCode, 0, result.output);
    const question = result.questions[0];
    assert.match(
      question,
      /DEX Screener's Google Sheets functions \(DEX_SCREENER_PAIR_PROP, DEX_SCREENER_PAIR and DEX_SCREENER_REFRESH_INTERVAL\)/,
    );
    assert.ok(question.includes(`https://github.com/${DEX_SCREENER.repo}`));
    assert.ok(question.includes(`commit ${DEX_SCREENER.commit}`));
    assert.match(
      question,
      /This step is optional: if the build fails, run it again and answer n\./,
    );
    assert.match(question, /\(Y\/n\) $/);
    const [call] = result.dexScreenerCalls;
    assert.equal(result.dexScreenerCalls.length, 1);
    assert.equal(call.projectTop, project.top);
    assert.equal(call.fetch, globalThis.fetch);
    assert.equal(call.version, DEX_SCREENER);
    assert.match(result.stdout, /^The audit's line\.$/m);
  });

  it("copies the one file, every part in order with the keys set at its end, then clears the clipboard", async () => {
    const result = await build(["apps-script"]);
    assert.deepEqual(
      result.copies.map((copy) => copy.tool),
      ["xclip", "xclip"],
    );
    const [file, cleared] = result.copies.map((copy) => copy.text);
    assert.equal(cleared, "");
    assert.match(
      file,
      /^\/\*\*\n \* Crypto Price Fetchers – the one script file/,
    );
    assert.match(file, /Built on 2026-11-20 \(UTC\)/);
    assertInOrder(file, [
      ...MENU_SOURCES,
      ...COMMITTED,
      TESTS_SOURCE,
      STAND_IN_DEX_SCREENER.text,
    ]);
    for (const name of [
      "src/crypto-price-fetchers-menu.gs",
      "src/crypto-price-fetchers-settings.gs",
      "src/crypto-price-fetchers-settings-page.gs",
      "crypto-price-fetchers/src/crypto-price-fetchers.gs",
      "crypto-price-fetchers/src/crypto-price-fetchers-current.gs",
      "src/crypto-price-fetchers-tests.gs",
      "ADDRESS_CHECKS: isEvmAddress, isSvmAddress, canonicalAddress, requestAddress of lib/address-styles.js, compiled with the packages it imports",
    ]) {
      assert.ok(file.includes(`\n// ${name}\n`), name);
    }
    assert.ok(!file.includes("\n// ../"));
    assert.match(file, /\nDEXTOOLS_CONFIG\.API_KEY = "dex-key-3";\n/);
    assert.match(file, /\nX1_CONFIG\.API_KEY = "x1-key-4";\n/);
    assert.match(file, /\nCONFIG\.COINGECKO_API_KEY = "gecko-key-1";\n/);
    assert.match(file, /\nCONFIG\.COINGECKO_API_KEY_TYPE = "paid";\n/);
    assert.match(file, /\nCONFIG\.COINPAPRIKA_API_KEY = "paprika-key-2";\n/);
    assert.match(
      file,
      /\nCURRENT_CONFIG\.COINGECKO_API_KEY = "gecko-key-1";\n/,
    );
    assert.match(file, /\nCURRENT_CONFIG\.COINGECKO_API_KEY_TYPE = "paid";\n/);
    assert.match(
      file,
      /\nCURRENT_CONFIG\.MORALIS_API_KEY = "moralis-key-5";\n/,
    );
    assert.match(
      file,
      /\nCURRENT_CONFIG\.COINPAPRIKA_API_KEY = "paprika-key-2";\n/,
    );
    assert.match(file, /\nCURRENT_CONFIG\.SUPPORTED_TOKENS = \{"420":\{/);
    assert.match(
      file,
      /\nCONFIG\.API_KEY_PRIORITY = \["coingecko","coinpaprika","dextools","x1ninja","moralis"\];\n/,
    );
    assert.match(file, /\nHELP_PAGE\.HTML = "<!DOCTYPE html>.*";\n$/);
    assert.match(
      result.stdout,
      /^The script, \d+ lines, is on your clipboard\.$/m,
    );
    assert.match(result.stdout, /Extensions > Apps Script/);
    assert.match(result.stdout, /The clipboard is cleared\./);
    assert.equal(result.questions.length, 2);
    assertNoKey(result.output);
  });

  it("gives a file that loads as one Apps Script project, with the keys, the menu, the Help page and the User Manual set, and the address checks compiled in, which take an EVM address whose checksum fails and refuse what is no address", async () => {
    const result = await build(["apps-script"]);
    const context = loadBuilt(result.copies[0].text);
    const read = (expression) => vm.runInContext(expression, context);
    assert.equal(read("DEXTOOLS_CONFIG.API_KEY"), "dex-key-3");
    assert.equal(read("CONFIG.COINPAPRIKA_API_KEY"), "paprika-key-2");
    for (const name of [
      "onOpen",
      "dexToolsGetTokenPrice",
      "getTokenCurrentPrice",
      "getCryptoPrice",
      "test",
      "DEX_SCREENER_PAIR_PROP",
    ]) {
      assert.equal(typeof context[name], "function", name);
    }
    assert.equal(context.DEX_SCREENER_PAIR_PROP(), 7);
    assert.equal(
      read(
        'ADDRESS_CHECKS.isEvmAddress("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eb48")',
      ),
      true,
    );
    const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
    assert.equal(
      read(
        `ADDRESS_CHECKS.canonicalAddress(${JSON.stringify(usdc.toLowerCase())})`,
      ),
      usdc,
    );
    assert.match(
      context.getTokenCurrentPrice("ether", "0xA0b86991"),
      /^Unknown token "0xA0b86991"/,
    );
    const help = read("USER_MANUAL_PAGE.HTML");
    assert.match(read("HELP_PAGE.HTML"), /Questions and answers/);
    for (const heading of [
      "The Crypto Price Fetchers menu",
      "Current values from the ranked services: getTokenCurrentPrice and getTokenCurrentFDV",
      "Past prices: getCryptoPrice",
      "DEX Screener's functions",
      "Canonical Blockchain Names",
    ]) {
      assert.ok(help.includes(`<h2>${heading}</h2>`), heading);
    }
    assert.ok(!help.includes("dexToolsGetToken"), "names a DexTools function");
    assert.equal(
      [...help.matchAll(/<h2>(.*?)<\/h2>/g)].at(-1)[1],
      "Canonical Blockchain Names",
    );
  });

  it("lists the packages the address checks' part ships, the modules of ethers 5 and Solana Kit's, as dependencies, which the gate's npm audit checks", () => {
    const { dependencies } = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    const ethers5 = ["@ethersproject/address", "@ethersproject/bytes"];
    for (const name of [...ethers5, "@solana/addresses", "@solana/keys"]) {
      assert.equal(typeof dependencies[name], "string", name);
    }
  });

  it("answered n, leaves DEX Screener's functions and their help out", async () => {
    const result = await build(["apps-script"], {
      answer: (prompt) => (prompt.includes("DEX Screener") ? "n" : ""),
    });
    assert.equal(result.exitCode, 0, result.output);
    assert.deepEqual(result.dexScreenerCalls, []);
    const file = result.copies[0].text;
    assert.ok(!file.includes("DEX_SCREENER_FUNCTIONS"));
    assert.ok(!file.includes("<h2>DEX Screener"));
  });

  it("asks again on an answer that is neither y nor n, and takes y when the input ends", async () => {
    const answers = ["maybe", "Y"];
    const asked = await build(["apps-script"], {
      answer: (prompt) =>
        prompt.includes("DEX Screener") ? answers.shift() : "",
    });
    assert.equal(asked.questions.filter((q) => q.includes("DEX")).length, 2);
    assert.match(asked.stderr, /Answer y or n, or press Enter for y\./);
    assert.equal(asked.dexScreenerCalls.length, 1);
    const ended = await build(["apps-script"], {
      answer: (prompt) => (prompt.includes("DEX Screener") ? null : ""),
    });
    assert.equal(ended.dexScreenerCalls.length, 1);
  });

  it("stops with exit code 1, before opening the keys, when DEX Screener's functions cannot be had, saying to build again with n", async () => {
    const result = await build(["apps-script"], {
      dexScreener: async () => {
        throw new Error(
          `Could not download the file: status 500\n${RETRY_ADVICE}`,
        );
      },
    });
    assert.equal(result.exitCode, 1);
    assert.ok(result.stderr.includes(RETRY_ADVICE));
    assert.deepEqual(result.webRequests, []);
    assert.deepEqual(result.copies, []);
  });

  it("sets the shipped defaults each Node version reads, with its config.json's values and then the keys laid over them", async () => {
    const configFile = project.scripts[1].defaultConfigFile;
    fs.writeFileSync(
      configFile,
      JSON.stringify({
        CONFIG: { GENERAL_DELAY_MS: 500 },
      }),
    );
    try {
      const result = await build(["apps-script"]);
      const text = result.copies[0].text;
      assert.match(
        text,
        /\nDEXTOOLS_CONFIG\.CACHE_SECONDS = 300;\nDEXTOOLS_CONFIG\.LOCK_WAIT_MS = 20000;\n/,
      );
      assert.match(
        text,
        /\nCONFIG\.LOCK_WAIT_MS = 2000;\nCONFIG\.GENERAL_DELAY_MS = 500;\nCONFIG\.MAX_LOCK_RETRIES = 3;\n/,
      );
      assert.match(
        text,
        /\nCONFIG\.LOCK_RETRY_BACKOFF = \[5000,10000,20000\];\nCONFIG\.COINGECKO_API_KEY = "gecko-key-1";\nCONFIG\.COINGECKO_API_KEY_TYPE = "paid";\nCONFIG\.COINPAPRIKA_API_KEY = "paprika-key-2";\n/,
      );
    } finally {
      fs.rmSync(configFile);
    }
  });

  it("refuses a config.json its Node version's schemas refuse, listing every problem, before it asks anything or opens a key", async () => {
    const configFile = project.scripts[0].defaultConfigFile;
    fs.writeFileSync(
      configFile,
      JSON.stringify({
        DEXTOOLS_CONFIG: { SUBSCRIPTION_PLAN: "pro", CACHE_SECONDS: 0 },
      }),
    );
    try {
      const result = await build(["apps-script"]);
      assert.equal(result.exitCode, 1);
      assert.ok(
        result.stderr.includes(
          [
            `${configFile} → DEXTOOLS_CONFIG.SUBSCRIPTION_PLAN is not a setting this tool reads`,
            `${configFile} → DEXTOOLS_CONFIG.CACHE_SECONDS must be a whole number of seconds from 1 to 21600; it is 0`,
          ].join("\n"),
        ),
      );
      assert.deepEqual(result.questions, []);
      assert.deepEqual(result.webRequests, []);
      assert.deepEqual(result.dexScreenerCalls, []);
      assert.deepEqual(result.copies, []);
    } finally {
      fs.rmSync(configFile);
    }
  });

  it("refuses a LOCK_WAIT_MS above 20000, which would leave a sheet's call less than 10 seconds for its request", async () => {
    const configFile = project.scripts[0].defaultConfigFile;
    fs.writeFileSync(
      configFile,
      JSON.stringify({ DEXTOOLS_CONFIG: { LOCK_WAIT_MS: 20001 } }),
    );
    try {
      const result = await build(["apps-script"]);
      assert.equal(result.exitCode, 1);
      assert.ok(
        result.stderr.includes(
          `${configFile} → DEXTOOLS_CONFIG.LOCK_WAIT_MS must be a whole number of milliseconds from 0 to 20000; it is 20001`,
        ),
      );
      assert.deepEqual(result.copies, []);
    } finally {
      fs.rmSync(configFile);
    }
  });

  it("refuses an argument after apps-script, since every script goes in the one file", async () => {
    const result = await build(["apps-script", "crypto-price-fetchers"]);
    assert.equal(result.exitCode, 1);
    assert.match(result.output, /too many arguments for 'apps-script'/);
    assert.deepEqual(result.copies, []);
  });

  it("gives the scripts as committed, with only the shipped defaults, the orders of priority, the token list and the Help page set, when no key is saved", async () => {
    const result = await build(["apps-script"], {
      env: { API_KEYS_FILE_PATH: path.join(project.top, "no-such-keys.json") },
    });
    assert.equal(result.exitCode, 0, result.output);
    const file = result.copies[0].text;
    assertInOrder(file, [...MENU_SOURCES, ...COMMITTED, TESTS_SOURCE]);
    const block = file.slice(file.lastIndexOf("// ---"));
    const set = block.split("\n").filter((line) => / = /.test(line));
    const laidWithoutKeys = {
      "crypto-price-fetchers": [
        "CURRENT_CONFIG.SUPPORTED_TOKENS",
        "CURRENT_CONFIG.PRIORITY",
      ],
      getPriceOfAnyCryptoAtAnyTime: ["CONFIG.API_KEY_PRIORITY"],
    };
    const laid = APPS_SCRIPTS.flatMap((spec) => [
      ...Object.entries(
        JSON.parse(fs.readFileSync(spec.shippedConfigFile, "utf8")),
      ).flatMap(([name, fields]) =>
        Object.keys(fields).map((field) => `${name}.${field}`),
      ),
      ...laidWithoutKeys[spec.name],
    ]);
    assert.equal(
      set.map((line) => line.split(" = ")[0]).join(", "),
      [
        ...laid,
        "USER_MANUAL_PAGE.HTML",
        "GET_STARTED_PAGE.HTML",
        "HELP_PAGE.HTML",
      ].join(", "),
    );
  });

  it("stops with exit code 1, copying nothing and showing no key, when a service refuses a saved key", async () => {
    const result = await build(["apps-script"], {
      web: ({ url }) =>
        url.endsWith("/ping") ? { status: 401, text: "{}" } : {},
    });
    assert.equal(result.exitCode, 1);
    assert.match(result.output, /CoinGecko refused the api key saved in/);
    assert.deepEqual(result.copies, []);
    assertNoKey(result.output);
  });

  it("answers --help, asking nothing", async () => {
    const result = await build(["apps-script", "--help"]);
    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /Usage: build apps-script \[options\]\n/);
    assert.match(result.stdout, /DEX Screener's Google Sheets functions/);
    assert.match(
      result.stdout,
      /Exit codes: 0 once the file is on the clipboard or written; 1 when a\nsettings file is refused, DEX/,
    );
    assert.deepEqual(result.questions, []);
  });
});

describe("npm run build apps-script, with no clipboard tool installed", () => {
  /**
   * Answers the DEX Screener question with Enter, the build's install
   * question as given, and the install's apt question as given.
   *
   * @param {string} install - The answer to the build's install question
   * @param {string} [apt=install] - The answer to the apt question
   * @returns {function(string): string} The answers
   */
  const answering =
    (install, apt = install) =>
    (prompt) => {
      if (prompt.includes("with apt")) return apt;
      return prompt.includes("Install") ? install : "";
    };

  it("offers the install npm run os-dependencies runs, installs xclip with Homebrew on a yes, then copies", async () => {
    const result = await build(["apps-script"], {
      installed: ["brew"],
      answer: answering("y"),
    });
    assert.equal(result.exitCode, 0, result.output);
    assert.match(
      result.questions[1],
      /Install xclip now, as npm run os-dependencies does\? \(y\/N\)/,
    );
    assert.ok(
      !result.questions.some((question) => question.includes("with apt")),
    );
    assert.deepEqual(result.installs, [["brew", "install", "xclip"]]);
    assert.equal(result.copies.length, 2);
  });

  it("without Homebrew, recommends it and installs with apt on a second yes, wl-clipboard in a Wayland session", async () => {
    const result = await build(["apps-script"], {
      env: { WAYLAND_DISPLAY: "wayland-0" },
      installed: ["apt"],
      answer: answering("y"),
    });
    assert.match(
      result.stdout,
      /Homebrew, the package manager for macOS and Linux, is not installed/,
    );
    assert.match(
      result.questions[2],
      /Or install wl-clipboard, the clipboard tool of Wayland sessions, now, with apt: sudo apt install -y wl-clipboard\? \(y\/N\)/,
    );
    assert.deepEqual(result.installs, [
      ["sudo", "apt", "install", "-y", "wl-clipboard"],
    ]);
    assert.equal(result.copies[0].tool, "wl-copy");
  });

  it("with --file, writes the file readable by its owner alone on a desktop with a clipboard tool too, saying first that the keys go to disk in the clear, and copies nothing", async () => {
    const file = path.join(project.top, BUILD_FOLDER, BUILT_FILE_NAME);
    fs.rmSync(file, { force: true });
    const result = await build(["apps-script", "--file"]);
    assert.equal(result.exitCode, 0, result.output);
    assert.deepEqual(result.copies, []);
    const warning = result.stdout.indexOf("written to disk in the clear");
    assert.ok(warning >= 0 && warning < result.stdout.indexOf(file));
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.match(
      fs.readFileSync(file, "utf8"),
      /\nDEXTOOLS_CONFIG\.API_KEY = "dex-key-3";\n/,
    );
    assertNoKey(result.output);
  });

  it("declined, says the keys go to disk in the clear, then writes the file readable by its owner alone", async () => {
    const result = await build(["apps-script"], {
      installed: ["apt"],
      answer: answering("n"),
    });
    assert.equal(result.exitCode, 0, result.output);
    assert.deepEqual(result.copies, []);
    assert.deepEqual(result.installs, []);
    const warning = result.stdout.indexOf("written to disk in the clear");
    const folder = path.join(project.top, BUILD_FOLDER);
    assert.ok(warning >= 0 && warning < result.stdout.indexOf(folder));
    assert.equal(fs.statSync(folder).mode & 0o777, 0o700);
    const file = path.join(folder, BUILT_FILE_NAME);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.match(
      fs.readFileSync(file, "utf8"),
      /\nDEXTOOLS_CONFIG\.API_KEY = "dex-key-3";\n/,
    );
    assert.match(result.stdout, /Open it in a text editor, select all/);
    assertNoKey(result.output);
  });

  it("writes the file when the apt install is declined or fails, and offers no install without Homebrew or apt, or with no desktop session", async () => {
    const aptDeclined = await build(["apps-script"], {
      installed: ["apt"],
      answer: answering("y", "n"),
    });
    assert.deepEqual(aptDeclined.installs, []);
    assert.match(aptDeclined.stdout, /Install xclip yourself/);
    assert.match(aptDeclined.stdout, /in the clear/);
    const failed = await build(["apps-script"], {
      installed: ["apt"],
      answer: answering("y"),
      install: () => 100,
    });
    assert.match(failed.stdout, /The install ended with exit code 100\./);
    assert.deepEqual(failed.copies, []);
    const noInstaller = await build(["apps-script"], { installed: [] });
    assert.equal(noInstaller.questions.length, 1);
    assert.match(noInstaller.stdout, /Install xclip yourself/);
    assert.match(noInstaller.stdout, /in the clear/);
    const noSession = await build(["apps-script"], {
      installed: ["apt", "xclip"],
      env: { DISPLAY: "" },
    });
    assert.equal(noSession.questions.length, 1);
    assert.deepEqual(noSession.copies, []);
    assert.match(noSession.stdout, /in the clear/);
  });

  it("writes the file without saying keys go to disk in the clear when no key is saved, though it sets the order of priority", async () => {
    const result = await build(["apps-script"], {
      installed: [],
      env: { API_KEYS_FILE_PATH: path.join(project.top, "no-such-keys.json") },
    });
    assert.equal(result.exitCode, 0, result.output);
    assert.match(result.stdout, /Install xclip yourself/);
    assert.doesNotMatch(result.output, /in the clear/);
    assert.match(
      fs.readFileSync(
        path.join(project.top, BUILD_FOLDER, BUILT_FILE_NAME),
        "utf8",
      ),
      /\nCONFIG\.API_KEY_PRIORITY = \["coingecko","coinpaprika","dextools","x1ninja","moralis"\];\n/,
    );
  });
});
