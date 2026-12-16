/**
 * Tests that every module the package exports, for the projects that
 * install this repo, loads by the package's own name, and ships; and that
 * each command the package gives ships with every file it needs.
 * @module test/package-exports.test
 *
 * Node resolves `crypto-price-fetchers/<path>` through the `exports` of
 * package.json, here as in a project that installs this repo; npm ships
 * only the files and folders `files` names, which `npm pack --dry-run`
 * lists, running none of the repo's scripts. A command, which `bin`
 * names, runs its start file in the folder npm installed the package in,
 * so the package ships every file of the repo's own that the start file
 * loads, by imports and `import()` calls, one after another, every file
 * that code names by `new URL` from its own path, such as a Sheets script
 * or a shipped `config-example.json`, and the two files the key store
 * names from the project's top folder; and the dependencies name every
 * package that code imports, since npm installs no development package
 * for those who install this one.
 */

import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KEY_MANAGER_COMMAND } from "../lib/own-folder.js";
import { trackedFiles } from "../lib/repo-checks.js";

/** This repo's package.json. */
const MANIFEST = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

/** The first line of a command's start file, which has the system run it with Node. */
const NODE_SHEBANG = "#!/usr/bin/env node";

/**
 * The files the commands name by a path built from the project's top
 * folder, which no `new URL` names: the key store's shipped defaults,
 * which it reads, and the script that keeps its password for a terminal,
 * which its messages name.
 */
const NAMED_FROM_THE_TOP = Object.freeze([
  "config-example.json",
  "bin/unlock-api-keys.sh",
]);

/**
 * The repo's top folder.
 *
 * @returns {string} The folder
 */
function repoTop() {
  return fileURLToPath(new URL("..", import.meta.url));
}

/**
 * The paths of the files `npm pack --dry-run` lists for the package,
 * running none of its scripts.
 *
 * @returns {string[]} Each file's path, from the package's top folder
 */
function packedFiles() {
  const printed = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: repoTop(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  const [packed] = Array.isArray(printed) ? printed : Object.values(printed);
  return packed.files.map((file) => file.path);
}

/**
 * What a file of JavaScript loads and names: the specifiers of its
 * imports, its `import()` calls and its exports from other modules, and
 * the paths it names by `new URL` from its own.
 *
 * @param {string} file - The file, from the repo's top folder
 * @returns {{specifiers: string[], named: string[]}} Each specifier, as written, and each path named, from the repo's top folder
 */
function loadsAndNames(file) {
  const text = fs.readFileSync(path.join(repoTop(), file), "utf8");
  const folder = path.posix.dirname(file);
  const specifiers = [
    ...text.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)"([^"]+)"/g),
  ].map((match) => match[1]);
  const named = [
    ...text.matchAll(
      /new URL\(\s*"([^"]+)"\s*,\s*import\.meta\.url\s*,?\s*\)/g,
    ),
  ].map((match) => path.posix.normalize(path.posix.join(folder, match[1])));
  return { specifiers, named };
}

/**
 * What a command needs: the files of the repo's own its start file loads,
 * one after another, those named by `new URL` that are JavaScript among
 * them, the other files and the folders that code names, and the packages
 * it imports.
 *
 * @param {string} start - The start file, from the repo's top folder
 * @returns {{loaded: Set<string>, named: Set<string>, packages: Set<string>}} What it needs
 */
function needs(start) {
  const loaded = new Set();
  const named = new Set();
  const packages = new Set();
  const pending = [start];
  while (pending.length > 0) {
    const file = pending.pop();
    if (loaded.has(file)) continue;
    loaded.add(file);
    const found = loadsAndNames(file);
    for (const specifier of found.specifiers) {
      if (specifier.startsWith(".")) {
        const folder = path.posix.dirname(file);
        pending.push(path.posix.normalize(path.posix.join(folder, specifier)));
      } else if (
        !specifier.startsWith("node:") &&
        !builtinModules.includes(specifier)
      ) {
        const scoped = specifier.startsWith("@");
        packages.add(
          specifier
            .split("/")
            .slice(0, scoped ? 2 : 1)
            .join("/"),
        );
      }
    }
    for (const target of found.named) {
      if (target.endsWith(".js")) pending.push(target);
      else named.add(target);
    }
  }
  return { loaded, named, packages };
}

describe("the package's exports", () => {
  for (const [name, file] of Object.entries(MANIFEST.exports)) {
    const specifier = `crypto-price-fetchers/${name.slice(2)}`;
    it(`${specifier} loads by the package's name, and ships`, async () => {
      const loaded = await import(specifier);
      assert.ok(Object.keys(loaded).length > 0, `${specifier} exports nothing`);
      const shipped = MANIFEST.files.some((entry) =>
        entry.endsWith("/")
          ? file.startsWith(`./${entry}`)
          : file === `./${entry}`,
      );
      assert.ok(shipped, `${file} is in no entry of "files"`);
    });
  }
});

describe("the package's commands", () => {
  let packed;

  before(() => {
    packed = new Set(packedFiles());
  });

  it("give each program of bin/end-user/ as a command, the key manager's by KEY_MANAGER_COMMAND, which its messages name", () => {
    const programs = fs
      .readdirSync(path.join(repoTop(), "bin", "end-user"))
      .filter((name) => name.endsWith(".js"))
      .map((name) => `bin/end-user/${name}`);
    assert.deepEqual(
      Object.values(MANIFEST.bin)
        .filter((start) => start.startsWith("bin/end-user/"))
        .sort(),
      programs.sort(),
    );
    assert.equal(
      MANIFEST.bin[KEY_MANAGER_COMMAND],
      "bin/end-user/manage-api-keys.js",
    );
  });

  it("each ship their start file, whose first line has the system run it with Node, every file of the repo's own it loads, and every file that code names, and import no package the dependencies do not name", () => {
    for (const [command, start] of Object.entries(MANIFEST.bin)) {
      const firstLine = fs
        .readFileSync(path.join(repoTop(), start), "utf8")
        .split("\n")[0];
      assert.equal(firstLine, NODE_SHEBANG, command);
      const { loaded, named, packages } = needs(start);
      for (const file of loaded)
        assert.ok(
          packed.has(file),
          `${command} loads ${file}, which the package does not ship`,
        );
      for (const target of named) {
        if (fs.statSync(path.join(repoTop(), target)).isDirectory()) continue;
        assert.ok(
          packed.has(target),
          `${command} names ${target}, which the package does not ship`,
        );
      }
      for (const name of packages)
        assert.ok(
          Object.hasOwn(MANIFEST.dependencies, name),
          `${command} imports ${name}, which the dependencies do not name`,
        );
    }
    for (const file of NAMED_FROM_THE_TOP) assert.ok(packed.has(file), file);
  });

  it("ship only files git keeps, so no file of the owner's, such as a config.json, can ship", () => {
    const kept = new Set(trackedFiles(repoTop()));
    for (const file of packed) assert.ok(kept.has(file), file);
  });
});
