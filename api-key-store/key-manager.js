/**
 * The api key manager, run from a project's top folder:
 * `npm run api-keys`.
 * @module api-key-store/key-manager
 *
 * What:
 *
 * - With no command, it lists the services the project's settings name
 *   under `apiKeys` (`readNeededKeys`), numbered: in their order of
 *   priority, for a project that ranks one list; else in the order
 *   `apiKeys` lists them in. Each has its key "saved" or "not saved", a
 *   saved key of a service whose keys come in types with its type, such
 *   as "saved, a paid plan's key", and it asks for each key not saved;
 *   Enter alone skips one. Then, for each list the project ranks that
 *   holds two services or more and has no order of priority saved that
 *   ranks it, it asks for one (`key-ranking.js`): where more than one
 *   service can do one job, a program asks them in that order. A project
 *   ranks one list, its `apiKeys`, or, when its settings name
 *   `priceServices`, a list for each job, current values, then historical
 *   values (`projectPriorities`).
 * - `set <service>` asks for one key, in place of the one saved, and then
 *   for an order of priority when none is saved, as above.
 * - `rank` shows each list's order of priority and asks for a new one.
 * - `check-password` says whether the password in `API_KEYS_PASSWORD`
 *   opens every key saved. `bin/unlock-api-keys.sh` runs it before it keeps a
 *   password for a terminal.
 *
 * How:
 *
 * - Keys and the password are typed at a prompt that shows nothing of what
 *   is typed, and no line shows any character of a key: the list says only
 *   whether each is saved.
 * - Every key is saved with one password: the one in `API_KEYS_PASSWORD`
 *   when that is set, so a terminal unlocked once saves keys with the
 *   password it opens them with; else one typed (`key-prompts.js`).
 * - A key is saved only once its service takes it: a key of a service
 *   whose keys come in types, such as CoinGecko's Demo keys and its paid
 *   plans' keys, once the service takes it as one type, which is saved
 *   with it (`key-prompts.js`). A key not saved is reported and the next
 *   one is asked. A typed password gets three tries, each one refused
 *   said with the tries left; a password refused, at a third try or in
 *   `API_KEYS_PASSWORD`, stops the run, which asks nothing more.
 * - The order of priority is no secret, so its question shows what is
 *   typed (`lib/ask-line.js`), asked once the prompt for keys has closed.
 * - Help goes to stdout with exit code 0. So do the list, the lines that
 *   say nothing is left to ask, and `check-password`'s answer unless the
 *   password fails; the prompts and the other messages go to stderr. A
 *   key not saved, a password that opens
 *   nothing, an input that ends before an order of priority is typed, or a
 *   mistake in the arguments ends with exit code 1.
 *
 * Fit: a project's `bin/end-user/manage-api-keys.js`, this repo's among
 * them, runs `runKeyManager` with its top folder, and, for a project that
 * keeps its owner's files in a folder of their own, such as the one in the
 * home folder (`lib/home-folders.js`), with that folder. Its help and
 * messages name the commands a person types (`keyCommands`); run from a
 * clone of a project whose package names the command npm links to the
 * manager, its help also names that command (`installedHelp`).
 */

import { Command, CommanderError, InvalidArgumentError } from "commander";
import path from "node:path";
import { askLine } from "../lib/ask-line.js";
import { messageOf } from "../lib/message-of.js";
import { openSecretPrompt } from "./ask-password.js";
import {
  checkPasswordOpensKeys,
  hasEncryptedKey,
  savedKeyType,
  savedServices,
} from "./key-file.js";
import {
  enterApiKey,
  keyCommands,
  UNLOCK_VARIABLE,
  savingPassword,
} from "./key-prompts.js";
import { askPriority } from "./key-ranking.js";
import {
  keyFileFor,
  PROJECT_CONFIG_FILE,
  PROJECT_SHIPPED_FILE,
  projectPriorities,
  readNeededKeys,
} from "./project-keys.js";
import { PRICE_SERVICES } from "./price-services.js";
import { SERVICES, serviceNamed } from "./services.js";

/**
 * What each help says, before its examples, of the command the package on
 * npm gives, for a project run from a clone, whose examples name the
 * clone's command: nothing for a project whose package names no command,
 * or that runs from the folder npm installed it in, whose examples name
 * that command.
 *
 * @param {import('./key-prompts.js').KeyCommands} commands - The commands the help names
 * @param {string} [command] - The command npm links to the key manager, as the `bin` of the project's package names it
 * @returns {string} The text, ending in a blank line, or ""
 */
function installedHelp(commands, command) {
  if (command === undefined || commands.where === null) return "";
  return `Installed from npm, the command is ${command},
typed in any folder in place of ${commands.manage("")} --.

`;
}

/**
 * What the help says after the commands.
 *
 * @param {import('./key-prompts.js').KeyCommands} commands - The commands it names
 * @param {string} ownFile - The words that name the owner's settings file (`ownFileWords`)
 * @param {string} installed - What it says of the command npm installs (`installedHelp`)
 * @returns {string} The text
 */
function helpAfter(commands, ownFile, installed) {
  return `
Keys and the password are typed at a prompt that shows nothing of what is
typed, and no line shows a key's characters. Every key is saved with one
password: the one in ${UNLOCK_VARIABLE} when it is set (${commands.unlock}
sets it for a terminal), else one typed. A typed password gets three
tries; one refused at the third, or in ${UNLOCK_VARIABLE}, ends the run,
which asks nothing more.

A key is saved once its service takes it. CoinGecko gives two types of
key in one form, a Demo key and a paid plan's key, each taken at an api of
its own, so a CoinGecko key is checked as a Demo key, then as a paid plan's
key, and saved with the type CoinGecko takes it as, which the list shows.

The services have an order of priority: where more than one can do one
job, as CoinGecko and CoinPaprika can each give a past price, the
programs ask them in that order. A project whose settings, in
config-example.json or ${ownFile}, name priceServices has
an order for each job, current values and historical values, of the
services each lists there, and the list numbers the keys in the order
apiKeys lists them in; else it has one order, of its apiKeys, and the list
numbers the keys in it. Until an order is saved, the programs follow the
order the settings list its services in, and the manager asks for one,
typed as the services' numbers, highest priority first.

${installed}Examples:
  List each service's key, saved or not, and ask for each one not saved,
  and for an order of priority when none is saved:
    $ ${commands.manage("")}
  Replace the saved DexTools key, as after DexTools issues a new one:
    $ ${commands.manage("set dextools")}
  Change the services' order of priority:
    $ ${commands.manage("rank")}
  Check that the password kept for this terminal opens every saved key:
    $ ${commands.unlock}
    $ ${commands.manage("check-password")}

Exit codes:
  0  every key asked for is saved or skipped, and an order of priority is saved for each list of two services or more; check-password: the password opens the keys
  1  a key was not saved, the input ended before an order of priority was typed, the password does not open the keys, or the arguments were wrong`;
}

/**
 * What the help of `set` says after its arguments.
 *
 * @param {import('./key-prompts.js').KeyCommands} commands - The commands it names
 * @param {string} installed - What it says of the command npm installs (`installedHelp`)
 * @returns {string} The text
 */
function setHelpAfter(commands, installed) {
  return `
${installed}Examples:
  Replace the saved CoinGecko key, after CoinGecko answers 401 to it:
    $ ${commands.manage("set coingecko")}
  Save a Moralis key for the first time, in a project whose apiKeys names
  Moralis:
    $ ${commands.manage("set moralis")}

Exit codes:
  0  the key is saved, or Enter alone was typed, which saves nothing and
     leaves a key already saved as it was; and an order of priority is saved
     for each list of two services or more
  1  the key was not saved, as when its service refuses it, the input ended
     before an order of priority was typed, or the project names no such service`;
}

/**
 * What the help of `rank` says after its usage.
 *
 * @param {import('./key-prompts.js').KeyCommands} commands - The commands it names
 * @param {string} installed - What it says of the command npm installs (`installedHelp`)
 * @returns {string} The text
 */
function rankHelpAfter(commands, installed) {
  return `
The services are shown numbered in their order of priority, the one saved
or, before one is, the order the project's settings list them in. Type their numbers,
highest priority first, such as 2 1 3 4 5, to save that order; Enter alone
saves the order shown. A project whose settings name priceServices has an
order for each job, asked in turn: current values, then historical values.

${installed}Examples:
  Put the second service first, keeping the others in turn:
    $ ${commands.manage("rank")}
    (then type: 2 1 3 4 5)

Exit codes:
  0  an order of priority is saved for each list of two services or more,
     or no list holds two, which need none
  1  the input ended before an order was typed, or the arguments were wrong`;
}

/**
 * What the help of `check-password` says after its usage.
 *
 * @param {import('./key-prompts.js').KeyCommands} commands - The commands it names
 * @param {string} installed - What it says of the command npm installs (`installedHelp`)
 * @returns {string} The text
 */
function checkPasswordHelpAfter(commands, installed) {
  return `
${installed}Examples:
  Check the password kept for this terminal, before a long run that needs
  the keys:
    $ ${commands.unlock}
    $ ${commands.manage("check-password")}

Exit codes:
  0  the password opens every saved key, or no key is saved yet, so any
     password does
  1  it does not, no password is set, or the key file cannot be read or
     breaks its schema`;
}

/**
 * The words that name the owner's settings file: "the config.json beside
 * it", when it is in the project's top folder, beside the shipped one;
 * else its full path, in the project's own folder.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {string} The words
 */
function ownFileWords(run) {
  return path.resolve(run.ownFolder) === path.resolve(run.projectTop)
    ? `the ${PROJECT_CONFIG_FILE} beside it`
    : path.join(run.ownFolder, PROJECT_CONFIG_FILE);
}

/**
 * Runs `use` with the test's prompt, or with one prompt on the terminal
 * for every question of the run, closed after them.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {function(function(string): Promise<string>): Promise<*>} use - Asks its questions with the function it is given
 * @returns {Promise<*>} What `use` returns
 */
async function withPrompt(run, use) {
  if (run.ask !== undefined) return use(run.ask);
  const prompt = openSecretPrompt();
  try {
    return await use(prompt.ask);
  } finally {
    prompt.close();
  }
}

/**
 * Asks for each key given, in turn, and saves each its service takes,
 * until the password is refused, after which it asks for no more.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {Array<import('./services.js').Service>} services - The services whose keys to ask for
 * @returns {Promise<{exitCode: number, passwordRefused: boolean}>} The exit code, 1 when a key was not saved; and whether the password was refused
 * @throws {Error} When the key file cannot be read
 */
function enterKeys(run, services) {
  return withPrompt(run, async (ask) => {
    const password = savingPassword(run.spec);
    let exitCode = 0;
    for (const service of services) {
      try {
        await enterApiKey(run.spec, service, password, ask);
      } catch (error) {
        if (error.keyRefused !== true) throw error;
        run.io.stderr.write(`${error.message}\n`);
        exitCode = 1;
        if (error.passwordRefused === true)
          return { exitCode, passwordRefused: true };
      }
    }
    return { exitCode, passwordRefused: false };
  });
}

/**
 * Says whether a service's key is saved, with its type for a saved key of
 * a service whose keys come in types.
 *
 * @param {string} file - The key file
 * @param {import('./services.js').Service} service - The service
 * @returns {string} "not saved", "saved", or such as "saved, a paid plan's key"
 * @throws {Error} When the key file cannot be read
 */
function keyState(file, service) {
  if (!hasEncryptedKey(file, service.service)) return "not saved";
  const keyType = savedKeyType(file, service.service);
  return keyType === null
    ? "saved"
    : `saved, ${service.keyTypes[keyType].name}`;
}

/**
 * The lists the project ranks, each with its job, null for a project's
 * single list, its services in its order of priority, and whether that
 * order is the one saved (`projectPriorities`).
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {Array<{job: ?string, services: Array<{service: string, name: string}>, saved: boolean}>} The lists, in the order to ask for them
 * @throws {Error} When a settings file or the key file cannot be read, or breaks its schema
 */
function rankedLists(run) {
  return projectPriorities(run.projectTop, {
    env: run.spec.env,
    known: run.known,
    ownFolder: run.ownFolder,
  }).map((list) => ({
    job: list.job,
    saved: list.saved,
    services: list.services.map((name) =>
      list.job === null ? serviceNamed(name, run.known) : PRICE_SERVICES[name],
    ),
  }));
}

/**
 * The services whose keys the list numbers: a project's single list, in
 * its order of priority; else the services `apiKeys` lists, in its order.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {Array<Object>} lists - The lists the project ranks (`rankedLists`)
 * @returns {Array<import('./services.js').Service>} The services
 */
function listedServices(run, lists) {
  const single = lists.find((list) => list.job === null);
  return single === undefined
    ? readNeededKeys(run.projectTop, run.known, run.spec.env, run.ownFolder)
    : single.services;
}

/**
 * What the question of a list's order of priority is handed: the key file
 * and the way to reach the person, with the project's notes for the list:
 * for its single list, the notes by service; for a job's, the notes the
 * project gives under the job's name.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {?string} job - The list's job, or null for the single list
 * @returns {import('./key-ranking.js').RankingSpec} The spec
 */
function rankingFor(run, job) {
  const forJob = job === null ? run.rankingNotes : run.rankingNotes[job];
  return {
    ...run.ranking,
    notes: typeof forJob === "object" && forJob !== null ? forJob : {},
  };
}

/**
 * Asks for an order of priority of each list the project ranks that holds
 * two services or more and has none saved (`key-ranking.js`), in turn,
 * until the input ends.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {Promise<number>} The exit code: 1 when the input ended before an order was typed
 */
async function rankWhenUnranked(run) {
  for (const list of rankedLists(run)) {
    if (list.saved || list.services.length < 2) continue;
    const exitCode = await askPriority(
      rankingFor(run, list.job),
      list.services,
      false,
      list.job,
    );
    if (exitCode !== 0) return exitCode;
  }
  return 0;
}

/**
 * Asks for the keys given, then for an order of priority when none is
 * saved. A password refused stops the run there, with no further
 * question.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {Array<import('./services.js').Service>} services - The services whose keys to ask for; none asks for the order alone
 * @returns {Promise<number>} The exit code: 1 when a key was not saved, the password was refused, or the input ended before an order was typed
 */
async function enterKeysThenRank(run, services) {
  if (services.length === 0) return rankWhenUnranked(run);
  const keys = await enterKeys(run, services);
  if (keys.passwordRefused) return 1;
  return Math.max(keys.exitCode, await rankWhenUnranked(run));
}

/**
 * Lists the services the project uses, each with its key saved or not,
 * numbered in their order of priority for a project that ranks one list,
 * else in the order `apiKeys` lists them in; asks for each key not saved,
 * and then for each order of priority not saved.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {Promise<number>} The exit code
 */
async function listAndAsk(run) {
  const lists = rankedLists(run);
  const listed = listedServices(run, lists);
  if (listed.length === 0) {
    run.io.stdout.write(
      "The project's apiKeys lists no service, so it keeps no api key.\n",
    );
    return 0;
  }
  const width = Math.max(...listed.map((service) => service.name.length));
  const inOrder = lists.some((list) => list.job === null)
    ? ", in their order of priority"
    : "";
  run.io.stdout.write(
    `Api keys of the services the project's apiKeys lists${inOrder}, kept in ${run.spec.file}:\n`,
  );
  for (const [index, service] of listed.entries()) {
    run.io.stdout.write(
      `  ${index + 1}. ${service.name.padEnd(width)}  ${keyState(run.spec.file, service)}\n`,
    );
  }
  const missing = listed.filter(
    (service) => !hasEncryptedKey(run.spec.file, service.service),
  );
  const ranks = lists.some((list) => list.services.length > 1);
  const ranked = lists.every((list) => list.saved || list.services.length < 2);
  if (missing.length === 0 && ranked) {
    const rankHint = ranks
      ? `; to change their order of priority: ${run.commands.manage("rank")}`
      : "";
    run.io.stdout.write(
      `Every key is saved. To replace one: ${run.commands.manage("set <service>")}${rankHint}\n`,
    );
    return 0;
  }
  return enterKeysThenRank(run, missing);
}

/**
 * Asks for one key, in place of the one saved, and then for an order of
 * priority when none is saved.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {Object} service - The service, as `apiKeys` lists it
 * @returns {Promise<number>} The exit code
 */
function setOne(run, service) {
  return enterKeysThenRank(run, [service]);
}

/**
 * Shows each list's order of priority and asks for a new one, in turn,
 * until the input ends; a list of fewer than two services needs none.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {Promise<number>} The exit code
 */
async function rankServices(run) {
  const all = rankedLists(run);
  const lists = all.filter((list) => list.services.length > 1);
  if (lists.length === 0) {
    run.io.stdout.write(
      all.some((list) => list.job !== null)
        ? "Each of the project's lists of price services holds fewer than two, so none needs an order of priority.\n"
        : "The project's apiKeys lists fewer than two services, so they need no order of priority.\n",
    );
    return 0;
  }
  for (const list of lists) {
    const exitCode = await askPriority(
      rankingFor(run, list.job),
      list.services,
      list.saved,
      list.job,
    );
    if (exitCode !== 0) return exitCode;
  }
  return 0;
}

/**
 * Reads the service `set` names, as commander parses it: one the project's
 * apiKeys lists.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @param {string} name - The service, as typed
 * @returns {Object} The service, as the project's apiKeys lists it
 * @throws {InvalidArgumentError} When apiKeys lists no such service
 */
function serviceArgument(run, name) {
  const service = readNeededKeys(
    run.projectTop,
    run.known,
    run.spec.env,
    run.ownFolder,
  ).find((listed) => listed.service === name);
  if (service === undefined)
    throw new InvalidArgumentError(
      `The project's apiKeys lists no service ${JSON.stringify(name)}.`,
    );
  return service;
}

/**
 * Says whether the password in `API_KEYS_PASSWORD` opens every key saved.
 *
 * @param {Object} run - The run (`runKeyManager`)
 * @returns {Promise<number>} The exit code: 0 when it opens them, or none is saved
 */
async function checkPassword(run) {
  const password = run.spec.env[UNLOCK_VARIABLE];
  if (typeof password !== "string" || password === "") {
    run.io.stderr.write(
      `${UNLOCK_VARIABLE} is not set. ${run.commands.unlock} asks for the password and sets it.\n`,
    );
    return 1;
  }
  /*-
   *  A key file that cannot be read, or that its schema refuses, stops the
   *  check here, in its own words, which runKeyManager prints with exit
   *  code 1, so no such problem is put down to the password.
   */
  savedServices(run.spec.file);
  let count;
  try {
    count = await checkPasswordOpensKeys(run.spec.file, password);
  } catch (error) {
    run.io.stderr.write(
      `That password does not open the api keys saved in ${run.spec.file}: ${messageOf(error)}\n`,
    );
    return 1;
  }
  run.io.stdout.write(
    count === 0
      ? `No api key is saved in ${run.spec.file} yet; ${run.commands.manage("")} saves them with this password.\n`
      : `The password opens the ${count === 1 ? "api key" : `${count} api keys`} saved in ${run.spec.file}.\n`,
  );
  return 0;
}

/**
 * Runs the manager, in process.
 *
 * @param {string[]} argv - The arguments, shaped as `process.argv`
 * @param {Object} project - The project
 * @param {string} project.projectTop - Its top folder, which holds its shipped settings, `config-example.json`, and, unless `ownFolder` names another folder, the owner's `config.json` and the key file
 * @param {string} [project.ownFolder=project.projectTop] - The folder of the owner's `config.json` and the key file, `api-keys.json`, when they are kept apart from the top folder, as in the home folder (`lib/home-folders.js`)
 * @param {string} [project.command] - The command npm links to the key manager, as the `bin` of the project's package names it, which the help and messages name when the project runs from the folder npm installed it in (`keyCommands`)
 * @param {Object<string, import('./services.js').Service>} [project.known=SERVICES] - The services known
 * @param {Object<string, *>} [project.rankingNotes={}] - Lines the question of an order of priority shows below the list of services, each for a service listed (`key-ranking.js`), such as what ranking that service also ranks: for a project's single list, a line by the service's name; for a project that ranks its price services for each job, such an object under each job's name, as `{ historical: { coingecko: "…" } }`
 * @param {Object} [deps] - What a test replaces
 * @param {Object<string, string>} [deps.env=process.env] - The environment, for `API_KEYS_PASSWORD` and `API_KEYS_FILE_PATH`
 * @param {function(string): Promise<string>} [deps.ask] - Answers the prompts for keys and passwords, in place of the terminal
 * @param {function(string): Promise<?string>} [deps.askLine] - Answers the question of the order of priority, in place of the terminal; null for an input that ended
 * @param {import('./services.js').CheckOptions} [deps.checkOptions] - What the services' checks are handed, such as a stand-in fetch
 * @param {{write: function(string): void}} [deps.stdout=process.stdout] - Where the list goes
 * @param {{write: function(string): void}} [deps.stderr=process.stderr] - Where messages go
 * @returns {Promise<number>} The exit code
 */
export async function runKeyManager(argv, project, deps = {}) {
  const io = {
    stdout: deps.stdout ?? process.stdout,
    stderr: deps.stderr ?? process.stderr,
  };
  const env = deps.env ?? process.env;
  const say = (line) => io.stderr.write(`${line}\n`);
  const ownFolder = project.ownFolder ?? project.projectTop;
  const commands = keyCommands(project.projectTop, project.command);
  const installed = installedHelp(commands, project.command);
  const spec = {
    file: keyFileFor(ownFolder, env),
    env,
    say,
    checkOptions: deps.checkOptions,
    commands,
  };
  const run = {
    projectTop: project.projectTop,
    ownFolder,
    commands,
    known: project.known ?? SERVICES,
    spec,
    io,
    ask: deps.ask,
    rankingNotes: project.rankingNotes ?? {},
    ranking: {
      file: spec.file,
      stderr: io.stderr,
      askLine:
        deps.askLine ??
        ((prompt) =>
          askLine(prompt, { input: process.stdin, output: io.stderr })),
    },
  };
  let exitCode = 0;
  const program = new Command()
    .name(commands.name)
    .description(
      `Lists the api keys of the services the project's apiKeys names, in ${PROJECT_SHIPPED_FILE} or ${ownFileWords(run)}, each saved or not, ` +
        "numbered in their order of priority for a project that ranks one list, else in the order apiKeys lists them in; " +
        "asks for each one not saved, keeping it encrypted, and asks for each order of priority not saved.",
    )
    .exitOverride()
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    })
    .addHelpText("after", helpAfter(commands, ownFileWords(run), installed))
    .allowExcessArguments(false)
    .action(async () => {
      exitCode = await listAndAsk(run);
    });
  program
    .command("set")
    .description("asks for one key, in place of the one saved")
    .argument(
      "<service>",
      "the service, as the project's apiKeys names it",
      (name) => serviceArgument(run, name),
    )
    .addHelpText("after", setHelpAfter(commands, installed))
    .allowExcessArguments(false)
    .action(async (service) => {
      exitCode = await setOne(run, service);
    });
  program
    .command("rank")
    .description("shows the services' order of priority and asks for a new one")
    .addHelpText("after", rankHelpAfter(commands, installed))
    .allowExcessArguments(false)
    .action(async () => {
      exitCode = await rankServices(run);
    });
  program
    .command("check-password")
    .description(
      `says whether the password in ${UNLOCK_VARIABLE} opens every key saved`,
    )
    .addHelpText("after", checkPasswordHelpAfter(commands, installed))
    .allowExcessArguments(false)
    .action(async () => {
      exitCode = await checkPassword(run);
    });
  try {
    await program.parseAsync(argv);
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    io.stderr.write(`${messageOf(thrown)}\n`);
    return 1;
  }
  return exitCode;
}
