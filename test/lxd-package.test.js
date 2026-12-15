/**
 * The system test of the package, on a fresh Ubuntu in a container of
 * LXD: the gate passes in a copy of the repo; the package npm packs
 * installs as the commands of the computer, whose runners of zizmor and
 * actionlint check a workflow from their pinned releases, and which write
 * nothing in their own folder; and it installs as a dependency of another
 * project, every package from npm's registry, with no install script
 * waiting on its review, and its exports import there. In a second fresh
 * container, the version npm's registry gives as `latest` installs by
 * `npm install crypto-price-fetchers` in a new project, as a project that
 * takes it would install it, and works there. npm is the major version CI
 * installs.
 * @module test/lxd-package.test
 *
 * The steps are those of lib/lxd-system-test.js. LXD runs on Linux alone,
 * for a user it lets run containers. Where it cannot run one, as on macOS,
 * on Windows, on CI's computers and in the container's own copy of the
 * repo, the test prints a line that says so and why, and is skipped.
 * Where it runs, it takes what a fresh install takes from outside the
 * computer: Ubuntu's image, Node from nodejs.org unless nvm has
 * downloaded it, the packages from npm's registry, and what the gate
 * downloads. So it is the one test that asks the outside world, and the
 * one test whose limits are longer than the minute every other test has,
 * which it gives its own hook and tests.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GUEST_USER,
  asUser,
  copyRepo,
  installNode,
  launch,
  lxdNotice,
  lxdUnavailable,
  mustRun,
  newestNode,
  notFromTheRegistry,
  npmMajorOf,
  remove,
  writingFile,
} from "../lib/lxd-system-test.js";

/** How long each step of setting the container up may take. */
const SET_UP_LIMIT_MS = 15 * 60_000;

/** How long the gate may take in the container, and `npm ci` before it. */
const GATE_LIMIT_MS = 40 * 60_000;

/** How long an install of the package may take, with the runs of its commands after it. */
const INSTALL_LIMIT_MS = 15 * 60_000;

/** How long deleting the container may take. */
const REMOVE_LIMIT_MS = 2 * 60_000;

/** The container's user's home. */
const HOME = GUEST_USER.home;

/** The copy of the repo in the container. */
const GUEST_REPO = `${HOME}/crypto-price-fetchers`;

/** The folder of the container that the package's archive is packed into. */
const GUEST_PACKS = `${HOME}/packs`;

/** A project of the container's user with one workflow, for the runners of zizmor and actionlint. */
const GUEST_WORKFLOWS = `${HOME}/workflows`;

/** A workflow with no finding of zizmor's and no mistake of actionlint's. */
const CLEAN_WORKFLOW = `name: check
on: push
permissions: {}
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - run: echo checked
`;

/**
 * The repo's top folder here.
 *
 * @returns {string} Its path
 */
function repoTop() {
  return path.resolve(import.meta.dirname, "..");
}

/**
 * The archive `npm pack` makes of the package, in the container.
 *
 * @returns {string} Its path
 */
function guestArchive() {
  const { name, version } = JSON.parse(
    fs.readFileSync(path.join(repoTop(), "package.json"), "utf8"),
  );
  return `${GUEST_PACKS}/${name}-${version}.tgz`;
}

/**
 * Runs a command in the container as its user, and throws when it fails.
 *
 * @param {string} container - The container
 * @param {string[]} command - The command and its arguments
 * @param {{cwd?: string, limitMs: number}} options - The folder it runs in, the user's home unless named, and how long it may take
 * @returns {Promise<string>} What it printed as its output
 */
function asTheUser(container, command, { cwd = HOME, limitMs }) {
  return mustRun(command.join(" "), "lxc", asUser(container, command, cwd), {
    limitMs,
  });
}

/** Why LXD cannot run a container here, or null when it can. */
const UNAVAILABLE = lxdUnavailable();

if (UNAVAILABLE !== null) {
  console.log(
    lxdNotice("The LXD test of crypto-price-fetchers' package", UNAVAILABLE),
  );
}

describe(
  "the package, on a fresh Ubuntu in a container of LXD",
  {
    skip: UNAVAILABLE ?? false,
  },
  () => {
    const container = `crypto-price-fetchers-test-${process.pid}`;

    before(
      async () => {
        const limitMs = SET_UP_LIMIT_MS;
        const user = (command, cwd) =>
          asTheUser(container, command, { cwd, limitMs });
        await launch(container, limitMs);
        const version = await newestNode(process.versions.node.split(".")[0]);
        const npmMajor = npmMajorOf(repoTop());
        await installNode(container, { version, npmMajor, limitMs });
        const guestFolder = GUEST_REPO;
        await copyRepo(container, { repoTop: repoTop(), guestFolder, limitMs });
        await user(["mkdir", "-p", GUEST_PACKS]);
        const pack = [
          "npm",
          "pack",
          "--ignore-scripts",
          "--pack-destination",
          GUEST_PACKS,
        ];
        await user(pack, GUEST_REPO);
        const workflow = `${GUEST_WORKFLOWS}/.github/workflows/check.yml`;
        await user(writingFile(workflow, CLEAN_WORKFLOW));
      },
      { timeout: 4 * SET_UP_LIMIT_MS },
    );

    after(() => remove(container), { timeout: REMOVE_LIMIT_MS });

    it(
      "passes the gate, npm run check, in a copy of the repo, after npm ci",
      { timeout: GATE_LIMIT_MS },
      async () => {
        const options = { cwd: GUEST_REPO, limitMs: GATE_LIMIT_MS };
        await asTheUser(container, ["npm", "ci"], options);
        await asTheUser(container, ["npm", "run", "check"], options);
      },
    );

    it(
      "installs from the archive npm packs as the commands of the computer, whose runners of zizmor and actionlint check a workflow, and which write nothing in their own folder",
      { timeout: INSTALL_LIMIT_MS },
      async () => {
        const limitMs = INSTALL_LIMIT_MS;
        const user = (command, cwd) =>
          asTheUser(container, command, { cwd, limitMs });
        await user(["npm", "install", "--global", guestArchive()]);
        const installed = `${HOME}/.npm-global/lib/node_modules/crypto-price-fetchers`;
        const listing = ["find", installed, "-printf", "%P %s %T@\\n"];
        const before = await user(listing);
        for (const bin of [
          "summ-csv",
          "github-project-deps",
          "run-actionlint",
          "run-zizmor",
        ]) {
          assert.match(await user([bin, "--help"]), /^Usage: /, bin);
        }
        await user(
          ["run-zizmor", "--min-severity", "high", "."],
          GUEST_WORKFLOWS,
        );
        const workflow = ".github/workflows/check.yml";
        await user(["run-actionlint", workflow], GUEST_WORKFLOWS);
        assert.equal(await user(listing), before);
      },
    );

    it(
      "installs as a dependency of another project, every package from npm's registry and none with an install script waiting on its review, and its exports import there",
      { timeout: INSTALL_LIMIT_MS },
      async () => {
        const project = `${HOME}/project`;
        const options = { cwd: project, limitMs: INSTALL_LIMIT_MS };
        const user = (command) => asTheUser(container, command, options);
        await asTheUser(container, ["mkdir", "-p", project], options);
        await user(["npm", "init", "-y"]);
        await user(["npm", "install", guestArchive()]);
        const lock = JSON.parse(await user(["cat", "package-lock.json"]));
        const archived = "crypto-price-fetchers from file:";
        assert.deepEqual(
          notFromTheRegistry(lock).filter(
            (entry) => !entry.startsWith(archived),
          ),
          [],
        );
        assert.match(
          await user(["npm", "install-scripts", "ls"]),
          /No packages with unreviewed install scripts\./,
        );
        const imports = [
          'const { messageOf } = await import("crypto-price-fetchers/lib/message-of");',
          'const { lxdUnavailable } = await import("crypto-price-fetchers/lib/lxd-system-test");',
          'console.log(messageOf(new Error("seen")), typeof lxdUnavailable);',
        ].join(" ");
        const imported = ["node", "--input-type=module", "--eval", imports];
        assert.equal(await user(imported), "seen function\n");
        const help = ["node_modules/.bin/run-zizmor", "--help"];
        assert.match(await user(help), /^Usage: run-zizmor /);
      },
    );
  },
);

describe(
  "the package npm's registry gives, installed by npm install crypto-price-fetchers in a new project, on a fresh Ubuntu in a container of LXD",
  {
    skip: UNAVAILABLE ?? false,
  },
  () => {
    const container = `crypto-price-fetchers-registry-test-${process.pid}`;

    before(
      async () => {
        const limitMs = SET_UP_LIMIT_MS;
        await launch(container, limitMs);
        const version = await newestNode(process.versions.node.split(".")[0]);
        const npmMajor = npmMajorOf(repoTop());
        await installNode(container, { version, npmMajor, limitMs });
        const workflow = `${GUEST_WORKFLOWS}/.github/workflows/check.yml`;
        await asTheUser(container, writingFile(workflow, CLEAN_WORKFLOW), {
          limitMs,
        });
      },
      { timeout: 3 * SET_UP_LIMIT_MS },
    );

    after(() => remove(container), { timeout: REMOVE_LIMIT_MS });

    it(
      "installs the registry's latest version, every package from npm's registry and none with an install script waiting on its review; its exports import, and its runners of zizmor and actionlint check a workflow",
      { timeout: INSTALL_LIMIT_MS },
      async () => {
        const project = `${HOME}/project`;
        const limitMs = INSTALL_LIMIT_MS;
        const user = (command, cwd = project) =>
          asTheUser(container, command, { cwd, limitMs });
        await user(["mkdir", "-p", project], HOME);
        await user(["npm", "init", "-y"]);
        await user(["npm", "install", "crypto-price-fetchers"]);
        const latest = await user([
          "npm",
          "view",
          "crypto-price-fetchers",
          "version",
        ]);
        const manifest = "node_modules/crypto-price-fetchers/package.json";
        const installed = JSON.parse(await user(["cat", manifest])).version;
        assert.equal(installed, latest.trim());
        const lock = JSON.parse(await user(["cat", "package-lock.json"]));
        assert.deepEqual(notFromTheRegistry(lock), []);
        assert.match(
          await user(["npm", "install-scripts", "ls"]),
          /No packages with unreviewed install scripts\./,
        );
        const imports = [
          'const { messageOf } = await import("crypto-price-fetchers/lib/message-of");',
          'const { lxdUnavailable } = await import("crypto-price-fetchers/lib/lxd-system-test");',
          'console.log(messageOf(new Error("seen")), typeof lxdUnavailable);',
        ].join(" ");
        const imported = ["node", "--input-type=module", "--eval", imports];
        assert.equal(await user(imported), "seen function\n");
        const bins = `${project}/node_modules/.bin`;
        await user(
          [`${bins}/run-zizmor`, "--min-severity", "high", "."],
          GUEST_WORKFLOWS,
        );
        const workflow = ".github/workflows/check.yml";
        await user([`${bins}/run-actionlint`, workflow], GUEST_WORKFLOWS);
      },
    );
  },
);
