/**
 * Tests of `lib/repo-checks.js`, the checks of a repo's tracked files that
 * the owner's rules ask for, and this repo held to them.
 * @module test/repo-checks.test
 *
 * The checks run on small repos the tests make in temp folders, with git,
 * and then on this repo: its EVM addresses written in EIP-55's form, but
 * those its tests write otherwise on purpose (this file's own among them,
 * the forms it tests the check with), its npm targets named in
 * `docs/project-commands.md`, its test files and helpers named in
 * `docs/engineering.md` or `CLAUDE.md`, its docs' links, and the paths in
 * their code spans that start at the doc's own folder, pointing at what it
 * keeps, a config-example.json beside each of its config.json files, and
 * its README's table of api keys in the order the top config-example.json
 * lists them under `apiKeys`.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addressesNotInEip55,
  configExampleProblems,
  eip55,
  headingAnchors,
  localReferencesMissing,
  npmTargetsMissingFromDocs,
  testFilesMissingFromDocs,
  trackedFiles,
} from "../lib/repo-checks.js";
import { SERVICES } from "../api-key-store/services.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** This file, which writes addresses in other forms to test the check. */
const THIS_FILE = "test/repo-checks.test.js";

/**
 * The addresses this repo's tests write in another form on purpose, by
 * file, with why.
 */
const ADDRESSES_WRITTEN_OTHERWISE = Object.freeze([
  {
    file: "fetch-from-any-exchange/crypto-price-filler/tests/geckoterminal-source.test.js",
    address: "0xa1077a294dde1b09bb078844df40758a5d0f9a27",
    why: "GeckoTerminal names a token in lower case, in its ids",
  },
  {
    file: "fetch-from-any-exchange/crypto-price-filler/tests/settings-files.test.js",
    address: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39",
    why: "a contract in lower case, to show supported-tokens.json's schema refuses an address not in EIP-55's form",
  },
  {
    file: "test/apps-script-build.test.js",
    address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eb48",
    why: "USDC's contract with one letter's case flipped, to show the built file's compiled address checks refuse a mixed case whose EIP-55 checksum fails",
  },
  {
    file: "test/crypto-price-fetchers.test.js",
    address: "0x2b591e99afE9f32eAA6214f7B7629768c40eeb39",
    why: "HEX's contract with one letter's case flipped, to show current-price refuses, through the address checks the runner hands the script, a mixed case whose EIP-55 checksum fails",
  },
  {
    file: "test/run-apps-script.test.js",
    address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eb48",
    why: "USDC's contract with one letter's case flipped, to show a library the runner hands a script answers as its module does",
  },
  {
    file: "test/settings-schema.test.js",
    address: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39",
    why: "an address in lower case, to show the shared format refuses one not in EIP-55's form",
  },
  {
    file: "test/summ-csv-files.test.js",
    address: "0xefd766ccb38eaf1dfd701853bfce31359239f305",
    why: "a contract in lower case, to show summ-csv/settings.json's schema refuses a reference token not in EIP-55's form",
  },
]);

/**
 * Makes a repo in a temp folder, with git, holding the files given, each
 * added to git's index.
 *
 * @param {Object<string, string>} files - Each file's text, by its path from the repo's top
 * @param {string[]} [untracked=[]] - Files written but not added
 * @returns {string} The repo's top folder
 */
function repoWith(files, untracked = []) {
  const top = makeTempFolder("repo-checks");
  execFileSync("git", ["init", "-q"], { cwd: top });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(top, file)), { recursive: true });
    fs.writeFileSync(path.join(top, file), text);
  }
  execFileSync("git", ["add", "."], { cwd: top });
  for (const file of untracked) fs.writeFileSync(path.join(top, file), "");
  return top;
}

describe("eip55", () => {
  it("writes the addresses EIP-55 gives as its examples as EIP-55 writes them", () => {
    for (const address of [
      "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
      "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359",
      "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB",
      "0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb",
    ]) {
      assert.equal(eip55(address.toLowerCase()), address);
      assert.equal(eip55(address.toUpperCase().replace("0X", "0x")), address);
    }
  });
});

describe("the checks, on a repo made for the test", () => {
  it("list the tracked files alone", () => {
    const top = repoWith({ "a.js": "", "docs/b.md": "" }, ["untracked.js"]);
    assert.deepEqual(trackedFiles(top).sort(), ["a.js", "docs/b.md"]);
  });

  it("find each address written in one case, or in a mixed case that is not its checksum, with its file and line", () => {
    const good = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
    const top = repoWith({
      "a.js": `const ok = "${good}";\nconst low = "${good.toLowerCase()}";\n`,
      "b.md": `A hash, 0x${"ab".repeat(32)}, is no address.\nWrong case: 0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed.\n`,
      "picture.png": good.toLowerCase(),
    });
    assert.deepEqual(addressesNotInEip55(top), [
      { file: "a.js", line: 2, address: good.toLowerCase() },
      {
        file: "b.md",
        line: 2,
        address: "0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
      },
    ]);
  });

  it("find each npm target of each package.json that the doc names in no code span", () => {
    const top = repoWith({
      "package.json": JSON.stringify({
        scripts: { lint: "x", test: "x", "test:coverage": "x" },
      }),
      "tool/package.json": JSON.stringify({ scripts: { start: "x" } }),
      "docs/project-commands.md":
        "| `lint` | … |\nRun `npm run test:coverage -- --watch` to …\nnpm start\n",
    });
    assert.deepEqual(
      npmTargetsMissingFromDocs(top, "docs/project-commands.md"),
      [
        { packageFile: "package.json", target: "test" },
        { packageFile: "tool/package.json", target: "start" },
      ],
    );
  });

  it("find each test file and test helper that no doc given names", () => {
    const top = repoWith({
      "test/a.test.js": "",
      "test/b.test.js": "",
      "test/helpers/stand-in.js": "",
      "tool/tests/helpers/fake.js": "",
      "test/fixtures/data.js": "",
      "docs/engineering.md": "`a.test.js` covers …",
      "CLAUDE.md": "`stand-in.js` is …",
    });
    assert.deepEqual(
      testFilesMissingFromDocs(top, ["docs/engineering.md", "CLAUDE.md"]),
      ["test/b.test.js", "tool/tests/helpers/fake.js"],
    );
  });
});

describe("the anchors of a doc's headings", () => {
  it("are GitHub's: lower case, each space a hyphen, each mark but a hyphen or an underscore left out, and a number after one that came before", () => {
    const text = [
      "# The Tool",
      "## `npm run check`, the gate",
      "### Node 24 and 26: what_runs",
      "```bash",
      "# not a heading",
      "```",
      "## The Tool",
      "#### Closed ##",
    ].join("\n");
    assert.deepEqual(
      [...headingAnchors(text)],
      [
        "the-tool",
        "npm-run-check-the-gate",
        "node-24-and-26-what_runs",
        "the-tool-1",
        "closed",
      ],
    );
  });
});

describe("the check of the docs' pointers, on a repo made for the test", () => {
  it("finds each link to a missing file, folder or heading, and each path from the doc's folder to a missing file or outside the repo, and passes over code blocks and sites", () => {
    const top = repoWith({
      "README.md": [
        "# Top",
        "See [the tool](tool/README.md), [its docs](docs/), and [the gate](docs/guide.md#the-gate).",
        "A [lost page](docs/lost.md) and [a lost part](docs/guide.md#lost).",
        "A [site](https://example.com/x.md) and [mail](mailto:a@example.com).",
        "[Up here](#top) and [not here](#bottom).",
        "```bash",
        "cat ../outside.md",
        "[not checked](nowhere.md)",
        "```",
      ].join("\n"),
      "docs/guide.md": "# Guide\n\n## The gate\n",
      "tool/README.md": [
        "# Tool",
        "Contributing is in `../README.md`; outside is `../../README.md`.",
        "The script is `./run.sh`, and `./gone.sh` is not.",
      ].join("\n"),
      "tool/run.sh": "",
    });
    assert.deepEqual(localReferencesMissing(top), [
      {
        file: "README.md",
        line: 3,
        pointer: "docs/lost.md",
        why: "the repo keeps no such file or folder",
      },
      {
        file: "README.md",
        line: 3,
        pointer: "docs/guide.md#lost",
        why: "docs/guide.md has no heading with that anchor",
      },
      {
        file: "README.md",
        line: 5,
        pointer: "#bottom",
        why: "README.md has no heading with that anchor",
      },
      {
        file: "tool/README.md",
        line: 2,
        pointer: "../../README.md",
        why: "it points outside the repo",
      },
      {
        file: "tool/README.md",
        line: 3,
        pointer: "./gone.sh",
        why: "the repo keeps no such file or folder",
      },
    ]);
  });
});

describe("the check of the config examples, on a repo made for the test", () => {
  it("finds each config.json git keeps, each config.json, kept or named in the top .gitignore, with no config-example.json kept beside it, and each kept example the ignore rules match", () => {
    const top = repoWith({
      ".gitignore": [
        "# the owner's settings",
        "/config.json",
        "/tool/config.json",
        "/other/config.json",
        "/ignored-example/config-example.json",
        "*.log",
        "",
      ].join("\n"),
      "config-example.json": '{\n  "apiKeys": ["dextools"]\n}\n',
      "kept/config.json": "{}",
      "tool/config-example.json": "{}",
    });
    fs.mkdirSync(path.join(top, "ignored-example"));
    fs.writeFileSync(
      path.join(top, "ignored-example/config-example.json"),
      "{}",
    );
    execFileSync("git", ["add", "-f", "ignored-example"], { cwd: top });
    assert.deepEqual(configExampleProblems(top), [
      {
        file: "kept/config.json",
        why: "git keeps it, and a config.json holds the owner's own settings, which git ignores",
      },
      {
        file: "kept/config.json",
        why: "no config-example.json that git keeps is beside it",
      },
      {
        file: "other/config.json",
        why: "no config-example.json that git keeps is beside it",
      },
      {
        file: "ignored-example/config-example.json",
        why: "git's ignore rules match it",
      },
    ]);
  });
});

describe("this repo", () => {
  it("writes every EVM address in EIP-55's form, but those its tests write otherwise on purpose", () => {
    const found = addressesNotInEip55(REPO_TOP)
      .filter(({ file }) => file !== THIS_FILE)
      .map(({ file, address }) => ({ file, address }));
    assert.deepEqual(
      found,
      ADDRESSES_WRITTEN_OTHERWISE.map(({ file, address }) => ({
        file,
        address,
      })),
    );
  });

  it("names every npm target in docs/project-commands.md", () => {
    assert.deepEqual(
      npmTargetsMissingFromDocs(REPO_TOP, "docs/project-commands.md"),
      [],
    );
  });

  it("names every test file and test helper in docs/engineering.md or CLAUDE.md", () => {
    assert.deepEqual(
      testFilesMissingFromDocs(REPO_TOP, ["docs/engineering.md", "CLAUDE.md"]),
      [],
    );
  });

  it("points its docs' links only at files, folders and headings it keeps, and the paths in code spans that start at a doc's own folder only at files and folders", () => {
    assert.deepEqual(localReferencesMissing(REPO_TOP), []);
  });

  it("commits no config.json, and ships a config-example.json, which git keeps, beside each config.json its .gitignore names", () => {
    assert.deepEqual(configExampleProblems(REPO_TOP), []);
  });

  it("lists the services in the README's table of api keys in the order the top config-example.json lists them under apiKeys", () => {
    const readme = fs.readFileSync(path.join(REPO_TOP, "README.md"), "utf8");
    const section = readme.split("### 3. The Api Keys")[1].split("\n### ")[0];
    const serviceOf = Object.fromEntries(
      Object.entries(SERVICES).map(([service, spec]) => [spec.name, service]),
    );
    const tableOrder = section
      .split("\n")
      .filter((line) => line.startsWith("| ") && !line.startsWith("| Service"))
      .filter((line) => !/^\|\s*-+/.test(line))
      .map((line) => line.split("|")[1].trim())
      .map((name) => serviceOf[name] ?? `a service named ${name}`);
    const { apiKeys } = JSON.parse(
      fs.readFileSync(path.join(REPO_TOP, "config-example.json"), "utf8"),
    );
    assert.deepEqual(tableOrder, apiKeys);
  });
});
