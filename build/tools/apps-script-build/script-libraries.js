/**
 * The libraries a Sheets script reads as globals, compiled into parts of
 * the one file the build gives.
 * @module apps-script-build/script-libraries
 *
 * What: a Sheets script may read a library as a global, such as the
 * current-price script's `ADDRESS_CHECKS`, which holds the address checks
 * of `lib/address-styles.js`, which use the modules of ethers 5 and
 * `@solana/addresses`. Its Node version names each library in its build spec (`libraries`): the
 * global's name, the module's path, and the functions of the module the
 * global holds. The runner hands the script the module's functions
 * themselves (`apps-script-runner/script-worker.js`); `libraryPart` gives
 * the part of the built file that declares the same global in the sheet.
 *
 * How: esbuild compiles the module and the packages it imports into one
 * script, asked to bundle them (`bundle`), as a function run at once whose
 * result it names the global (`format: "iife"`, `globalName`), for ES2020,
 * minified, with license comments kept inline. Then each BigInt literal of
 * the compiled code, such as `2n`, which `@solana/addresses` and
 * `@solana/keys` hold, is written as a call that gives the same value, `BigInt("2")`, so
 * the built file holds no BigInt literal (`withoutBigIntLiterals`): acorn,
 * a JavaScript parser, finds each one, so no text in a string is touched,
 * and a literal used as a key, which no call could stand for, stops the
 * build.
 * The compile's entry exports only the functions named. The build's tests
 * load the built file with the Apps Script services alone
 * (`test/apps-script-build.test.js`).
 *
 * Fit: the build (`index.js`) puts each part after the menu and before the
 * scripts' own files.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { build } from "esbuild";

/** The kinds of node whose key a BigInt literal may be, as `{ 1n: x }`, which a call could not stand for. */
const KEYED_NODES = Object.freeze([
  "Property",
  "MethodDefinition",
  "PropertyDefinition",
]);

/**
 * Calls a function on each node of a parsed tree, with its parent: every
 * node, a key that is not computed among them.
 *
 * @param {*} node - A node of acorn's tree, a list of them, or a value in one
 * @param {function(Object, ?Object): void} visit - Called with each node and its parent, null for the top
 * @param {?Object} [parent=null] - The node that holds this one
 * @returns {void}
 */
function eachNode(node, visit, parent = null) {
  if (Array.isArray(node)) {
    for (const child of node) eachNode(child, visit, parent);
    return;
  }
  if (
    node === null ||
    typeof node !== "object" ||
    typeof node.type !== "string"
  )
    return;
  visit(node, parent);
  for (const child of Object.values(node)) eachNode(child, visit, node);
}

/**
 * Code with each BigInt literal written as a call of BigInt that gives the
 * same value: `2n ** 255n` becomes `BigInt("2") ** BigInt("255")`.
 *
 * @param {string} code - The code, a script
 * @returns {string} The code, with no BigInt literal
 * @throws {Error} When the code cannot be parsed, or a BigInt literal is a key, which a call cannot stand for
 */
export function withoutBigIntLiterals(code) {
  const literals = [];
  eachNode(
    parse(code, { ecmaVersion: "latest", sourceType: "script" }),
    (node, parent) => {
      if (node.type !== "Literal" || typeof node.bigint !== "string") return;
      if (
        KEYED_NODES.includes(parent?.type) &&
        parent.key === node &&
        !parent.computed
      ) {
        throw new Error(
          `The BigInt literal ${node.raw}, at ${node.start}, is a key, which a call cannot stand for`,
        );
      }
      literals.push(node);
    },
  );
  return literals
    .sort((a, b) => b.start - a.start)
    .reduce(
      (text, node) =>
        `${text.slice(0, node.start)}BigInt(${JSON.stringify(node.bigint)})${text.slice(node.end)}`,
      code,
    );
}

/** This repo's top folder, from this file, which holds each library's module and the packages it imports. */
const REPO_TOP_URL = new URL("../../..", import.meta.url);

/**
 * A library a Sheets script reads as a global.
 *
 * @typedef {Object} ScriptLibrary
 * @property {string} global - The global's name, such as 'ADDRESS_CHECKS'
 * @property {string|URL} module - The module's path, or its file url
 * @property {string[]} names - The functions of the module the global holds
 */

/**
 * The part of the built file that declares a library's global.
 *
 * @param {ScriptLibrary} library - The library, a module of this repo's
 * @returns {Promise<{name: string, source: string, help: boolean}>} The part: its name in the file, its path from this repo's top folder in it, its code, and no help section
 * @throws {Error} When the compile fails
 */
export async function libraryPart(library) {
  const repoTop = fileURLToPath(REPO_TOP_URL);
  const module =
    library.module instanceof URL
      ? fileURLToPath(library.module)
      : library.module;
  const relative = path.relative(repoTop, module).split(path.sep).join("/");
  try {
    const result = await build({
      stdin: {
        contents: `export { ${library.names.join(", ")} } from ${JSON.stringify(module)};`,
        resolveDir: repoTop,
        sourcefile: `${library.global}.js`,
        loader: "js",
      },
      absWorkingDir: repoTop,
      bundle: true,
      format: "iife",
      globalName: library.global,
      platform: "browser",
      target: "es2020",
      minify: true,
      write: false,
      legalComments: "inline",
      logLevel: "silent",
    });
    return {
      name: `${library.global}: ${library.names.join(", ")} of ${relative}, compiled with the packages it imports`,
      source: withoutBigIntLiterals(result.outputFiles[0].text),
      help: false,
    };
  } catch (error) {
    throw new Error(`Could not compile ${relative}: ${error.message}`, {
      cause: error,
    });
  }
}
