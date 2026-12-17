/**
 * The system test of the package, on a fresh Ubuntu in a container of
 * LXD: the gate passes in a copy of the repo; the package npm packs
 * installs as the commands of the computer, each of which answers
 * `--help`, whose runners of zizmor and actionlint check a workflow from
 * their pinned releases, whose programs of `bin/end-user/` run in a folder
 * of the user's own, the key manager's messages naming the unlock script
 * the package installed, and which write nothing in their own folder; and
 * it installs as a dependency of another project, every package from
 * npm's registry, with no install script waiting on its review, and its
 * exports import there. In a second fresh container, the version npm's
 * registry gives as `latest` installs by `npm install
 * crypto-price-fetchers` in a new project, as a project that takes it
 * would install it, and works there, each of its commands answering
 * `--help`. npm is the major version CI installs.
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
  run,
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

/** A file crypto-price-filler wrote, of three rows, the second given no price, which backfill fills. */
const CSV_WITH_A_GAP = `"date (UTC)","amount","$usd price","$usd amount","grand total ($usd)"
"2024-01-01 12:00:00","10","100","1000","1000"
"2024-01-02 12:00:00","20","Error","","1000"
"2024-01-03 12:00:00","15","200","3000","4000"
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
      "installs from the archive npm packs as the commands of the computer, each answering --help, whose runners of zizmor and actionlint check a workflow, whose programs of bin/end-user/ run in a folder of the user's own, the key manager's messages naming the unlock script the package installed, and which write nothing in their own folder",
      { timeout: INSTALL_LIMIT_MS },
      async () => {
        const limitMs = INSTALL_LIMIT_MS;
        const user = (command, cwd) =>
          asTheUser(container, command, { cwd, limitMs });
        const failing = (command, cwd) =>
          run("lxc", asUser(container, command, cwd), { limitMs });
        await user(["npm", "install", "--global", guestArchive()]);
        const installed = `${HOME}/.npm-global/lib/node_modules/crypto-price-fetchers`;
        const listing = ["find", installed, "-printf", "%P %s %T@\\n"];
        const before = await user(listing);
        const { bin } = JSON.parse(
          fs.readFileSync(path.join(repoTop(), "package.json"), "utf8"),
        );
        for (const command of Object.keys(bin)) {
          assert.match(await user([command, "--help"]), /^Usage: /, command);
        }
        assert.match(
          await user(["crypto-price-fetchers-api-keys", "--help"]),
          /^Usage: crypto-price-fetchers-api-keys /,
        );
        await user(
          ["run-zizmor", "--min-severity", "high", "."],
          GUEST_WORKFLOWS,
        );
        const workflow = ".github/workflows/check.yml";
        await user(["run-actionlint", workflow], GUEST_WORKFLOWS);
        const work = `${HOME}/work`;
        await user(["mkdir", "-p", work]);
        assert.equal(
          await user(
            ["crypto-price-fetchers", "sea-creature-size", "0.0005"],
            work,
          ),
          "🐬 Dabbing Dolphin\n",
        );
        await user(writingFile(`${work}/filled.csv`, CSV_WITH_A_GAP));
        await user(
          [
            "crypto-price-backfill",
            "--input=filled.csv",
            "--output=backfilled.csv",
            "--backfill-highest",
          ],
          work,
        );
        assert.doesNotMatch(
          await user(["cat", "backfilled.csv"], work),
          /Error/,
        );
        const zone = ["btc", "2026-01-15 14:30:00", "--tz", "XYZ"];
        const refused = await failing(
          ["getPriceOfAnyCryptoAtAnyTime", ...zone],
          work,
        );
        assert.equal(refused.status, 1, refused.output);
        assert.match(refused.output, /Unknown time zone "XYZ"/);
        const unset = await failing(
          ["crypto-price-fetchers-api-keys", "check-password"],
          work,
        );
        assert.equal(unset.status, 1, unset.output);
        assert.ok(
          unset.output.includes(
            `source ${installed}/bin/unlock-api-keys.sh asks for the password`,
          ),
          unset.output,
        );
        const unlock = `source "$(npm root --global)/crypto-price-fetchers/bin/unlock-api-keys.sh"`;
        assert.match(
          await user(["bash", "-c", `${unlock} --help`], work),
          /^Usage: source /,
        );
        const keeping = [
          "bash",
          "-c",
          `${unlock} && crypto-price-fetchers-api-keys check-password`,
        ];
        const kept = await mustRun(
          "Keeping a password with the unlock script the package installed",
          "lxc",
          asUser(container, keeping, work),
          { limitMs, input: "a stand-in password\n" },
        );
        assert.match(
          kept,
          /No api key is saved in \S+ yet; crypto-price-fetchers-api-keys saves them with this password\.\n$/,
        );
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
      "installs the registry's latest version, every package from npm's registry and none with an install script waiting on its review; its exports import, each of its commands answers --help, and its runners of zizmor and actionlint check a workflow",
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
        const { version, bin } = JSON.parse(await user(["cat", manifest]));
        assert.equal(version, latest.trim());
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
        for (const command of Object.keys(bin)) {
          const help = await user([`${bins}/${command}`, "--help"]);
          assert.match(help, /^Usage: /, command);
        }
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
