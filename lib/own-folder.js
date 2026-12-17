/**
 * The folder of the user's own files of crypto-price-fetchers' programs,
 * and each file in it.
 * @module lib/own-folder
 *
 * What: the programs of this repo read a user's settings and keys from
 * `crypto-price-fetchers/` in the folder `XDG_CONFIG_HOME` names, or in
 * `~/.config` (`settingsFolder`, `home-folders.js`), for a clone and an
 * installed package alike, never from the repo's or the package's
 * folders. A file there has the path, from that folder, that its
 * `config-example.json` has from the repo's top folder: the key store's
 * `config.json` and `api-keys.json` at its top, and each tool's
 * `config.json` in the tool's folder.
 *
 * How: each path is worked out when it is asked for, from the environment
 * then, never at load.
 *
 * Fit: the start files in `bin/end-user/`, the tools' readers of their
 * settings and the key store's callers in this repo.
 */

import path from "node:path";
import { settingsFolder } from "./home-folders.js";

/** The folder's name, the project's. */
const PROJECT = "crypto-price-fetchers";

/**
 * The command npm links to the project's key manager,
 * `bin/end-user/manage-api-keys.js`, as the `bin` of package.json names
 * it, which the key store's messages and the programs' helps name when
 * the project runs from the folder npm installed it in (`keyCommands`).
 */
export const KEY_MANAGER_COMMAND = "crypto-price-fetchers-api-keys";

/**
 * The folder of the user's own files.
 *
 * @param {Object<string, string|undefined>} [env=process.env] - The variables to read
 * @returns {string} The folder
 */
export function ownFolder(env = process.env) {
  return settingsFolder(PROJECT, env);
}

/**
 * A file in the folder of the user's own files.
 *
 * @param {string} file - The file's path from that folder, as its example's from the repo's top folder, such as `crypto-price-fetchers/config.json`
 * @param {Object<string, string|undefined>} [env=process.env] - The variables to read
 * @returns {string} The file's full path
 */
export function ownFolderFile(file, env = process.env) {
  return path.join(ownFolder(env), file);
}
