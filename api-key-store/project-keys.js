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
 *   its place, as a test names one of its own (`projectConfigFileFor`).
 *   The owner's file is in the project's top folder, beside the shipped
 *   defaults, unless the project names a folder of its own for the
 *   owner's files (`ownFolder`), such as its folder in the home folder
 *   (`lib/home-folders.js`), which an update of an installed package
 *   keeps. The
 *   owner's file may hold `apiKeys` and the other keys the shipped
 *   defaults hold, which are the project's own, and no other key, so a
 *   misspelled `apiKeys` is refused rather than passed over. It finds each
 *   service among those known (`services.js`). The manager asks for these
 *   keys.
 * - `keyFileFor` names the project's key file: `api-keys.json` in the
 *   folder of the owner's files, its top folder, which its `.gitignore`
 *   names, or its own folder, or the file the environment variable
 *   `API_KEYS_FILE_PATH` names, as a test names a file of its own.
 * - `readPriceServices` reads the price services a project ranks for each
 *   job, its `priceServices`, such as
 *   `{ "current": ["dextools", "dexscreener"], "historical": ["coingecko"] }`,
 *   from the same settings: a list for each job of `price-services.js`,
 *   each service one that can do the job. A project whose settings name no
 *   `priceServices` ranks one list, its `apiKeys`. The owner's file may
 *   hold `priceServices` only when the shipped defaults do, and its lists
 *   replace the shipped ones job by job.
 * - `unlockProjectKeys` opens the keys a program uses (`unlockApiKeys`),
 *   once it has checked that `apiKeys` lists each, so that the manager
 *   offers every key a program asks for, and gives them with the services'
 *   orders of priority, which it keeps for the run (`key-holder.js`).
 * - `projectPriorities` gives those orders, one for each list the project
 *   ranks: each the one the owner ranked the list's services in, saved in
 *   the key file, when it ranks exactly those services; else the order the
 *   settings list them in. A job's saved order ranks them when it holds
 *   each once, whatever else it holds, so an earlier single list, read as
 *   the historical order, ranks the historical services it holds.
 *   `projectPriority` gives the order a program asks for historical values
 *   in. Where more than one service can do one job, a program asks them in
 *   its order.
 *
 * Fit: a project's programs call `unlockProjectKeys`; its
 * `bin/end-user/manage-api-keys.js` runs the manager (`key-manager.js`),
 * which reads the same settings. Both take the project's own folder, and
 * the command npm links to its key manager, which their messages name
 * (`keyCommands`, `key-prompts.js`).
 */

import path from "node:path";
import {
  laySettings,
  readOwnSettings,
  readShippedSettings,
} from "../lib/settings-file.js";
import { savedPriority } from "./key-file.js";
import { setApiKeyPriority } from "./key-holder.js";
import { keyCommands, unlockApiKeys } from "./key-prompts.js";
import { PRICE_JOBS, priceServicesFor } from "./price-services.js";
import { SERVICES, serviceNamed } from "./services.js";

/** The file, in a project's top folder, of its shipped settings, which lists the services it uses. */
export const PROJECT_SHIPPED_FILE = "config-example.json";

/** The file, in the folder of a project's owner's files, of the owner's settings, laid over the shipped ones, which git ignores. */
export const PROJECT_CONFIG_FILE = "config.json";

/** The key file, in the folder of a project's owner's files. */
export const KEY_FILE = "api-keys.json";

/**
 * Names a project's key file.
 *
 * @param {string} folder - The folder of the project's owner's files: its top folder, or its own folder (`ownFolder`)
 * @param {Object<string, string>} [env=process.env] - The environment
 * @returns {string} `API_KEYS_FILE_PATH` when it names a file, else `api-keys.json` in the folder
 */
export function keyFileFor(folder, env = process.env) {
  const named = env.API_KEYS_FILE_PATH;
  return typeof named === "string" && named !== ""
    ? named
    : path.join(folder, KEY_FILE);
}

/**
 * Names a project's settings file of the owner's, laid over its shipped
 * defaults.
 *
 * @param {string} folder - The folder of the project's owner's files: its top folder, or its own folder (`ownFolder`)
 * @param {Object<string, string>} [env=process.env] - The environment
 * @returns {string} `PROJECT_CONFIG_FILE_PATH` when it names a file, else `config.json` in the folder
 */
export function projectConfigFileFor(folder, env = process.env) {
  const named = env.PROJECT_CONFIG_FILE_PATH;
  return typeof named === "string" && named !== ""
    ? named
    : path.join(folder, PROJECT_CONFIG_FILE);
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
 * The JSON Schema of `priceServices`: a list for each job, of the price
 * services that can do it, each once (`price-services.js`).
 *
 * @returns {Object} The schema
 */
function priceServicesKind() {
  return {
    type: "object",
    additionalProperties: false,
    properties: Object.fromEntries(
      PRICE_JOBS.map((job) => {
        const names = priceServicesFor(job);
        return [
          job,
          {
            type: "array",
            uniqueItems: true,
            items: {
              enum: names,
              description: `a service that gives ${job} values: ${names.join(", ")}`,
            },
            description: `the services the project ranks for ${job} values, each once, in their order before the owner ranks them`,
          },
        ];
      }),
    ),
    description: `the services the project ranks for each job: ${PRICE_JOBS.join(", ")}`,
  };
}

/**
 * The JSON Schema of a project's shipped defaults as the key store reads
 * them: `apiKeys`, which the shared reader requires of them
 * (`readShippedSettings`), and `priceServices`, which they may leave out
 * (`optional`, as `readProjectSettings` reads them). Their
 * other keys are the project's, which its own schemas hold, so this one
 * names none of them and refuses none.
 *
 * @param {Object<string, import('./services.js').Service>} services - The services known
 * @returns {Object} The schema
 */
function shippedKeysSchema(services) {
  return {
    type: "object",
    properties: {
      apiKeys: apiKeysKind(services),
      priceServices: priceServicesKind(),
    },
  };
}

/**
 * The JSON Schema of the owner's `config.json` as the key store reads it:
 * `apiKeys`; `priceServices`, when the shipped defaults hold it; and the
 * other keys the shipped defaults hold, which the project's own schemas
 * hold; and no other key, so a misspelled one, such as `apikeys`, is
 * refused.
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
      ...(Object.hasOwn(shipped, "priceServices")
        ? { priceServices: priceServicesKind() }
        : {}),
    },
  };
}

/**
 * Reads the services a project lists under `apiKeys`: the shipped
 * defaults' list, or the list of the owner's `config.json` in its place,
 * once the shipped defaults hold to `shippedKeysSchema` and the owner's
 * file to `ownKeysSchema` (`lib/settings-file.js`).
 *
 * @param {string} projectTop - The project's top folder, which holds its shipped defaults
 * @param {Object<string, import('./services.js').Service>} [services=SERVICES] - The services known
 * @param {Object<string, string>} [env=process.env] - The environment, for `PROJECT_CONFIG_FILE_PATH` (`projectConfigFileFor`)
 * @param {string} [ownFolder=projectTop] - The folder of the owner's `config.json`: the top folder, unless the project keeps its owner's files in a folder of their own
 * @returns {Array<import('./services.js').Service>} The services, in the order listed
 * @throws {Error} When the shipped defaults are missing or hold no `apiKeys`, a file cannot be read or is not JSON, an `apiKeys` is not a list of known services, each once, a `priceServices` breaks its schema, or the owner's file holds a key the shipped defaults do not, every problem listed
 */
export function readNeededKeys(
  projectTop,
  services = SERVICES,
  env = process.env,
  ownFolder = projectTop,
) {
  return readProjectSettings(projectTop, services, env, ownFolder).apiKeys.map(
    (name) => serviceNamed(name, services),
  );
}

/**
 * Reads a project's settings as the key store holds them: the shipped
 * defaults, held to `shippedKeysSchema`, with the owner's file, held to
 * `ownKeysSchema`, laid over them, `priceServices` job by job.
 *
 * @param {string} projectTop - The project's top folder, which holds its shipped defaults
 * @param {Object<string, import('./services.js').Service>} services - The services known
 * @param {Object<string, string>} env - The environment (`projectConfigFileFor`)
 * @param {string} ownFolder - The folder of the owner's `config.json`
 * @returns {Object<string, *>} The settings
 * @throws {Error} As `readNeededKeys` does
 */
function readProjectSettings(projectTop, services, env, ownFolder) {
  const files = {
    shippedFile: path.join(projectTop, PROJECT_SHIPPED_FILE),
    ownFile: projectConfigFileFor(ownFolder, env),
  };
  const shipped = readShippedSettings({
    ...files,
    schema: shippedKeysSchema(services),
    optional: ["priceServices"],
  });
  const own = readOwnSettings({
    ...files,
    schema: ownKeysSchema(services, shipped),
  });
  return laySettings(shipped, own, ["priceServices"]);
}

/**
 * Reads the price services a project ranks for each job, its
 * `priceServices`, from the settings `readNeededKeys` reads.
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object} [options] - What a test replaces
 * @param {Object<string, string>} [options.env=process.env] - The environment, for `PROJECT_CONFIG_FILE_PATH`
 * @param {Object<string, import('./services.js').Service>} [options.known=SERVICES] - The services known
 * @param {string} [options.ownFolder=projectTop] - The folder of the owner's `config.json`, as `readNeededKeys` takes it
 * @returns {?Object<string, Array<string>>} A list of services' names for each job the project ranks; null when its settings name no `priceServices`
 * @throws {Error} As `readNeededKeys` does
 */
export function readPriceServices(projectTop, options = {}) {
  const settings = readProjectSettings(
    projectTop,
    options.known ?? SERVICES,
    options.env ?? process.env,
    options.ownFolder ?? projectTop,
  );
  return settings.priceServices ?? null;
}

/**
 * An order of priority of a list's services: the order saved, when it
 * ranks them; else the order they are listed in. A single list ranks them
 * when it holds exactly them, each once; a job's, when it holds each once,
 * whatever else it holds, which drops out.
 *
 * @param {Array<string>} listed - The list's services, in their order in the settings
 * @param {?Array<string>} saved - The order saved for the list (`savedPriority`), or null
 * @param {boolean} forJob - Whether the list is a job's
 * @returns {{services: Array<string>, saved: boolean}} The services, highest priority first, and whether that order is the one saved
 */
function priorityOf(listed, saved, forJob) {
  const ranked =
    saved === null
      ? null
      : saved.filter((name) => !forJob || listed.includes(name));
  const ranksListed =
    ranked !== null &&
    ranked.length === listed.length &&
    listed.every((name) => ranked.includes(name));
  return ranksListed
    ? { services: ranked, saved: true }
    : { services: [...listed], saved: false };
}

/**
 * Gives a project's orders of priority, one for each list it ranks: with
 * `priceServices`, one for each job it lists services for, in the order of
 * `PRICE_JOBS`; without, one, of the services `apiKeys` lists. Each is the
 * order the owner ranked the list's services in, saved in the key file
 * (`npm run api-keys -- rank`), when it ranks them (`priorityOf`); else the
 * order the settings list them in.
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object} [options] - What a test replaces
 * @param {Object<string, string>} [options.env=process.env] - The environment, for `API_KEYS_FILE_PATH` and `PROJECT_CONFIG_FILE_PATH`
 * @param {Object<string, import('./services.js').Service>} [options.known=SERVICES] - The services known
 * @param {string} [options.ownFolder=projectTop] - The folder of the owner's `config.json` and the key file: the top folder, unless the project keeps its owner's files in a folder of their own
 * @returns {Array<{job: ?string, services: Array<string>, saved: boolean}>} Each list's job, null for the single list, its services' names, highest priority first, and whether that order is the one the owner saved
 * @throws {Error} When a settings file or the key file cannot be read, or breaks its schema
 */
export function projectPriorities(projectTop, options = {}) {
  const env = options.env ?? process.env;
  const ownFolder = options.ownFolder ?? projectTop;
  const settings = readProjectSettings(
    projectTop,
    options.known ?? SERVICES,
    env,
    ownFolder,
  );
  const file = keyFileFor(ownFolder, env);
  const jobs = settings.priceServices;
  if (jobs === undefined) {
    return [
      {
        job: null,
        ...priorityOf(settings.apiKeys, savedPriority(file), false),
      },
    ];
  }
  return PRICE_JOBS.filter((job) => Object.hasOwn(jobs, job)).map((job) => ({
    job,
    ...priorityOf(jobs[job], savedPriority(file, job), true),
  }));
}

/**
 * Gives the order of priority a project's programs ask services for
 * historical values in: the historical list's, or, for a project that
 * ranks one list, that list's (`projectPriorities`).
 *
 * @param {string} projectTop - The project's top folder
 * @param {Object} [options] - What a test replaces, as `projectPriorities` takes it
 * @returns {{services: Array<string>, saved: boolean}} The services' names, highest priority first, and whether that order is the one the owner saved
 * @throws {Error} As `projectPriorities` does
 */
export function projectPriority(projectTop, options = {}) {
  return orderFor(projectPriorities(projectTop, options), "historical");
}

/**
 * The order of a job among a project's orders: the job's, else the single
 * list's, else none.
 *
 * @param {Array<{job: ?string, services: Array<string>, saved: boolean}>} lists - The orders (`projectPriorities`)
 * @param {string} job - The job
 * @returns {{services: Array<string>, saved: boolean}} The order
 */
function orderFor(lists, job) {
  const found =
    lists.find((list) => list.job === job) ??
    lists.find((list) => list.job === null);
  return found === undefined
    ? { services: [], saved: false }
    : { services: found.services, saved: found.saved };
}

/**
 * Opens the keys saved for the services a program uses, once its
 * project's `apiKeys` is found to list each.
 *
 * @param {Object} options - The project, the services, and what a test replaces
 * @param {string} options.projectTop - The project's top folder, which holds its shipped defaults
 * @param {string} [options.ownFolder=options.projectTop] - The folder of the owner's `config.json` and the key file: the top folder, unless the project keeps its owner's files in a folder of their own, such as its folder in the home folder (`lib/home-folders.js`)
 * @param {string} [options.command] - The command npm links to the project's key manager, which the messages name when the project runs from the folder npm installed it in (`keyCommands`)
 * @param {string[]} options.services - The services the program uses, as `apiKeys` names them
 * @param {Object<string, string>} [options.env=process.env] - The environment, for `API_KEYS_PASSWORD`, `API_KEYS_FILE_PATH` and `PROJECT_CONFIG_FILE_PATH`
 * @param {function(string): Promise<string>} [options.ask] - Answers the password prompt, in place of the terminal
 * @param {function(string): void} [options.say] - Prints a line, in place of stderr
 * @param {import('./services.js').CheckOptions} [options.checkOptions] - What the services' checks are handed, such as a test's fetch
 * @param {Object<string, import('./services.js').Service>} [options.known=SERVICES] - The services known
 * @returns {Promise<Object<string, *>>} Each service's key, or null when none is saved; beside the key of a service whose keys come in types, its type (`unlockApiKeys`); `priority`, the names of the services in the order of priority for historical values, highest first, and `currentPriority`, those in the order for current values, each the single list's for a project that ranks one (`projectPriorities`), which it keeps for the run (`setApiKeyPriority`)
 * @throws {Error} When `apiKeys` does not list a service the program uses; with `keyRefused` set, when the keys cannot be opened or a service refuses its key
 */
export async function unlockProjectKeys(options) {
  const known = options.known ?? SERVICES;
  const env = options.env ?? process.env;
  const ownFolder = options.ownFolder ?? options.projectTop;
  const listed = readNeededKeys(options.projectTop, known, env, ownFolder).map(
    (service) => service.service,
  );
  const unlisted = options.services.filter((name) => !listed.includes(name));
  if (unlisted.length > 0) {
    throw new Error(
      `The project's apiKeys, in ${path.join(options.projectTop, PROJECT_SHIPPED_FILE)} or ${projectConfigFileFor(ownFolder, env)}, does not list ${unlisted.join(", ")}, which a program uses`,
    );
  }
  const file = keyFileFor(ownFolder, env);
  const keys = await unlockApiKeys(
    {
      file,
      env,
      ask: options.ask,
      say: options.say ?? ((line) => console.error(line)),
      checkOptions: options.checkOptions,
      commands: keyCommands(options.projectTop, options.command),
    },
    options.services.map((name) => serviceNamed(name, known)),
  );
  const lists = projectPriorities(options.projectTop, {
    env,
    known,
    ownFolder,
  });
  const priority = orderFor(lists, "historical").services;
  const currentPriority = orderFor(lists, "current").services;
  setApiKeyPriority(priority, "historical");
  setApiKeyPriority(currentPriority, "current");
  return { ...keys, priority, currentPriority };
}
