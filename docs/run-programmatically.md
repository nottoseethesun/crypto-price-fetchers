# crypto-price-fetchers — Run Programmatically

How a program of your own uses crypto-price-fetchers, the owner's repo of
shared code, as a package installed from npm: the install, then one
example program for each use, from the clients of the price services to
the helpers of a project's tests. Each example imports only what the
package's `exports`, in its `package.json`, names.

The README's [Run Programmatically](../README.md#run-programmatically)
links this doc. The tools and terms it names without introducing them
are in [`docs/glossary.md`](glossary.md).

---

## Table of Contents

- [Install](#install)
- [Prices From a Pool, With No Key](#prices-from-a-pool-with-no-key)
- [Prices With an Api Key](#prices-with-an-api-key)
- [Summ CSV Files](#summ-csv-files)
- [A Google Apps Script in Node](#a-google-apps-script-in-node)
- [Settings Files](#settings-files)
- [A User's Settings in the Home Folder](#a-users-settings-in-the-home-folder)
- [A Clone's Files Moved to the Home Folder](#a-clones-files-moved-to-the-home-folder)
- [Command Lines](#command-lines)
- [Lint Rules](#lint-rules)
- [Test Helpers](#test-helpers)

---

## Install

```bash
npm install crypto-price-fetchers
```

Each example below is a program of its own: save it in a file whose name
ends in `.mjs`, and run it with `node`.

---

## Prices From a Pool, With No Key

```js
import {
  fetchCandles,
  geckoTerminalSettings,
  poolsByLiquidity,
  priceAt,
  tokenPools,
} from "crypto-price-fetchers/dex-prices/geckoterminal";

const network = "pulsechain";
const token = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39"; // HEX
const settings = geckoTerminalSettings();
const [pool] = poolsByLiquidity(
  await tokenPools({ network, token }, settings),
  5,
);
const day = 24 * 60 * 60;
const weekAgo = Math.floor(Date.now() / 1000) - 7 * day;
const { candles } = await fetchCandles(
  { network, pool: pool.address, timeframe: "hour", token },
  weekAgo - day,
  weekAgo,
  settings,
);
console.log(
  `HEX a week ago, in ${pool.name}: ${priceAt(candles, weekAgo, day)} USD`,
);
```

---

## Prices With an Api Key

The program is in the project's top folder, whose `config-example.json`
names the services under `apiKeys`; the key manager saves the keys
([`api-key-store/README.md`](../api-key-store/README.md)).

```js
import { fileURLToPath } from "node:url";
import { unlockProjectKeys } from "crypto-price-fetchers/api-key-store";
import {
  currentUsdPrice,
  dexToolsSettings,
} from "crypto-price-fetchers/dex-prices/dextools";
import {
  blockAt,
  moralisSettings,
  priceAtBlock,
} from "crypto-price-fetchers/dex-prices/moralis";

const keys = await unlockProjectKeys({
  projectTop: fileURLToPath(new URL(".", import.meta.url)),
  services: ["dextools", "moralis"],
});
const token = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39"; // HEX
const now = await currentUsdPrice(
  { chain: "pulse", token },
  keys.dextools,
  dexToolsSettings(),
);
const moralis = moralisSettings();
const dayAgo = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
const block = await blockAt(
  { chain: "0x171", seconds: dayAgo },
  keys.moralis,
  moralis,
);
const then = await priceAtBlock(
  { chain: "0x171", token, block },
  keys.moralis,
  moralis,
);
console.log(`HEX now: ${now} USD; a day ago: ${then} USD`);
```

---

## Summ CSV Files

`advanced-template-reference.csv` is your copy of Summ's template
([`summ-csv/README.md`](../summ-csv/README.md)).

```js
import { decimalFromRaw, writeSummCsv } from "crypto-price-fetchers/summ-csv";

const { rowCount, outPath } = writeSummCsv({
  rows: [
    {
      timestamp: 1773574685,
      type: "income",
      baseCurrency: "HEX",
      baseAmount: { raw: 8355037234293n, decimals: 8 },
      from: "0x2222222222222222222222222222222222222222",
      to: "0xabCDeF0123456789AbcdEf0123456789aBCDEF01",
      blockchain: "pulsechain",
      id: `0x${"ab".repeat(32)}`,
      description: "Fees collected from a 9mm V3 position",
      contractAddress: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
    },
  ],
  templatePath: "advanced-template-reference.csv",
  outPath: "fees.csv",
});
console.log(`${rowCount} row in ${outPath}`);
console.log(decimalFromRaw(8355037234293n, 8)); // 83550.37234293
```

---

## A Google Apps Script in Node

`Code.gs` is a Sheets script of your own, run unchanged.

```js
import { openAppsScript } from "crypto-price-fetchers/apps-script-runner";

const script = await openAppsScript("Code.gs");
console.log(await script.call("myFunction", "an argument"));
await script.close();
```

---

## Settings Files

`config.json`, when it is there, is laid over `config-example.json`.

```js
import { readLaidSettings } from "crypto-price-fetchers/lib/settings-file";
import { KINDS } from "crypto-price-fetchers/lib/settings-schema";

const settings = readLaidSettings({
  shippedFile: "config-example.json",
  ownFile: "config.json",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: { rpc_url: KINDS.url, concurrency: KINDS.wholeAbove0 },
  },
});
console.log(settings);
```

---

## A User's Settings in the Home Folder

A tool that runs from the folder npm installs its package in, which npm
empties and fills again at each update, keeps the user's `config.json` in
the tool's folder in the user's home, which every update keeps:
`~/.config/my-tool/`, or `my-tool/` in the folder `XDG_CONFIG_HOME`
names (`settingsFolder`). The shipped defaults stay beside the code. The
key store keeps a project's own files in the same folder
([`api-key-store/README.md`](../api-key-store/README.md#using-it-in-another-project)).

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import { settingsFolder } from "crypto-price-fetchers/lib/home-folders";
import { readLaidSettings } from "crypto-price-fetchers/lib/settings-file";
import { KINDS } from "crypto-price-fetchers/lib/settings-schema";

const settings = readLaidSettings({
  shippedFile: fileURLToPath(new URL("config-example.json", import.meta.url)),
  ownFile: path.join(settingsFolder("my-tool"), "config.json"),
  schema: {
    type: "object",
    additionalProperties: false,
    properties: { rpc_url: KINDS.url, concurrency: KINDS.wholeAbove0 },
  },
});
console.log(settings);
```

---

## A Clone's Files Moved to the Home Folder

A project whose programs once read the user's files in a clone's folders,
beside their code, and now read them from its folder in the user's home
([A User's Settings in the Home Folder](#a-users-settings-in-the-home-folder))
moves them with a program of its own,
`bin/migrate-to-config-under-home-dir.js`, the command its programs'
stop names. Given the project's list of the files, by their paths from
its top folder, it moves each to the same path in the folder of the
user's own files, printing each move, or, when any is there already,
moves none, names each and exits with 1. Until it runs, each of the
project's programs that reads one of the files stops before it starts,
unless the run asks for a help: `leftInCloneStop(process.argv, projectTop,
files, ownFolder)`, from the same module, gives the problem to print with
exit code 1, or null. The project's tests hide the files from the
programs they start, so a test passes in a clone that holds one:
`cloneFilesHidden(projectTop, files)`, from
`crypto-price-fetchers/util/migration/clone-files-hidden`, gives the
variable that names them, and `CLONE_FILES_HIDDEN_PRELOAD`, the preload
to load with `--import` in `NODE_OPTIONS`.

```js
import { fileURLToPath } from "node:url";
import { settingsFolder } from "crypto-price-fetchers/lib/home-folders";
import { runMigration } from "crypto-price-fetchers/util/migration/files-left-in-clone";

process.exitCode = await runMigration(process.argv, {
  projectTop: fileURLToPath(new URL("..", import.meta.url)),
  files: ["config.json", "api-keys.json", "my-part/config.json"],
  ownFolder: settingsFolder("my-tool"),
});
```

---

## Command Lines

`printWarning` prints a warning in LP Ranger's colors of a warning at a
terminal, a line at a time, and plain to a file or a pipe
([Colors](engineering.md#colors)). The example also takes commander,
which `npm install commander` installs.

```js
import fs from "node:fs";
import { Command } from "commander";
import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";
import { fileToReadArgument } from "crypto-price-fetchers/lib/file-to-read";
import { fileToWriteArgument } from "crypto-price-fetchers/lib/file-to-write";
import { messageOf } from "crypto-price-fetchers/lib/message-of";
import { printWarning } from "crypto-price-fetchers/lib/terminal-colors";

endQuietlyWhenOutputCloses();
await new Command("count-lines")
  .requiredOption("--text <file>", "the file to read", fileToReadArgument)
  .requiredOption(
    "--out <file>",
    "the file to write its line count to",
    fileToWriteArgument,
  )
  .action(({ text, out }) => {
    try {
      const lines = fs.readFileSync(text, "utf8").split("\n").length;
      if (lines === 1) printWarning(`Warning: ${text} holds no newline`);
      fs.writeFileSync(out, `${lines}\n`);
    } catch (error) {
      console.error(`Error: ${messageOf(error)}`);
      process.exitCode = 1;
    }
  })
  .parseAsync(process.argv);
```

---

## Lint Rules

In `eslint.config.js`:

```js
import noOrDefault from "crypto-price-fetchers/eslint-rules/no-or-default";
import noSecretLogging from "crypto-price-fetchers/eslint-rules/no-secret-logging";

export default [
  {
    files: ["**/*.js", "**/*.mjs"],
    plugins: {
      local: {
        rules: {
          "no-or-default": noOrDefault,
          "no-secret-logging": noSecretLogging,
        },
      },
    },
    rules: {
      "local/no-or-default": "error",
      "local/no-secret-logging": "error",
    },
  },
];
```

---

## Test Helpers

A test file in the project's `test/` folder, which `node --test` runs:

```js
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  helpOf,
  helpProblems,
} from "crypto-price-fetchers/lib/command-line-help";
import {
  configExampleProblems,
  localReferencesMissing,
} from "crypto-price-fetchers/lib/repo-checks";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "crypto-price-fetchers/lib/stand-in-settings";

const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

describe("the repo", () => {
  it("answers --help with its options, examples and exit codes", () => {
    const tool = {
      file: "bin/my-tool.js",
      command: [],
      env: {
        NODE_OPTIONS: `--import=${STAND_IN_SETTINGS_PRELOAD}`,
        ...standInSettings({ [path.join(REPO_TOP, "config.json")]: "{}" }),
      },
    };
    assert.deepEqual(helpProblems(helpOf(REPO_TOP, tool, "--help")), []);
  });

  it("links only to files and headings it keeps, and commits no config.json", () => {
    assert.deepEqual(localReferencesMissing(REPO_TOP), []);
    assert.deepEqual(configExampleProblems(REPO_TOP), []);
  });
});
```
