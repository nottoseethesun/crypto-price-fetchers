/**
 * Tests of the examples of the package's use from a program, in
 * `docs/run-programmatically.md`, which the README's section Run
 * Programmatically links: each use has one block of JavaScript, which
 * imports from the package only the subpaths its `exports` names, and
 * only the names those modules export; and each example that asks no
 * service on the web and opens no api key runs as pasted, and does what
 * it shows.
 * @module test/run-programmatically.test
 *
 * An example runs in a temp folder of its own (`helpers/temp-folders.js`),
 * whose `node_modules` holds the package as a link to the repo, and
 * commander, which the example of a command line installs beside it, as a
 * link to the repo's copy. So the example imports the package by its
 * name, through its `exports`, as a project that installed it from npm
 * does. The two examples of prices ask GeckoTerminal, DexTools and
 * Moralis, and one of them opens the project's keys, so neither runs: the
 * test of the imports holds them to the package's exports.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { childEnvironment } from "./helpers/child-environment.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/** The repo's top folder. */
const REPO_TOP = path.resolve(import.meta.dirname, "..");

/** The package's name, which the examples import it by. */
const PACKAGE = "crypto-price-fetchers";

/** How long an example may run, in milliseconds. */
const RUN_LIMIT_MS = 30_000;

/** The doc of the package's use from a program, from the repo's top folder. */
const DOC = "docs/run-programmatically.md";

/**
 * The text of a file of the repo.
 *
 * @param {string} file - Its path, from the repo's top folder
 * @returns {string} Its text
 */
function repoText(file) {
  return fs.readFileSync(path.join(REPO_TOP, file), "utf8");
}

/** The doc's sections that show no use: its contents, and the install. */
const NOT_USES = Object.freeze(["Table of Contents", "Install"]);

/**
 * Each use the doc shows, by its section's heading, with the blocks of
 * JavaScript it holds.
 *
 * @returns {Map<string, string[]>} Each heading, with the code of each block under it
 */
function examples() {
  const found = new Map();
  for (const part of repoText(DOC).split("\n## ").slice(1)) {
    const [heading] = part.split("\n");
    if (NOT_USES.includes(heading)) continue;
    const blocks = [...part.matchAll(/```js\n([\s\S]*?)```/g)].map(
      (match) => match[1],
    );
    found.set(heading, blocks);
  }
  return found;
}

/**
 * The code of the one block of a use the doc shows.
 *
 * @param {string} heading - The use's heading
 * @returns {string} The block's code
 */
function exampleCode(heading) {
  const blocks = examples().get(heading);
  assert.ok(blocks !== undefined, `the doc shows no use "${heading}"`);
  return blocks[0];
}

/**
 * The imports of a block of code from the package: each with the
 * subpath it names and the names it takes, `default` for a default
 * import, and a named import by its name in the module, before any `as`.
 *
 * @param {string} code - The code
 * @returns {Array<{specifier: string, names: string[]}>} Each import
 */
function packageImports(code) {
  return [...code.matchAll(/^import ([^;]+?) from "([^"]+)";$/gm)]
    .filter(([, , specifier]) => specifier.startsWith(`${PACKAGE}/`))
    .map(([, clause, specifier]) => {
      const braces = clause.indexOf("{");
      const named =
        braces < 0
          ? []
          : clause
              .slice(braces + 1, clause.indexOf("}"))
              .split(",")
              .map((name) => name.trim().split(/\s+as\s+/)[0])
              .filter((name) => name !== "");
      const first = clause.split(",")[0].trim();
      const byDefault = first.startsWith("{") ? [] : ["default"];
      return { specifier, names: [...byDefault, ...named] };
    });
}

/**
 * A temp folder whose `node_modules` holds the package and commander, as
 * links to the repo and to its copy of commander, with the files given.
 *
 * @param {string} purpose - A word for what it holds, put in its name
 * @param {Object<string, string>} files - Each file to write, by its path in the folder, with its text
 * @returns {string} The folder
 */
function projectWith(purpose, files) {
  const folder = makeTempFolder(purpose);
  fs.mkdirSync(path.join(folder, "node_modules"));
  fs.symlinkSync(REPO_TOP, path.join(folder, "node_modules", PACKAGE), "dir");
  fs.symlinkSync(
    path.join(REPO_TOP, "node_modules", "commander"),
    path.join(folder, "node_modules", "commander"),
    "dir",
  );
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }
  return folder;
}

/**
 * Runs a program with Node in a folder, with the environment a test gives
 * a program it starts, outside any test runner's.
 *
 * @param {string} folder - The folder
 * @param {string[]} args - Node's arguments: the file, and its own
 * @param {Object<string, string>} [variables={}] - Variables laid over that environment
 * @returns {{status: number, stdout: string, stderr: string}} How it ended and what it printed
 */
function runIn(folder, args, variables = {}) {
  const env = { ...childEnvironment(), ...variables };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, args, {
    cwd: folder,
    env,
    encoding: "utf8",
    timeout: RUN_LIMIT_MS,
  });
}

/**
 * Runs the example of a use, saved as `example.mjs` in a folder of its
 * own, beside the files given.
 *
 * @param {string} heading - The use's heading
 * @param {Object<string, string>} files - The files the example reads, by their paths in the folder, with their text
 * @param {string[]} [args=[]] - The example's arguments
 * @param {Object<string, string>} [variables={}] - Variables laid over the environment a test gives a program
 * @returns {{folder: string, status: number, stdout: string, stderr: string}} The folder, how the run ended and what it printed
 */
function runExample(heading, files, args = [], variables = {}) {
  const folder = projectWith("example", {
    ...files,
    "example.mjs": exampleCode(heading),
  });
  return { folder, ...runIn(folder, ["example.mjs", ...args], variables) };
}

describe("the examples of the package's use from a program", () => {
  it("are in the doc that the README's section Run Programmatically links", () => {
    const readme = repoText("README.md");
    const start = readme.indexOf("\n### Run Programmatically\n");
    assert.ok(start >= 0, "the README has no section Run Programmatically");
    const section = readme.slice(start, readme.indexOf("\n## ", start + 1));
    assert.ok(section.includes(`](${DOC})`), section);
  });

  it("open with the install, and give each use one block of JavaScript, which imports from the package", () => {
    assert.ok(repoText(DOC).includes(`\nnpm install ${PACKAGE}\n`));
    const uses = examples();
    assert.ok(uses.size > 0);
    for (const [heading, blocks] of uses) {
      assert.equal(blocks.length, 1, heading);
      assert.ok(packageImports(blocks[0]).length > 0, heading);
    }
  });

  it("import only the subpaths the package exports, and only names those modules export", async () => {
    const exported = JSON.parse(
      fs.readFileSync(path.join(REPO_TOP, "package.json"), "utf8"),
    ).exports;
    for (const [heading, [code]] of examples()) {
      for (const { specifier, names } of packageImports(code)) {
        const subpath = `.${specifier.slice(PACKAGE.length)}`;
        assert.ok(Object.hasOwn(exported, subpath), `${heading}: ${subpath}`);
        const module = await import(specifier);
        for (const name of names)
          assert.ok(
            Object.hasOwn(module, name),
            `${heading}: ${specifier} exports no ${name}`,
          );
      }
    }
  });

  it("write a csv file for Summ from the template's header, and an amount held in a token's smallest units as decimal text", () => {
    const template = fs.readFileSync(
      path.join(REPO_TOP, "test", "fixtures", "summ-template.csv"),
      "utf8",
    );
    const run = runExample("Summ CSV Files", {
      "advanced-template-reference.csv": template,
    });
    assert.equal(run.stderr, "");
    assert.equal(run.stdout, "1 row in fees.csv\n83550.37234293\n");
    const lines = fs
      .readFileSync(path.join(run.folder, "fees.csv"), "utf8")
      .split("\n");
    assert.equal(lines[0], template.split("\n")[0]);
    assert.ok(
      lines[1].startsWith("2026-03-15 11:38:05,income,HEX,83550.37234293,"),
      lines[1],
    );
  });

  it("run a function of a Sheets script of one's own in Node", () => {
    const run = runExample("A Google Apps Script in Node", {
      "Code.gs":
        'function myFunction(argument) {\n  return "myFunction got " + argument;\n}\n',
    });
    assert.equal(run.stderr, "");
    assert.equal(run.stdout, "myFunction got an argument\n");
  });

  it("read the shipped defaults with the owner's settings laid over them, each checked against the schema", () => {
    const run = runExample("Settings Files", {
      "config-example.json": JSON.stringify({
        rpc_url: "https://rpc.pulsechain.com",
        concurrency: 4,
      }),
      "config.json": JSON.stringify({ concurrency: 8 }),
    });
    assert.equal(run.stderr, "");
    assert.equal(
      run.stdout,
      "{ rpc_url: 'https://rpc.pulsechain.com', concurrency: 8 }\n",
    );
  });

  it("read a tool's shipped defaults beside its code with the user's settings, in the tool's folder in the home folder, laid over them", () => {
    const settings = makeTempFolder("home-settings");
    fs.mkdirSync(path.join(settings, "my-tool"));
    fs.writeFileSync(
      path.join(settings, "my-tool", "config.json"),
      JSON.stringify({ concurrency: 8 }),
    );
    const run = runExample(
      "A User's Settings in the Home Folder",
      {
        "config-example.json": JSON.stringify({
          rpc_url: "https://rpc.pulsechain.com",
          concurrency: 4,
        }),
        "config.json": JSON.stringify({ concurrency: 2 }),
      },
      [],
      { XDG_CONFIG_HOME: settings },
    );
    assert.equal(run.stderr, "");
    assert.equal(
      run.stdout,
      "{ rpc_url: 'https://rpc.pulsechain.com', concurrency: 8 }\n",
    );
  });

  it("move a clone's files of the user's, from a program in the project's bin/, to its folder in the home folder, and then find none left", () => {
    const settings = makeTempFolder("home-settings");
    const folder = fs.realpathSync(
      projectWith("example-migration", {
        "bin/migrate-to-config-under-home-dir.mjs": exampleCode(
          "A Clone's Files Moved to the Home Folder",
        ),
        "config.json": '{"concurrency": 2}',
        "my-part/config.json": "{}",
      }),
    );
    const migrate = () =>
      runIn(folder, ["bin/migrate-to-config-under-home-dir.mjs"], {
        XDG_CONFIG_HOME: settings,
      });
    const moved = migrate();
    assert.equal(moved.status, 0, moved.stderr);
    assert.equal(
      moved.stdout,
      ["config.json", "my-part/config.json"]
        .map(
          (file) =>
            `Moved ${path.join(folder, file)} to ${path.join(settings, "my-tool", file)}\n`,
        )
        .join(""),
    );
    assert.equal(
      fs.readFileSync(path.join(settings, "my-tool", "config.json"), "utf8"),
      '{"concurrency": 2}',
    );
    const again = migrate();
    assert.equal(again.status, 0, again.stderr);
    assert.equal(
      again.stdout,
      "No file of yours is left in the clone's folders.\n",
    );
  });

  it("give a command line that writes a file's line count, and refuses a file that is not there by its option", () => {
    const files = { "notes.txt": "one\ntwo\nthree" };
    const run = runExample("Command Lines", files, [
      ...["--text", "notes.txt", "--out", "count.txt"],
    ]);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(
      fs.readFileSync(path.join(run.folder, "count.txt"), "utf8"),
      "3\n",
    );
    const refused = runExample("Command Lines", files, [
      ...["--text", "missing.txt", "--out", "count.txt"],
    ]);
    assert.equal(refused.status, 1);
    assert.match(
      refused.stderr,
      /option '--text <file>' argument 'missing\.txt' is invalid/,
    );
  });

  it("lint, as eslint.config.js, with the two rules: a default made with || and a secret printed", async () => {
    const folder = projectWith("example-lint", {
      "package.json": JSON.stringify({ type: "module" }),
      "eslint.config.js": exampleCode("Lint Rules"),
    });
    const { ESLint } = await import("eslint");
    const eslint = new ESLint({
      cwd: folder,
      overrideConfigFile: path.join(folder, "eslint.config.js"),
    });
    const [result] = await eslint.lintText(
      "const port = process.env.PORT || 8080;\nconst apiKey = process.env.SERVICE_KEY;\nconsole.log(port, apiKey);\n",
      { filePath: path.join(folder, "sample.js") },
    );
    assert.deepEqual(
      result.messages.map((message) => message.ruleId),
      ["local/no-or-default", "local/no-secret-logging"],
    );
  });

  it("check, as a test file of a project's own, its command line's help, its links and its settings files", () => {
    const folder = projectWith("example-test-helpers", {
      ".gitignore": "node_modules/\n",
      "package.json": JSON.stringify({ type: "module" }),
      "bin/my-tool.js": [
        'import { Command } from "commander";',
        "",
        'await new Command("my-tool")',
        '  .option("--text <file>", "the file to read")',
        "  .addHelpText(",
        '    "after",',
        '    "\\nExamples:\\n  The lines of notes.txt counted:\\n    $ my-tool --text notes.txt\\n\\nExit codes:\\n  0  the count was printed",',
        "  )",
        "  .action(() => {})",
        "  .parseAsync(process.argv);",
        "",
      ].join("\n"),
      "test/repo.test.js": exampleCode("Test Helpers"),
    });
    const git = (args) =>
      spawnSync("git", args, { cwd: folder, encoding: "utf8" });
    assert.equal(git(["init", "--quiet"]).status, 0);
    assert.equal(git(["add", "--all"]).status, 0);
    const run = runIn(folder, ["--test", "test/repo.test.js"]);
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /pass 2/);
  });
});
