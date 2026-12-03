/**
 * Tests that the command line refuses a token it has no sources for,
 * naming the tokens it supports; it runs as a program of its own.
 * @module tests/token-validation.test
 *
 * A run that takes its token is given an `--output` in a temp folder of
 * the tests' own, removed afterwards, so it never checks a new file in
 * the tool's `output/` folder, where the shipped `OUTPUT_FILE` lies.
 */

import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { execSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const indexPath = path.resolve(__dirname, "../index.js");

let folder;

beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "filler-tokens-"));
});

afterAll(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

describe("Token validation", () => {
  it("rejects unsupported token with error listing supported tokens", () => {
    let stderr = "";
    let exitCode = 0;

    try {
      execSync(`node ${indexPath} --token=fakecoin --input=/dev/null`, {
        encoding: "utf8",
        stdio: "pipe",
        timeout: 2000,
      });
    } catch (err) {
      exitCode = err.status;
      stderr = err.stderr ?? "";
    }

    expect(exitCode).toBe(1);
    expect(stderr).toContain('Unknown token symbol "fakecoin"');
    expect(stderr).toContain("Supported tokens:");
    expect(stderr).toContain("grc");
    expect(stderr).toContain("xtm");
    expect(stderr).toContain("xtz");
    expect(stderr).toContain("btc");
    expect(stderr).toContain("supported-tokens.json");
  });

  it("accepts a valid token without token validation error", () => {
    let stderr = "";

    try {
      execSync(
        `node ${indexPath} --token=xtz --input=/dev/null --output=${path.join(folder, "out.csv")}`,
        { encoding: "utf8", stdio: "pipe", timeout: 2000 },
      );
    } catch (err) {
      stderr = err.stderr ?? "";
    }

    // Should NOT contain the unknown token error (may still fail for other reasons like empty CSV)
    expect(stderr).not.toContain("Unknown token symbol");
  });

  it("is case-insensitive for token symbols", () => {
    let stderr = "";

    try {
      execSync(
        `node ${indexPath} --token=XTZ --input=/dev/null --output=${path.join(folder, "out.csv")}`,
        { encoding: "utf8", stdio: "pipe", timeout: 2000 },
      );
    } catch (err) {
      stderr = err.stderr ?? "";
    }

    expect(stderr).not.toContain("Unknown token symbol");
  });
});
