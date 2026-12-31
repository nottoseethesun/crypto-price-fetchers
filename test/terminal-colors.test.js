/**
 * Tests for the colors the command lines print in (`lib/terminal-colors.js`),
 * and that no JavaScript of the repo prints a warning but through
 * `printWarning`.
 * @module test/terminal-colors.test
 *
 * A stream stands in for the terminal, or for a file or a pipe, by its
 * `isTTY`, as Node sets it on `process.stderr`, and keeps what is written
 * to it.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { printWarning, warningText } from "../lib/terminal-colors.js";
import { trackedFiles } from "../lib/repo-checks.js";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/**
 * A stream that keeps what is written to it.
 *
 * @param {boolean} isTTY - Whether it stands in for a terminal
 * @returns {{isTTY: boolean, write: function(string): void, text: string}}
 *   The stream, and what was written to it
 */
function keptStream(isTTY) {
  const stream = { isTTY, text: "" };
  stream.write = (text) => {
    stream.text += text;
  };
  return stream;
}

describe("warningText", () => {
  it("colors a warning for a terminal as LP Ranger colors its warning: bold Black on Road Sign Yellow", () => {
    /*- ANSI's escape: bold (1), a foreground of Black (#000000) as
     * 38;2;0;0;0, and a background of Road Sign Yellow (#FFCC00) as
     * 48;2;255;204;0, then the text, then the escape that ends them. */
    assert.equal(
      warningText("Look here", { isTTY: true }),
      "\x1b[1;38;2;0;0;0;48;2;255;204;0mLook here\x1b[0m",
    );
  });

  it("leaves a warning as it is for a file or a pipe", () => {
    assert.equal(warningText("Look here", { isTTY: false }), "Look here");
    assert.equal(warningText("Look here", {}), "Look here");
  });
});

describe("printWarning", () => {
  it("prints each line of a warning on a line of its own, in LP Ranger's colors of a warning at a terminal, each colored apart, and an empty line plain", () => {
    const terminal = keptStream(true);

    printWarning("\nLook here\nand here", terminal);

    assert.equal(
      terminal.text,
      `\n${warningText("Look here", terminal)}\n${warningText("and here", terminal)}\n`,
    );
  });

  it("prints a warning as it is to a file or a pipe", () => {
    const pipe = keptStream(false);

    printWarning("Look here\nand here", pipe);

    assert.equal(pipe.text, "Look here\nand here\n");
  });
});

describe("the repo's warnings", () => {
  it("prints no warning but through printWarning: no JavaScript file of it, the tests aside, calls console.warn, which prints one plain", () => {
    /*- The Sheets scripts (.gs) call console.warn, Apps Script's log of a
     * warning, which the runner hands its command line as a line of the
     * level warn, printed through printWarning. */
    const callers = trackedFiles(REPO_TOP).filter(
      (file) =>
        file.endsWith(".js") &&
        !file.startsWith("test/") &&
        !file.includes("/tests/") &&
        fs
          .readFileSync(path.join(REPO_TOP, file), "utf8")
          .includes("console.warn("),
    );

    assert.deepEqual(callers, []);
  });
});
