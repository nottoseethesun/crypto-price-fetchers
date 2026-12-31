/**
 * Tests that the repo's pages name their colors, by the owner's rule and
 * LP Ranger's: each color in the CSS of the listening page, the Settings
 * dialog and the help page of the Sheets scripts is one of CSS's named
 * colors, such as `black`, or a mix of them made with `color-mix`, never a
 * code, such as `#202124` or `rgb(32, 33, 36)`.
 * @module test/page-colors.test
 *
 * The test reads each file git keeps that may hold CSS, as a page, a Sheets
 * script or a module that writes a page, the tests aside, and each value
 * of a declaration in it, the text after a colon up to a semicolon or a
 * brace, so a selector such as `#message` is never read as a color.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { trackedFiles } from "../lib/repo-checks.js";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** A color written as a hex code: `#` and 3, 4, 6 or 8 hex digits. */
const HEX_CODE =
  /(?<![\w-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i;

/** A color written by its numbers, through one of CSS's functions of them. */
const NUMBERED = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

/**
 * The values of the declarations a line of CSS holds.
 *
 * @param {string} line - The line
 * @returns {string[]} The text after each colon, up to a semicolon or a brace
 */
function declarationValues(line) {
  return line
    .split(/[;{}]/)
    .filter((part) => part.includes(":"))
    .map((part) => part.slice(part.indexOf(":") + 1));
}

describe("the repo's pages", () => {
  it("name every CSS color, the listening page's, the Settings dialog's and the help page's among them, as one of CSS's named colors or a mix of them, never a code", () => {
    const coded = trackedFiles(REPO_TOP)
      .filter(
        (file) =>
          /\.(?:html|css|gs|js)$/.test(file) &&
          !file.startsWith("test/") &&
          !file.includes("/tests/"),
      )
      .flatMap((file) =>
        fs
          .readFileSync(path.join(REPO_TOP, file), "utf8")
          .split("\n")
          .flatMap((line, index) =>
            declarationValues(line).some(
              (value) => HEX_CODE.test(value) || NUMBERED.test(value),
            )
              ? [`${file}:${index + 1}`]
              : [],
          ),
      );

    assert.deepEqual(coded, []);
  });
});
