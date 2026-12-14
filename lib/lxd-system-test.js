/**
 * The steps of a system test of a package in a container of LXD: whether
 * LXD can run one here, and the line a test prints when it cannot; the
 * container's launch and its deletion; a release of Node, with npm of a
 * major version, copied in; the repo's files copied in; and a command run
 * there, as root or as the container's ordinary user.
 * @module lib/lxd-system-test
 *
 * What: a system test installs a package as a person would, on a fresh
 * computer: in a new container of LXD, Canonical's manager of system
 * containers on Linux, launched from Ubuntu's image of 24.04, an LTS
 * release, with nothing installed but what Ubuntu installs. The test
 * copies in a release of Node, npm over the npm it comes with, and the
 * repo's files; runs the gate there, installs the package `npm pack`
 * makes, and runs it; and deletes the container after. LXD runs on Linux
 * alone, for a user it lets run containers, so `lxdUnavailable` says why
 * it cannot run one elsewhere, and `lxdNotice` gives the line a test
 * prints then, before it is skipped.
 *
 * How:
 *
 * - Each program runs in a child process the test waits on without
 *   blocking, so the test runner's time limit can stop a step that hangs,
 *   and each step has a limit of its own, at which its program is killed.
 *   What a program printed, its output and its errors together, is kept
 *   for the message of a step that fails.
 * - The release of Node is nvm's copy on this computer when nvm has
 *   downloaded it, and is otherwise downloaded in the container, from
 *   nodejs.org. Node 26's build for Linux needs libatomic1, a library
 *   Ubuntu's image lacks, so apt installs it first; a command run as root
 *   runs with `DEBIAN_FRONTEND=noninteractive`, so apt asks no question.
 * - The repo's files are those git sees in the working copy: every file
 *   git keeps, and every new one it does not ignore, so neither
 *   `node_modules/` nor an owner's file goes in. They are made a git
 *   repository of their own there, in one commit, since a gate reads the
 *   files git keeps.
 *
 * Fit: this repo's `test/lxd-package.test.js`, and the system test of a
 * project that installs this repo, which imports it as
 * `crypto-price-fetchers/lib/lxd-system-test`. The module reads nothing
 * as it loads.
 */

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The image each container is launched from: Ubuntu 24.04, an LTS release. */
export const IMAGE = "ubuntu:24.04";

/** The container's ordinary user, as Ubuntu's image makes it. */
export const GUEST_USER = Object.freeze({ id: "1000", home: "/home/ubuntu" });

/** The folder of the container that Node is unpacked into. */
export const GUEST_NODE = "/opt/node";

/** nodejs.org's list of every release of Node, the newest first. */
const NODE_RELEASES = "https://nodejs.org/dist/index.json";

/** npm's registry, from which every package but the one tested comes. */
const REGISTRY = "https://registry.npmjs.org/";

/**
 * How long `lxc info` may take, in milliseconds, before LXD is taken as
 * unable to run a container: a test file asks as it loads, where the test
 * runner's time limit does not reach, so a daemon that hangs would hold
 * the file.
 */
export const LXC_INFO_LIMIT_MS = 30_000;

/**
 * The first line of a program's message.
 *
 * @param {string} text - What it printed
 * @returns {string} The line
 */
function firstLine(text) {
  return text.trim().split("\n")[0];
}

/**
 * Why LXD cannot run a container on this computer.
 *
 * @param {string} [platform] - Node's name of the system: the process's, unless a test gives another
 * @param {function(string, string[], Object): {status: ?number, stderr: string, error?: Error}} [runSync] - Runs a program and waits for it: Node's spawnSync, unless a test gives another
 * @returns {?string} Why not, in a sentence, or null when LXD can
 */
export function lxdUnavailable(
  platform = process.platform,
  runSync = spawnSync,
) {
  if (platform !== "linux") {
    return `LXD runs on Linux alone, and this computer runs ${platform}.`;
  }
  const info = runSync("lxc", ["info"], {
    encoding: "utf8",
    timeout: LXC_INFO_LIMIT_MS,
  });
  if (info.error?.code === "ETIMEDOUT") {
    return `lxc info gave no answer within ${LXC_INFO_LIMIT_MS / 1000} seconds, so LXD cannot run a container now.`;
  }
  if (info.error !== undefined) {
    return "lxc, LXD's command line, is not installed.";
  }
  if (info.status !== 0) {
    return `lxc info fails, so LXD is not set up or this user may not use it: ${firstLine(info.stderr)}`;
  }
  return null;
}

/**
 * The line a system test prints when it does not run.
 *
 * @param {string} test - The test, as the line names it, such as "The LXD test of the package"
 * @param {string} reason - Why LXD cannot run a container here (`lxdUnavailable`)
 * @returns {string} The line
 */
export function lxdNotice(test, reason) {
  return `${test} does not run on this computer: ${reason} It runs on Linux, with LXD installed and set up (lxd init), for a user LXD lets run containers, such as one in the group lxd.`;
}

/**
 * Runs a program, without blocking, and gives its exit code and what it
 * printed.
 *
 * @param {string} program - The program
 * @param {string[]} args - Its arguments
 * @param {{limitMs: number, input?: Buffer, cwd?: string}} options - How long it may take before it is killed, what it reads, and the folder it runs in
 * @returns {Promise<{status: ?number, output: string, stdout: string}>} Its exit code, null when it could not start or was killed at the limit; its output and errors, as it printed them; and its output alone
 */
export function run(program, args, { limitMs, input, cwd }) {
  return new Promise((resolve) => {
    const child = spawn(program, args, {
      cwd,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    let output = "";
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => child.kill("SIGKILL"), limitMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ status: null, output: `${output}${error.message}\n`, stdout });
    });
    child.on("close", (status) => {
      clearTimeout(timer);
      resolve({ status, output, stdout });
    });
    if (input !== undefined) child.stdin.end(input);
  });
}

/**
 * The last lines a program printed, for a failed step's message.
 *
 * @param {string} output - What it printed
 * @returns {string} Its last 60 lines
 */
export function lastLines(output) {
  return output.trimEnd().split("\n").slice(-60).join("\n");
}

/**
 * Runs a program, and throws when it fails.
 *
 * @param {string} step - What the step does, for its message
 * @param {string} program - The program
 * @param {string[]} args - Its arguments
 * @param {{limitMs: number, input?: Buffer, cwd?: string}} options - As `run` takes them
 * @returns {Promise<string>} What it printed as its output, without its errors
 * @throws {Error} When it ends with an exit code other than 0, naming the step and what the program printed last, its errors among it
 */
export async function mustRun(step, program, args, options) {
  const { status, output, stdout } = await run(program, args, options);
  if (status !== 0) {
    throw new Error(
      `${step} failed with exit code ${status}:\n${lastLines(output)}`,
    );
  }
  return stdout;
}

/**
 * The arguments of `lxc` that run a command in a container as root, with
 * Node first on the path.
 *
 * @param {string} name - The container
 * @param {string[]} command - The command and its arguments
 * @returns {string[]} The arguments
 */
export function asRoot(name, command) {
  return [
    "exec",
    name,
    "--env",
    `PATH=${GUEST_NODE}/bin:/usr/local/bin:/usr/bin:/bin`,
    "--env",
    "DEBIAN_FRONTEND=noninteractive",
    "--",
    ...command,
  ];
}

/**
 * The arguments of `lxc` that run a command in a container as its
 * ordinary user, in a folder, with Node first on the path and the folder
 * of the user's global installs after it, where npm's global prefix puts
 * them.
 *
 * @param {string} name - The container
 * @param {string[]} command - The command and its arguments
 * @param {string} cwd - The folder it runs in
 * @returns {string[]} The arguments
 */
export function asUser(name, command, cwd) {
  const { id, home } = GUEST_USER;
  return [
    "exec",
    name,
    "--user",
    id,
    "--group",
    id,
    "--cwd",
    cwd,
    "--env",
    `HOME=${home}`,
    "--env",
    `PATH=${GUEST_NODE}/bin:${home}/.npm-global/bin:/usr/local/bin:/usr/bin:/bin`,
    "--env",
    `NPM_CONFIG_PREFIX=${home}/.npm-global`,
    "--",
    ...command,
  ];
}

/**
 * The command that writes a file in a container, with the folders it
 * lies in, as Node writes it.
 *
 * @param {string} file - The file's path in the container
 * @param {string} text - What it is to hold
 * @returns {string[]} The command
 */
export function writingFile(file, text) {
  const folder = JSON.stringify(path.posix.dirname(file));
  return [
    "node",
    "--eval",
    `const fs = require("node:fs"); fs.mkdirSync(${folder}, { recursive: true }); fs.writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(text)});`,
  ];
}

/**
 * Launches a container from the image, and waits until it has booted.
 *
 * @param {string} name - The container's name
 * @param {number} limitMs - How long each of the two steps may take
 * @returns {Promise<void>}
 */
export async function launch(name, limitMs) {
  await mustRun("Launching the container", "lxc", ["launch", IMAGE, name], {
    limitMs,
  });
  await mustRun(
    "Waiting for the container to boot",
    "lxc",
    asRoot(name, ["cloud-init", "status", "--wait"]),
    { limitMs },
  );
}

/**
 * Deletes a container, stopping it first.
 *
 * @param {string} name - The container
 * @returns {Promise<{status: ?number, output: string, stdout: string}>} What `lxc delete` gave
 */
export function remove(name) {
  return run("lxc", ["delete", "--force", name], { limitMs: 120_000 });
}

/**
 * The newest release of a major version of Node, from nodejs.org.
 *
 * @param {string} major - The major version, such as "26"
 * @param {function(string): Promise<Response>} [fetch] - Asks nodejs.org: Node's fetch, unless a test gives another
 * @returns {Promise<string>} The release, such as "v26.15.0"
 * @throws {Error} When nodejs.org does not answer, or lists no such release
 */
export async function newestNode(major, fetch = globalThis.fetch) {
  const response = await fetch(NODE_RELEASES);
  if (!response.ok) {
    throw new Error(`${NODE_RELEASES} answered ${response.status}.`);
  }
  const release = (await response.json()).find(({ version }) =>
    version.startsWith(`v${major}.`),
  );
  if (release === undefined) {
    throw new Error(`${NODE_RELEASES} lists no release of Node ${major}.`);
  }
  return release.version;
}

/**
 * The major version of npm a repo's CI installs, as `NPM_VERSION` in its
 * `.github/workflows/ci.yml` names it.
 *
 * @param {string} repoTop - The repo's top folder
 * @returns {string} The major version, such as "12"
 * @throws {Error} When `ci.yml` names none
 */
export function npmMajorOf(repoTop) {
  const file = path.join(repoTop, ".github", "workflows", "ci.yml");
  const named = /^\s+NPM_VERSION: "(\d+)"$/m.exec(
    fs.readFileSync(file, "utf8"),
  );
  if (named === null) throw new Error(`${file} names no NPM_VERSION.`);
  return named[1];
}

/**
 * Installs a release of Node in a container, in `GUEST_NODE`, with npm of
 * a major version over the npm it comes with, after libatomic1, which
 * Node 26's build for Linux needs and Ubuntu's image lacks.
 *
 * @param {string} name - The container
 * @param {{version: string, npmMajor: string, limitMs: number}} options - The release, such as "v26.15.0", npm's major version, and how long each step may take
 * @returns {Promise<void>}
 */
export async function installNode(name, { version, npmMajor, limitMs }) {
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const folder = `node-${version}-linux-${arch}`;
  const tarball = `${folder}.tar.xz`;
  const kept = path.join(
    os.homedir(),
    ".nvm",
    ".cache",
    "bin",
    folder,
    tarball,
  );
  const options = { limitMs };
  if (fs.existsSync(kept)) {
    const args = ["file", "push", kept, `${name}/tmp/${tarball}`];
    await mustRun("Copying Node into the container", "lxc", args, options);
  } else {
    const url = `https://nodejs.org/dist/${version}/${tarball}`;
    const download = ["curl", "-fsSL", "-o", `/tmp/${tarball}`, url];
    const args = asRoot(name, download);
    await mustRun("Downloading Node in the container", "lxc", args, options);
  }
  const unpack = ["tar", "-xJf", `/tmp/${tarball}`, "-C", GUEST_NODE];
  const npm = ["npm", "install", "--global", `npm@${npmMajor}`];
  const steps = [
    ["Reading Ubuntu's list of packages", ["apt-get", "update", "-qq"]],
    [
      "Installing libatomic1",
      ["apt-get", "install", "-y", "-qq", "libatomic1"],
    ],
    ["Making Node's folder", ["mkdir", "-p", GUEST_NODE]],
    ["Unpacking Node", [...unpack, "--strip-components=1"]],
    [`Installing npm ${npmMajor}`, npm],
  ];
  for (const [step, command] of steps) {
    await mustRun(step, "lxc", asRoot(name, command), options);
  }
}

/**
 * The files git sees in a working copy: every file it keeps that is
 * there, and every new one it does not ignore.
 *
 * @param {string} repoTop - The repo's top folder
 * @returns {string[]} Their paths, from the top folder
 */
function filesGitSees(repoTop) {
  const listed = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: repoTop },
  ).stdout.toString("utf8");
  return listed
    .split("\0")
    .filter((file) => file !== "" && fs.existsSync(path.join(repoTop, file)));
}

/**
 * Copies the repo's files into a new folder of the container's user, as
 * git sees them in the working copy, and makes the folder a git
 * repository of its own, with the files in one commit.
 *
 * @param {string} name - The container
 * @param {{repoTop: string, guestFolder: string, limitMs: number}} options - The repo's top folder here, the folder it is copied to there, and how long each step may take
 * @returns {Promise<void>}
 */
export async function copyRepo(name, { repoTop, guestFolder, limitMs }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "lxd-system-test-"));
  const archive = path.join(work, "repo.tar.gz");
  try {
    const input = Buffer.from(filesGitSees(repoTop).join("\0"));
    const tar = ["--null", "-T", "-", "-czf", archive];
    await mustRun("Packing the repo's files", "tar", tar, {
      limitMs,
      input,
      cwd: repoTop,
    });
    const push = ["file", "push", archive, `${name}/tmp/repo.tar.gz`];
    await mustRun("Copying the repo's files in", "lxc", push, { limitMs });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const unpack = ["tar", "-xzf", "/tmp/repo.tar.gz", "-C", guestFolder];
  const identity = [
    "-c",
    "user.name=system test",
    "-c",
    "user.email=test@localhost",
  ];
  const steps = [
    ["Making the repo's folder", ["mkdir", "-p", guestFolder], GUEST_USER.home],
    ["Unpacking the repo's files", unpack, guestFolder],
    ["Making the folder a git repository", ["git", "init", "-q"], guestFolder],
    ["Adding the files to it", ["git", "add", "-A"], guestFolder],
    [
      "Committing them",
      ["git", ...identity, "commit", "-q", "-m", "The repo's files"],
      guestFolder,
    ],
  ];
  for (const [step, command, cwd] of steps) {
    await mustRun(step, "lxc", asUser(name, command, cwd), { limitMs });
  }
}

/**
 * The packages a lockfile holds whose source is not npm's registry, each
 * with its source. npm records each package's source as `resolved` in
 * `package-lock.json`, and nowhere else: npm 12's `npm ls --json`
 * gives none.
 *
 * @param {{packages?: Object<string, {resolved?: string}>}} lock - The lockfile, as `JSON.parse` reads it
 * @returns {string[]} Each such package, as its name, "from", and its source, or "from nowhere" when the lockfile gives none
 */
export function notFromTheRegistry(lock) {
  return Object.entries(lock.packages ?? {})
    .filter(([where, entry]) => {
      return where !== "" && !(entry.resolved ?? "").startsWith(REGISTRY);
    })
    .map(([where, entry]) => {
      const name = where.replace(/^.*node_modules\//, "");
      return `${name} from ${entry.resolved ?? "nowhere"}`;
    });
}
