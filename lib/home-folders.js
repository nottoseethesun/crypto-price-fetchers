/**
 * The folder in the user's home that keeps a project's files of the
 * user's: its settings, and the key store's keys.
 * @module lib/home-folders
 *
 * What: a project's programs run from a clone of its repo, or from the
 * folder npm installs its package in, which npm empties and fills again at
 * each update. The files that are the user's, such as a `config.json` or
 * the key store's `api-keys.json`, are kept apart from either, in a
 * folder of the project's name in the user's home, which every update
 * keeps. As the XDG Base Directory Specification, which most command-line
 * tools on Linux and macOS follow, sets out, that folder is in the one the
 * variable `XDG_CONFIG_HOME` names, or in `~/.config` when the variable is
 * unset, empty or not an absolute path.
 *
 * How: `settingsFolder` reads the environment and the home folder when it
 * is called, so a test hands it its own. It makes no folder: the code
 * that writes a file there makes it.
 *
 * Fit: a project that installs this repo names its folder with it, reads
 * its tools' `config.json` there with the shared reader of settings files
 * (`lib/settings-file.js`), and hands it to the key store as the
 * project's own folder (`api-key-store/`).
 */

import os from "node:os";
import path from "node:path";

/**
 * The folder of a project's settings in the user's home.
 *
 * @param {string} project - The project's name, which is the folder's: one folder's name, not "." or ".."
 * @param {Object<string, string|undefined>} [environment=process.env] - The variables to read: the process's, unless a test gives others
 * @param {string} [home=os.homedir()] - The user's home folder: Node's, unless a test gives another
 * @returns {string} The folder of the project's name in the one `XDG_CONFIG_HOME` names, or in `~/.config`
 * @throws {Error} When the project's name is not one folder's name
 */
export function settingsFolder(
  project,
  environment = process.env,
  home = os.homedir(),
) {
  if (
    typeof project !== "string" ||
    project === "" ||
    project === "." ||
    project === ".." ||
    project !== path.basename(project)
  ) {
    throw new Error(
      `A project's folder in the home folder is named for the project, one folder's name, not ${JSON.stringify(project)}`,
    );
  }
  const named = environment.XDG_CONFIG_HOME;
  const base =
    typeof named === "string" && path.isAbsolute(named)
      ? named
      : path.join(home, ".config");
  return path.join(base, project);
}
