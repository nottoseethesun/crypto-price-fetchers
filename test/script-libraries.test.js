/**
 * Tests of `build/tools/apps-script-build/script-libraries.js`'s
 * `withoutBigIntLiterals`, which the build passes the compiled packages
 * of a script's library through: each BigInt literal written as a call of
 * BigInt with the same value, a literal used as a key refused, and none
 * left in the built file, made on the stand-in project of
 * `helpers/apps-script-build-run.js`.
 * @module test/script-libraries.test
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { withoutBigIntLiterals } from "../build/tools/apps-script-build/script-libraries.js";
import {
  makeBuildProject,
  runTestBuild,
} from "./helpers/apps-script-build-run.js";
import { removeTempFolders } from "./helpers/temp-folders.js";

/** The stand-in project the build runs on (`makeBuildProject`). */
let project;

before(async () => {
  project = await makeBuildProject();
});

after(removeTempFolders);

describe("withoutBigIntLiterals", () => {
  it("writes each BigInt literal as a call of BigInt that gives the same value, and leaves a string, a template and a computed key's call as they are", () => {
    const code =
      'var a = 2n ** 255n - 19n, b = 0xffn, c = -1n, s = "10n", t = `2n`, o = { [3n]: 1 };';
    const rewritten = withoutBigIntLiterals(code);
    assert.equal(
      rewritten,
      'var a = BigInt("2") ** BigInt("255") - BigInt("19"), b = BigInt("255"), c = -BigInt("1"), s = "10n", t = `2n`, o = { [BigInt("3")]: 1 };',
    );
    const values = (text) =>
      vm.runInNewContext(
        `${text}; [a, b, c, s, t, Object.keys(o)].map(String).join("|")`,
      );
    assert.equal(values(rewritten), values(code));
  });

  it("refuses a BigInt literal used as a key, which no call could stand for", () => {
    for (const code of [
      "var o = { 1n: 2 };",
      "class C { 2n() {} }",
      "class D { 3n = 1 }",
    ]) {
      assert.throws(
        () => withoutBigIntLiterals(code),
        /is a key, which a call cannot stand for/,
      );
    }
  });

  it("finds none in the built file, whose compiled packages hold calls of BigInt in their place", async () => {
    const file = (await runTestBuild(project, ["apps-script"])).copies[0].text;
    assert.equal(withoutBigIntLiterals(file), file);
    assert.ok(file.includes('BigInt("'));
  });
});
