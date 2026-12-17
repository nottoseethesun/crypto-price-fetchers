# api-key-store

An api key must not be committed, and should not sit on disk in plain
text. This module, part of crypto-price-fetchers, the owner's repo of code
his projects share, keeps a project's api keys in a JSON file that git ignores, each encrypted with one password the owner types. It is
a module any project on Node can use. The tools and terms this README
names without introducing them are in the repo's
[glossary](../docs/glossary.md).

## How it keeps a key

A project names the services whose keys it sends. The key manager asks for
each key, and saves it encrypted once its service takes it:

- A project lists the services whose keys its programs use in its top
  folder's `config-example.json`, its shipped settings, under `apiKeys`;
  a list in the owner's `config.json` beside it, which git ignores, takes
  its place:

  ```json
  { "apiKeys": ["coingecko", "dextools", "x1ninja"] }
  ```

  The key store checks `apiKeys` against its JSON Schema as it reads the
  file (`readNeededKeys`, `project-keys.js`): a list of the services it
  knows, each once. A file without the list, or with a service listed
  twice or one the store does not know, stops the program, with every
  problem listed. The shipped file's other keys are the project's, and
  the owner's `config.json` may hold `apiKeys` and those keys and no
  other, so a misspelled key, such as `apikeys`, stops the program too.

- The project's key manager, which `npm run api-keys` runs, lists those keys, each saved or not, and asks for each one not saved. Nothing it prints shows a
  key's characters. Each key is saved only once its service takes it.
- A service may give keys of more than one type, which look alike, each
  taken only at an api of its own, as CoinGecko gives a Demo key, its free
  one, which its public api takes, and a paid plan's key, which its Pro api
  takes. Such a service lists its types in `services.js`, each with its
  own check. The manager checks a key of it as each type in turn, saves it
  with the type the service takes it as, and lists that type beside it, as
  `saved, a paid plan's key`. A program then sends the key where its type
  says.
- Where more than one service can do one job, a program asks them in the
  order of priority the owner ranked them in. A project ranks one list,
  the services `apiKeys` lists; or, when its settings name
  `priceServices`, a list for each job: current values, a price or an FDV
  now, and historical values, a price at a past time, each of the price
  services the programs ask to do it (`price-services.js`), DEX Screener,
  which they ask without a key, among them. While the key file holds no order that ranks a
  list's services, the manager asks for one, the services numbered,
  typed as those numbers, highest priority first, with Enter alone keeping
  the order shown (`key-ranking.js`). The list of keys is numbered in the
  order of priority of a project that ranks one list, else in the order
  `apiKeys` lists them in. As it asks, it shows, below the
  services, the note the project gives for each one listed, as this repo
  notes that with a paid plan's CoinGecko key, crypto-price-filler asks
  GeckoTerminal right before CoinGecko, so ranking CoinGecko ranks
  GeckoTerminal too
  ([The Order of the Filler's Sources](../docs/price-determination-rules.md#the-order-of-the-fillers-sources)).
  Until one is saved, a program asks
  them in the order the settings list them in: `apiKeys` for a single
  list, and `priceServices`' list for a job's (`projectPriorities`).
- The key and the password are typed at a prompt that shows nothing of what
  is typed. Neither is ever a command-line argument, which shell history
  would keep.
- The password is made into an encryption key by PBKDF2-SHA512 at 600,000
  rounds, with a random salt, and the api key is encrypted with that key by
  AES-256-GCM. Without the password, the file tells nothing of the api key
  but its length.
  A wrong password, or a file changed on disk, fails to open it.
- Every key in one file is saved with one password. The password is kept
  nowhere on disk, and the plain keys only in memory, for one run. A
  program that opens the keys takes the password from the environment
  variable `API_KEYS_PASSWORD` when it holds one, and asks for it only
  when it does not.

## Run

A project that uses the store runs one program of it, from the
project's top folder: the key manager, which saves the keys
([Using it in another project](#using-it-in-another-project) adds it).
The sub-section below gives first an example of how to run it, then what
it does, and, under its Usage, more examples.

### manage-api-keys.js

```bash
npm run api-keys
```

This runs the project's key manager, which lists the keys and asks for
each one not saved, as [How it keeps a key](#how-it-keeps-a-key) says.
Installed from npm, crypto-price-fetchers' key manager is the command
`crypto-price-fetchers-api-keys`, typed in any folder, which takes the
same commands, as in `crypto-price-fetchers-api-keys rank`; another
project's is the command its package names
([Using it in another project](#using-it-in-another-project)).

#### Usage of manage-api-keys.js

A service's saved key replaced, as after the service issues a new one,
here DexTools':

```bash
npm run api-keys -- set dextools
```

Each order of priority shown, numbered, and a new one saved, typed as
those numbers, highest priority first, such as `2 1 3`; a project that
names `priceServices` is asked for current values' order, then
historical values':

```bash
npm run api-keys -- rank
```

Whether the password in `API_KEYS_PASSWORD` opens every saved key, by
its exit code, 0 when it does; run with no `API_KEYS_PASSWORD` set, it
says so and ends with exit code 1:

```bash
npm run api-keys -- check-password
```

## The file

A key of a service whose
keys come in types has its type beside it, in plain text, since a type is
no secret, and so are the services' orders of priority, under
`priority`: a list, for a project that ranks one, or a list for each job,
as here:

```json
{
  "coingeckoEncrypted": {
    "version": 1,
    "kdfParams": { "digest": "sha512", "iterations": 600000, "saltHex": "…" },
    "ivHex": "…",
    "authTagHex": "…",
    "ciphertextHex": "…"
  },
  "coingeckoKeyType": "paid",
  "priority": {
    "current": ["dextools", "dexscreener", "coingecko", "moralis", "coinpaprika"],
    "historical": ["moralis", "coingecko", "coinpaprika"]
  }
}
```

The store holds the file to its JSON Schema (`KEY_FILE_SCHEMA` in
`key-file.js`) as it reads it and before it writes it: each key's entry
an object, each type one its service gives, `"demo"` or `"paid"` for
CoinGecko, a CoinGecko key saved with its type and a type with its key,
the order of priority a list of services' names, each once, or such a
list for each job, and no other entry. A single list in the file of a
project that ranks a list for each job, as an earlier version saved, is
read as its historical order. A file with a problem stops the program, with every
problem listed, one line each, and the store writes no file its next read
would refuse.

## Using it in another project

Another project installs this repo's package from npm, then calls the
store from its own key manager and programs:

1. Install the package from npm as a dependency:

   ```bash
   npm install crypto-price-fetchers
   ```

   The project's `package.json` then names it by a range of versions, and
   its lockfile keeps the version installed
   ([Which Version They Install](../docs/architecture.md#which-version-they-install)).

2. List the services in the project's top `config-example.json`, as
   above, and add `/config.json`, `api-keys.json` and `api-keys.json.tmp`
   to its `.gitignore`, since the repo checks (`configExampleProblems`,
   `lib/repo-checks.js`) refuse a committed `config.json`. The services known are in `services.js`, each with the
   check that asks it whether it takes a key, or, for a service whose keys
   come in types, a check for each type.
3. Add the key manager, `manage-api-keys.js`, in the project's
   `bin/end-user/` folder, with an npm script
   `"api-keys": "node bin/end-user/manage-api-keys.js"`:

   ```js
   import { fileURLToPath } from "node:url";
   import { runKeyManager } from "crypto-price-fetchers/api-key-store";
   import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";

   endQuietlyWhenOutputCloses();

   process.exitCode = await runKeyManager(process.argv, {
     projectTop: fileURLToPath(new URL("../..", import.meta.url)),
   });
   ```

   A project may also give `rankingNotes`, lines the question of an order
   of priority shows below the list, each for a service listed: by the
   service's name, for a project's single list, or, for a project that
   names `priceServices`, under each job's name, as this repo's
   `bin/end-user/manage-api-keys.js` gives one for CoinGecko under
   `historical`.

4. As a program starts, open the keys it uses:

   ```js
   import { unlockProjectKeys } from "crypto-price-fetchers/api-key-store";

   const keys = await unlockProjectKeys({ projectTop, services: ["dextools"] });
   // keys.dextools is the key, or null when none is saved
   ```

   A key of a service whose keys come in types comes with its type
   beside it, under the service's name and `KeyType`: with a CoinGecko key
   saved, `keys.coingeckoKeyType` is `"demo"` or `"paid"`.
   `keys.priority` is the order of priority for historical values, and
   `keys.currentPriority` the one for current values, each the services'
   names, highest priority first; for a project that ranks one list, both
   are that list: where more than one can do one job, ask them in its
   order. For the rest of the run, `getApiKey(service)` gives the key,
   `getApiKeyType(service)` its type, and `getApiKeyPriority(job)` a job's
   order, `"historical"` when no job is named (`key-holder.js`).

5. A project whose package npm installs as commands, with
   `npm install --global`, runs them from the folder npm installs the
   package in, which npm empties at each update. It keeps the owner's
   `config.json` and `api-keys.json` in its folder in the user's home,
   which every update keeps (`lib/home-folders.js`), and gives that
   folder to the store as `ownFolder`, in place of its top folder, which
   keeps `config-example.json`. It names the command its package's `bin`
   links to the key manager as `command`, such as
   `"bin": { "my-project-api-keys": "bin/end-user/manage-api-keys.js" }`:

   ```js
   import { settingsFolder } from "crypto-price-fetchers/lib/home-folders";

   process.exitCode = await runKeyManager(process.argv, {
     projectTop: fileURLToPath(new URL("../..", import.meta.url)),
     ownFolder: settingsFolder("my-project"),
     command: "my-project-api-keys",
   });
   ```

   Its programs give `unlockProjectKeys` the same `ownFolder` and
   `command`. Run from the folder npm installed, the manager's help and
   the messages of both name that command, typed in any folder, as
   `my-project-api-keys set coingecko`, and the project's
   `bin/unlock-api-keys.sh` by its full path, which the package then
   ships; run from a clone, they name `npm run api-keys` and
   `source ./bin/unlock-api-keys.sh`, typed in the project's top folder
   (`keyCommands`), and the manager's help names `command` too, before
   its examples, as the command an install from npm gives. Without
   `ownFolder`, the owner's files are in the top folder, beside
   `config-example.json`.

A key a service refuses, or a password that does not open the keys, stops
the run with an error whose `keyRefused` is true and whose message says
what to do.

The tests are in `../test/api-key-store.test.js`,
`../test/key-prompts.test.js`, `../test/key-services.test.js`,
`../test/key-ranking.test.js`, `../test/key-manager.test.js` and
`../test/project-keys.test.js`.
