/**
 * The key manager's help run from a clone of a project whose package
 * names the command npm links to the manager: each help, the top one and
 * each command's, names that command before its examples, which name the
 * clone's command, so a reader of a clone's help learns the command an
 * install from npm gives (`installedHelp`, in
 * `api-key-store/key-manager.js`). A project whose package names no
 * command, and a package npm installed, whose examples name its command,
 * get no such words (`key-manager.test.js`).
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  makeProject,
  runManager,
  standInServices,
  typing,
} from "./helpers/key-manager-runs.js";
import { removeTempFolders } from "./helpers/temp-folders.js";

after(removeTempFolders);

describe("the key manager's help, run from a clone of a project whose package names its command", () => {
  it("names that command in each help, before the examples", async () => {
    const top = makeProject(["alpha", "beta"]);
    const project = {
      projectTop: top,
      command: "some-api-keys",
      known: standInServices(),
    };
    const env = { API_KEYS_FILE_PATH: path.join(top, "api-keys.json") };
    const said =
      "Installed from npm, the command is some-api-keys,\ntyped in any folder in place of npm run api-keys --.\n\nExamples:";
    for (const args of [
      ["--help"],
      ["set", "--help"],
      ["rank", "--help"],
      ["check-password", "--help"],
    ]) {
      const help = await runManager(args, project, { env, ask: typing([]) });
      assert.equal(help.exitCode, 0, args.join(" "));
      assert.ok(
        help.stdout.includes(said),
        `${args.join(" ")}: ${help.stdout}`,
      );
    }
  });
});
