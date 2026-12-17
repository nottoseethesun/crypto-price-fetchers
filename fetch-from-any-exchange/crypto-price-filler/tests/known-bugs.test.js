/**
 * Tests of the bugs known in the repo's code, each declared with `it.fails`.
 * @module tests/known-bugs.test
 *
 * Each test checks the behavior the code should have, so it fails while
 * the bug is there, and `it.fails` turns that failure into a pass. A fix
 * makes the test pass, so `it.fails` fails it: the same change declares the
 * test with `it` and moves it to the regression file of its area, as the
 * repo's `docs/engineering.md` (Known Bugs) lists them, and removes the
 * bug's row from the table in the repo's CLAUDE.md, which lists each test
 * here.
 *
 * The helpers run in the test's thread, on files in a temp folder of the
 * test's own.
 */

import { afterAll, beforeAll, describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { InvalidArgumentError } from "commander";
import { fileToWriteArgument } from "../../../lib/file-to-write.js";

let folder;

beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "crypto-price-filler-bugs-"));
});

afterAll(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

describe("the check of a file to write (lib/file-to-write.js)", () => {
  // Root writes over any file, whatever its modes, so for root a
  // read-only file can be written over.
  it.skipIf(process.getuid?.() === 0).fails(
    "fileToWriteArgument refuses a file already there that cannot be written over, such as a read-only one",
    () => {
      const file = path.join(folder, "read-only.csv");
      fs.writeFileSync(file, "the last run's rows\n");
      fs.chmodSync(file, 0o444);
      expect(() => fileToWriteArgument(file)).toThrow(InvalidArgumentError);
    },
  );

  it.fails(
    "fileToWriteArgument refuses a link that leads nowhere, through which a write would make a file where the link points",
    () => {
      const link = path.join(folder, "link.csv");
      fs.symlinkSync(path.join(folder, "no-such-folder", "out.csv"), link);
      expect(() => fileToWriteArgument(link)).toThrow(InvalidArgumentError);
    },
  );
});
