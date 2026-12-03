/**
 * A project's api keys: the services its settings name, the file the keys
 * are kept in, and the call a program makes to open the ones it uses.
 * @module api-key-store/project-keys
 *
 * What:
 *
 * - `readNeededKeys` reads the services a project's programs use, its
 *   `apiKeys`, such as `{ "apiKeys": ["coingecko", "dextools"] }`, from its
 *   top folder's settings, with the shared reader of settings files
 *   (`lib/settings-file.js`): the shipped defaults, `config-example.json`,
 *   which git keeps and which must hold `apiKeys`, with the owner's
 *   `config.json`, which git ignores, laid over them when it is there, or
 *   the file the environment variable `PROJECT_CONFIG_FILE_PATH` names in
 *   its place, as a test names one of its own (`projectConfigFileFor`). The
 *   owner's file may hold `apiKeys` and the other keys the shipped
 *   defaults hold, which are the project's own, and no other key, so a
 *   misspelled `apiKeys` is refused rather than passed over. It finds each
 *   service among those known (`services.js`). The manager asks for these
 *   keys.
 * - `keyFileFor` names the project's key file: `api-keys.json` in its top
 *   folder, which its `.gitignore` names, or the file the environment
 *   variable `API_KEYS_FILE_PATH` names, as a test names a file of its own.
 * - `unlockProjectKeys` opens the keys a program uses (`unlockApiKeys`),
 *   once it has checked that `apiKeys` lists each, so that the manager
 *   offers every key a program asks for, and gives them with the services'
 *   order of priority, which it keeps for the run (`key-holder.js`).
 * - `projectPriority` gives that order: the one the owner ranked the
 *   services in, saved in the key file, when it ranks exactly the services
 *   `apiKeys` lists; else the order `apiKeys` lists them in. Where more
 *   than one service can do one job, a program asks them in it.
 *
 * Fit: a project's programs call `unlockProjectKeys`; its
 * `bin/end-user/manage-api-keys.js` runs the manager (`key-manager.js`),
 * which reads the same settings.
 */

import path from "node:path";
import {
  laySettings,
  readOwnSettings,
  readShippedSettings,
} from "../lib/settings-file.js";
import { savedPriority } from "./key-file.js";
import { setApiKeyPriority } from "./key-holder.js";
import { unlockApiKeys } from "./key-prompts.js";
import { SERVICES, serviceNamed } from "./services.js";

/** The file, in a project's top folder, of its shipped settings, which lists the services it uses. */
export const PROJECT_SHIPPED_FILE = "config-example.json";

/** The file, in a project's top folder, of the owner's settings, laid over the shipped ones, which git ignores. */
export const PROJECT_CONFIG_FILE = "config.json";

/** The key file, in a project's top folder. */
export const KEY_FILE = "api-keys.json";

/**
 * Names a project's key file.
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object<string, string>} [env=process.env] - The environment
 * @returns {string} `API_KEYS_FILE_PATH` when it names a file, else `api-keys.json` in the top folder
 */
export function keyFileFor(projectTop, env = process.env) {
  const named = env.API_KEYS_FILE_PATH;
  return typeof named === "string" && named !== ""
    ? named
    : path.join(projectTop, KEY_FILE);
}

/**
 * Names a project's settings file of the owner's, laid over its shipped
 * defaults.
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object<string, string>} [env=process.env] - The environment
 * @returns {string} `PROJECT_CONFIG_FILE_PATH` when it names a file, else `config.json` in the top folder
 */
export function projectConfigFileFor(projectTop, env = process.env) {
  const named = env.PROJECT_CONFIG_FILE_PATH;
  return typeof named === "string" && named !== ""
    ? named
    : path.join(projectTop, PROJECT_CONFIG_FILE);
}

/**
 * The JSON Schema of `apiKeys`: a list of the services the key store
 * knows, each once.
 *
 * @param {Object<string, import('./services.js').Service>} services - The services known
 * @returns {Object} The schema
 */
function apiKeysKind(services) {
  const names = Object.keys(services);
  return {
    type: "array",
    uniqueItems: true,
    items: {
      enum: names,
      description: `a service the key store knows: ${names.join(", ")}`,
    },
    description: "a list of the services the project's programs use, each once",
  };
}

/**
 * The JSON Schema of a project's shipped defaults as the key store reads
 * them: `apiKeys`, which the shared reader requires of them
 * (`readShippedSettings`). Their other keys are the project's, which its
 * own schemas hold, so this one names none of them and refuses none.
 *
 * @param {Object<string, import('./services.js').Service>} services - The services known
 * @returns {Object} The schema
 */
function shippedKeysSchema(services) {
  return { type: "object", properties: { apiKeys: apiKeysKind(services) } };
}

/**
 * The JSON Schema of the owner's `config.json` as the key store reads it:
 * `apiKeys`, and the other keys the shipped defaults hold, which the
 * project's own schemas hold, and no other key, so a misspelled one, such
 * as `apikeys`, is refused.
 *
 * @param {Object<string, import('./services.js').Service>} services - The services known
 * @param {Object<string, *>} shipped - The shipped defaults, as read
 * @returns {Object} The schema
 */
function ownKeysSchema(services, shipped) {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      ...Object.fromEntries(Object.keys(shipped).map((key) => [key, true])),
      apiKeys: apiKeysKind(services),
    },
  };
}

/**
 * Reads the services a project lists under `apiKeys`: the shipped
 * defaults' list, or the list of the owner's `config.json` in its place,
 * once the shipped defaults hold to `shippedKeysSchema` and the owner's
 * file to `ownKeysSchema` (`lib/settings-file.js`).
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object<string, import('./services.js').Service>} [services=SERVICES] - The services known
 * @param {Object<string, string>} [env=process.env] - The environment, for `PROJECT_CONFIG_FILE_PATH` (`projectConfigFileFor`)
 * @returns {Array<import('./services.js').Service>} The services, in the order listed
 * @throws {Error} When the shipped defaults are missing or hold no `apiKeys`, a file cannot be read or is not JSON, an `apiKeys` is not a list of known services, each once, or the owner's file holds a key the shipped defaults do not, every problem listed
 */
export function readNeededKeys(
  projectTop,
  services = SERVICES,
  env = process.env,
) {
  const files = {
    shippedFile: path.join(projectTop, PROJECT_SHIPPED_FILE),
    ownFile: projectConfigFileFor(projectTop, env),
  };
  const shipped = readShippedSettings({
    ...files,
    schema: shippedKeysSchema(services),
  });
  const own = readOwnSettings({
    ...files,
    schema: ownKeysSchema(services, shipped),
  });
  return laySettings(shipped, own).apiKeys.map((name) =>
    serviceNamed(name, services),
  );
}

/**
 * The order of priority of the services a project lists: the one saved in
 * its key file, when it ranks exactly those services, each once; else the
 * order they are listed in.
 *
 * @param {Array<string>} listed - The services `apiKeys` lists, in its order
 * @param {string} file - The key file (`keyFileFor`)
 * @returns {{services: Array<string>, saved: boolean}} The services, highest priority first, and whether that order is the one saved
 * @throws {Error} When the key file cannot be read (`key-file.js`)
 */
function priorityOf(listed, file) {
  const saved = savedPriority(file);
  const ranksListed =
    saved !== null &&
    saved.length === listed.length &&
    listed.every((name) => saved.includes(name));
  return ranksListed
    ? { services: saved, saved: true }
    : { services: [...listed], saved: false };
}

/**
 * Gives a project's order of priority: the order the owner ranked the
 * services its `apiKeys` lists in, saved in its key file
 * (`npm run api-keys -- rank`), when it ranks exactly those services; else
 * the order `apiKeys` lists them in.
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object} [options] - What a test replaces
 * @param {Object<string, string>} [options.env=process.env] - The environment, for `API_KEYS_FILE_PATH` and `PROJECT_CONFIG_FILE_PATH`
 * @param {Object<string, import('./services.js').Service>} [options.known=SERVICES] - The services known
 * @returns {{services: Array<string>, saved: boolean}} The services' names, highest priority first, and whether that order is the one the owner saved
 * @throws {Error} When a settings file or the key file cannot be read, or breaks its schema
 */
export function projectPriority(projectTop, options = {}) {
  const env = options.env ?? process.env;
  const listed = readNeededKeys(projectTop, options.known ?? SERVICES, env).map(
    (service) => service.service,
  );
  return priorityOf(listed, keyFileFor(projectTop, env));
}

/**
 * Opens the keys saved for the services a program uses, once its
 * project's `apiKeys` is found to list each.
 *
 * @param {Object} options - The project, the services, and what a test replaces
 * @param {string} options.projectTop - The project's top folder
 * @param {string[]} options.services - The services the program uses, as `apiKeys` names them
 * @param {Object<string, string>} [options.env=process.env] - The environment, for `API_KEYS_PASSWORD`, `API_KEYS_FILE_PATH` and `PROJECT_CONFIG_FILE_PATH`
 * @param {function(string): Promise<string>} [options.ask] - Answers the password prompt, in place of the terminal
 * @param {function(string): void} [options.say] - Prints a line, in place of stderr
 * @param {import('./services.js').CheckOptions} [options.checkOptions] - What the services' checks are handed, such as a test's fetch
 * @param {Object<string, import('./services.js').Service>} [options.known=SERVICES] - The services known
 * @returns {Promise<Object<string, *>>} Each service's key, or null when none is saved; beside the key of a service whose keys come in types, its type (`unlockApiKeys`); and `priority`, the names of the services `apiKeys` lists, highest priority first (`projectPriority`), which it keeps for the run (`setApiKeyPriority`)
 * @throws {Error} When `apiKeys` does not list a service the program uses; with `keyRefused` set, when the keys cannot be opened or a service refuses its key
 */
export async function unlockProjectKeys(options) {
  const known = options.known ?? SERVICES;
  const env = options.env ?? process.env;
  const listed = readNeededKeys(options.projectTop, known, env).map(
    (service) => service.service,
  );
  const unlisted = options.services.filter((name) => !listed.includes(name));
  if (unlisted.length > 0) {
    throw new Error(
      `The project's apiKeys, in ${path.join(options.projectTop, PROJECT_SHIPPED_FILE)} or ${projectConfigFileFor(options.projectTop, env)}, does not list ${unlisted.join(", ")}, which a program uses`,
    );
  }
  const file = keyFileFor(options.projectTop, env);
  const keys = await unlockApiKeys(
    {
      file,
      env,
      ask: options.ask,
      say: options.say ?? ((line) => console.error(line)),
      checkOptions: options.checkOptions,
    },
    options.services.map((name) => serviceNamed(name, known)),
  );
  const { services: priority } = priorityOf(listed, file);
  setApiKeyPriority(priority);
  return { ...keys, priority };
}
