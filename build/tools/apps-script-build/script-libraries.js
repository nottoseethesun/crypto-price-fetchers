/**
 * The libraries a Sheets script reads as globals, compiled into parts of
 * the one file the build gives.
 * @module apps-script-build/script-libraries
 *
 * What: a Sheets script may read a library as a global, such as the
 * current-price script's `ADDRESS_CHECKS`, which holds the address checks
 * of `lib/address-styles.js`, which use ethers and `@solana/addresses`. Its
 * Node version names each library in its build spec (`libraries`): the
 * global's name, the module's path, and the functions of the module the
 * global holds. The runner hands the script the module's functions
 * themselves (`apps-script-runner/script-worker.js`); `libraryPart` gives
 * the part of the built file that declares the same global in the sheet.
 *
 * How: the module and the packages it imports are compiled with esbuild
 * into one script: one bundle, ES2020, minified, with the packages'
 * license comments kept, whose code runs inside a function of its own and
 * whose one top-level name is the global, `var <global> = (() => …)();`.
 * esbuild leaves out what the functions named do not use, such as a
 * package's code that would ask for a browser's or Node's own services.
 *
 * Fit: the build (`index.js`) puts each part before the scripts' own
 * files, so a script finds its library whenever a cell calls it.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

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
      source: result.outputFiles[0].text,
      help: false,
    };
  } catch (error) {
    throw new Error(`Could not compile ${relative}: ${error.message}`, {
      cause: error,
    });
  }
}
