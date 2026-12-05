/**
 * The stand-in project and the run of the build step's tests
 * (`test/apps-script-build.test.js`).
 * @module test/helpers/apps-script-build-run
 *
 * `makeBuildProject` makes the project: its top is a temp folder, whose
 * shipped defaults, config-example.json, list the four services the
 * scripts send keys to, and whose
 * key file it saves with the keys in `KEYS`; the scripts are the repo's,
 * each reading a config.json in that folder, which a test writes when it
 * needs one, laid over the script's shipped defaults. `runTestBuild` runs
 * the build in process with stand-ins for what reaches outside it: the
 * clipboard, the install command, the questions, DEX Screener's part
 * (`STAND_IN_DEX_SCREENER`), and the web, where the services check the
 * keys (`stand-in-web.js`). No run opens the owner's key file, and none
 * passes a password it did not set. `assertNoKey` checks that a text
 * shows none of the keys.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { saveEncryptedKey } from "../../api-key-store/index.js";
import {
  APPS_SCRIPTS,
  runBuild,
} from "../../build/tools/apps-script-build/index.js";
import { capturedOutput } from "./captured-output.js";
import { standInFetch } from "./stand-in-web.js";
import { makeTempFolder } from "./temp-folders.js";

/** The keys the test saves, none of which any output may show. */
export const KEYS = Object.freeze({
  coingecko: "gecko-key-1",
  coinpaprika: "paprika-key-2",
  dextools: "dex-key-3",
  x1ninja: "x1-key-4",
  moralis: "moralis-key-5",
});

/** The types the test saves its keys with: the CoinGecko key as a paid plan's. */
const KEY_TYPES = Object.freeze({ coingecko: "paid" });

/** A stand-in for DEX Screener's part: one function, held as the real part holds them. */
export const STAND_IN_DEX_SCREENER = Object.freeze({
  text: [
    "const DEX_SCREENER_FUNCTIONS = { DEX_SCREENER_PAIR_PROP: () => 7 };",
    "function DEX_SCREENER_PAIR_PROP(...args) {",
    "  return DEX_SCREENER_FUNCTIONS.DEX_SCREENER_PAIR_PROP(...args);",
    "}",
  ].join("\n"),
  required: [
    "DEX_SCREENER_PAIR_PROP",
    "DEX_SCREENER_FUNCTIONS.DEX_SCREENER_PAIR_PROP",
  ],
});

/**
 * Answers the services' key checks as each takes a key: 200 for every one.
 *
 * @returns {Object} An empty json body, with status 200
 */
function takeEveryKey() {
  return {};
}

/**
 * Makes the stand-in project, in a temp folder that `removeTempFolders`
 * (`temp-folders.js`) removes.
 *
 * @returns {Promise<{top: string, keyFile: string, scripts: Object[]}>} Its top folder, its key file, and the scripts, each reading a config.json in the top folder that does not exist until a test writes it, whatever the owner's hold
 */
export async function makeBuildProject() {
  const top = makeTempFolder("apps-script-build");
  fs.writeFileSync(
    path.join(top, "config-example.json"),
    JSON.stringify({ apiKeys: Object.keys(KEYS) }),
  );
  const keyFile = path.join(top, "api-keys.json");
  for (const [service, key] of Object.entries(KEYS)) {
    await saveEncryptedKey(keyFile, service, key, "pw", KEY_TYPES[service]);
  }
  const scripts = APPS_SCRIPTS.map((spec) => ({
    ...spec,
    defaultConfigFile: path.join(top, `${spec.name}-config.json`),
  }));
  return { top, keyFile, scripts };
}

/**
 * Runs the build on the stand-in project, with stand-ins, recording what
 * it copied and asked.
 *
 * @param {{top: string, keyFile: string, scripts: Object[]}} project - The project (`makeBuildProject`)
 * @param {string[]} args - The arguments after `build`
 * @param {Object} [options] - What differs from a desktop with xclip and saved keys
 * @param {Object<string, string>} [options.env] - More environment
 * @param {string[]} [options.installed=['xclip']] - The commands installed
 * @param {function(string): ?string} [options.answer] - Answers each question; Enter when absent
 * @param {function(Object): *} [options.web=takeEveryKey] - The services' answers
 * @param {function(Object): number} [options.install] - Runs an install, giving its exit code
 * @param {function(Object): Promise<Object>} [options.dexScreener] - Gives DEX Screener's part; the stand-in when absent
 * @returns {Promise<Object>} The exit code, the output, the copies, the questions, the installs, the web's requests and DEX Screener's calls
 */
export async function runTestBuild(project, args, options = {}) {
  const installed = new Set(options.installed ?? ["xclip"]);
  const copies = [];
  const questions = [];
  const installs = [];
  const dexScreenerCalls = [];
  const web = standInFetch(options.web ?? takeEveryKey);
  const stdout = capturedOutput();
  const stderr = capturedOutput();
  const exitCode = await runBuild(
    ["node", "build/tools/build.js", ...args],
    { projectTop: project.top, scripts: project.scripts },
    {
      env: {
        API_KEYS_FILE_PATH: project.keyFile,
        API_KEYS_PASSWORD: "pw",
        DISPLAY: ":0",
        ...options.env,
      },
      platform: "linux",
      onPath: (command) => installed.has(command),
      ask: async (prompt) => {
        questions.push(prompt);
        return options.answer === undefined ? "" : options.answer(prompt);
      },
      askSecret: async () => assert.fail("asked for a password"),
      checkOptions: { fetch: web, sleep: async () => {} },
      dexScreener: async (request) => {
        dexScreenerCalls.push(request);
        request.say("The audit's line.");
        return options.dexScreener === undefined
          ? STAND_IN_DEX_SCREENER
          : options.dexScreener(request);
      },
      now: () => Date.UTC(2026, 10, 20, 12),
      copy: async (tool, text) => copies.push({ tool: tool.command, text }),
      runCommand: async (install) => {
        installs.push([install.command, ...install.args]);
        const code = options.install === undefined ? 0 : options.install();
        if (code === 0)
          installed.add(install.args.includes("xclip") ? "xclip" : "wl-copy");
        return code;
      },
      stdout,
      stderr,
    },
  );
  const output = stdout.text + stderr.text;
  return {
    exitCode,
    output,
    stdout: stdout.text,
    stderr: stderr.text,
    copies,
    questions,
    installs,
    webRequests: web.requests,
    dexScreenerCalls,
  };
}

/**
 * Asserts that a text shows no character run of any saved key.
 *
 * @param {string} text - The text
 * @returns {void}
 */
export function assertNoKey(text) {
  for (const key of Object.values(KEYS)) {
    assert.ok(!text.includes(key), "a key was shown");
  }
}
