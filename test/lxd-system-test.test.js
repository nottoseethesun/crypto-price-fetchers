/**
 * Tests of the parts of lib/lxd-system-test.js that need no LXD: why LXD
 * cannot run a container on a computer, a hung `lxc info` among the
 * reasons, and the line a system test prints then; the arguments of `lxc` that run a command in a container; the
 * command that writes a file there; a step's run, its output and a
 * failure's message; the newest release of a major version of Node, from
 * a stand-in for nodejs.org; npm's major version a repo's CI names; and
 * the packages a lockfile holds that do not come from npm's registry. Each
 * runs on every computer, so a system test's skip is held to its rule on
 * those where it is skipped.
 * @module test/lxd-system-test.test
 */

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GUEST_NODE,
  GUEST_USER,
  asRoot,
  asUser,
  lastLines,
  lxdNotice,
  LXC_INFO_LIMIT_MS,
  lxdUnavailable,
  mustRun,
  newestNode,
  notFromTheRegistry,
  npmMajorOf,
  run,
  writingFile,
} from "../lib/lxd-system-test.js";
import { makeTempFolder, removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

/**
 * A stand-in for Node's spawnSync that answers `lxc info` as told.
 *
 * @param {{status?: ?number, stderr?: string, error?: Error}} answer - What the run gives
 * @returns {function(string, string[]): object} The stand-in
 */
function lxcAnswering(answer) {
  return (program, args) => {
    assert.equal(program, "lxc");
    assert.deepEqual(args, ["info"]);
    return { status: 0, stderr: "", ...answer };
  };
}

describe("whether LXD can run a container", () => {
  it("cannot on macOS or Windows, which the reason names, asking nothing of lxc", () => {
    const asked = () => assert.fail("lxc is asked");
    assert.equal(
      lxdUnavailable("darwin", asked),
      "LXD runs on Linux alone, and this computer runs darwin.",
    );
    assert.equal(
      lxdUnavailable("win32", asked),
      "LXD runs on Linux alone, and this computer runs win32.",
    );
  });

  it("cannot on a Linux without lxc, or where lxc info fails, which the reason quotes", () => {
    const missing = Object.assign(new Error("spawn lxc ENOENT"), {
      code: "ENOENT",
    });
    assert.equal(
      lxdUnavailable("linux", lxcAnswering({ status: null, error: missing })),
      "lxc, LXD's command line, is not installed.",
    );
    const refused = lxcAnswering({
      status: 1,
      stderr:
        "Error: LXD unix socket not accessible: permission denied\nmore\n",
    });
    assert.equal(
      lxdUnavailable("linux", refused),
      "lxc info fails, so LXD is not set up or this user may not use it: Error: LXD unix socket not accessible: permission denied",
    );
  });

  it("cannot where lxc info gives no answer within its limit, at which it is stopped, so an LXD that hangs holds no test file", () => {
    let given;
    const hung = (program, args, options) => {
      given = options;
      const late = Object.assign(new Error("spawnSync lxc ETIMEDOUT"), {
        code: "ETIMEDOUT",
      });
      return { status: null, stderr: "", error: late };
    };
    assert.equal(
      lxdUnavailable("linux", hung),
      "lxc info gave no answer within 30 seconds, so LXD cannot run a container now.",
    );
    assert.equal(given.timeout, LXC_INFO_LIMIT_MS);
  });

  it("can on a Linux whose lxc info passes", () => {
    assert.equal(lxdUnavailable("linux", lxcAnswering({ status: 0 })), null);
  });

  it("is told, when it cannot, in a line that names the test, gives the reason and says the test runs on Linux with LXD set up", () => {
    assert.equal(
      lxdNotice(
        "The LXD test of the package",
        "LXD runs on Linux alone, and this computer runs darwin.",
      ),
      "The LXD test of the package does not run on this computer: LXD runs on Linux alone, and this computer runs darwin. It runs on Linux, with LXD installed and set up (lxd init), for a user LXD lets run containers, such as one in the group lxd.",
    );
  });
});

describe("a command in a container", () => {
  it("runs as root with Node first on the path, and with apt asking no question", () => {
    assert.deepEqual(asRoot("box", ["npm", "--version"]), [
      "exec",
      "box",
      "--env",
      `PATH=${GUEST_NODE}/bin:/usr/local/bin:/usr/bin:/bin`,
      "--env",
      "DEBIAN_FRONTEND=noninteractive",
      "--",
      "npm",
      "--version",
    ]);
  });

  it("runs as the ordinary user, in a folder, with Node and then the user's global installs first on the path, and npm's global prefix in the user's home", () => {
    const { home } = GUEST_USER;
    assert.deepEqual(asUser("box", ["summ-csv", "--help"], `${home}/work`), [
      "exec",
      "box",
      "--user",
      "1000",
      "--group",
      "1000",
      "--cwd",
      `${home}/work`,
      "--env",
      `HOME=${home}`,
      "--env",
      `PATH=${GUEST_NODE}/bin:${home}/.npm-global/bin:/usr/local/bin:/usr/bin:/bin`,
      "--env",
      `NPM_CONFIG_PREFIX=${home}/.npm-global`,
      "--",
      "summ-csv",
      "--help",
    ]);
  });

  it("writes a file, and the folders it lies in, with Node", async () => {
    const top = makeTempFolder("lxd-writing");
    const file = path.join(top, "deeper", "note.txt");
    const [program, flag, script] = writingFile(file, 'said "so"\n');
    assert.deepEqual([program, flag], ["node", "--eval"]);
    await mustRun("Writing", process.execPath, ["--eval", script], {
      limitMs: 30_000,
    });
    assert.equal(fs.readFileSync(file, "utf8"), 'said "so"\n');
  });
});

describe("a step's run", () => {
  it("gives the program's exit code, its output alone, and its output with its errors", async () => {
    const script =
      'process.stdout.write("out\\n"); process.stderr.write("err\\n"); process.exitCode = 3;';
    const result = await run(process.execPath, ["--eval", script], {
      limitMs: 30_000,
    });
    assert.equal(result.status, 3);
    assert.equal(result.stdout, "out\n");
    assert.match(result.output, /out\n/);
    assert.match(result.output, /err\n/);
  });

  it("hands the program its input, and stops it at the limit, with no exit code", async () => {
    const echo = await run(
      process.execPath,
      ["--eval", "process.stdin.pipe(process.stdout)"],
      { limitMs: 30_000, input: Buffer.from("given\n") },
    );
    assert.equal(echo.stdout, "given\n");
    const stalled = await run(
      process.execPath,
      ["--eval", "setInterval(() => {}, 1000)"],
      { limitMs: 200 },
    );
    assert.equal(stalled.status, null);
  });

  it("throws, naming the step, its exit code and the program's last lines, when the program fails, and gives its output when it passes", async () => {
    const failing = 'console.error("no count"); process.exitCode = 2;';
    await assert.rejects(
      mustRun("Counting", process.execPath, ["--eval", failing], {
        limitMs: 30_000,
      }),
      /^Error: Counting failed with exit code 2:\nno count$/,
    );
    const passing = ["--eval", "console.log(1)"];
    assert.equal(
      await mustRun("Counting", process.execPath, passing, { limitMs: 30_000 }),
      "1\n",
    );
    const long = Array.from({ length: 80 }, (_, index) => `line ${index}`);
    assert.equal(lastLines(`${long.join("\n")}\n`), long.slice(-60).join("\n"));
  });
});

describe("what a system test reads", () => {
  it("takes the newest release of a major version of Node from nodejs.org's list, and names a list with none, or an answer that is not 200", async () => {
    const releases = [
      { version: "v27.0.0" },
      { version: "v26.15.0" },
      { version: "v26.14.0" },
      { version: "v24.24.0" },
    ];
    const listing = async () => Response.json(releases);
    assert.equal(await newestNode("26", listing), "v26.15.0");
    assert.equal(await newestNode("24", listing), "v24.24.0");
    await assert.rejects(
      newestNode("2", listing),
      /^Error: https:\/\/nodejs\.org\/dist\/index\.json lists no release of Node 2\.$/,
    );
    const down = async () => new Response("down", { status: 503 });
    await assert.rejects(
      newestNode("26", down),
      /^Error: https:\/\/nodejs\.org\/dist\/index\.json answered 503\.$/,
    );
  });

  it("takes npm's major version from NPM_VERSION in a repo's ci.yml, and names a ci.yml that names none", () => {
    const top = makeTempFolder("lxd-npm-major");
    const workflows = path.join(top, ".github", "workflows");
    fs.mkdirSync(workflows, { recursive: true });
    const ci = path.join(workflows, "ci.yml");
    fs.writeFileSync(ci, 'name: CI\nenv:\n  NPM_VERSION: "12"\njobs: {}\n');
    assert.equal(npmMajorOf(top), "12");
    fs.writeFileSync(ci, "name: CI\njobs: {}\n");
    assert.throws(() => npmMajorOf(top), /ci\.yml names no NPM_VERSION\.$/);
  });

  it("finds each package a lockfile holds, at any depth, whose source is not npm's registry, or that has none", () => {
    const lock = {
      packages: {
        "": { name: "project" },
        "node_modules/local": { resolved: "file:../packs/local-1.0.0.tgz" },
        "node_modules/fine": {
          resolved: "https://registry.npmjs.org/fine/-/fine-1.0.0.tgz",
        },
        "node_modules/local/node_modules/fetched": {
          resolved: "git+ssh://git@github.com/someone/fetched.git#abc",
        },
        "node_modules/@scope/unsourced": { version: "1.0.0" },
      },
    };
    assert.deepEqual(notFromTheRegistry(lock), [
      "local from file:../packs/local-1.0.0.tgz",
      "fetched from git+ssh://git@github.com/someone/fetched.git#abc",
      "@scope/unsourced from nowhere",
    ]);
    assert.deepEqual(notFromTheRegistry({}), []);
  });
});
