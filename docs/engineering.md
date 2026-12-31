# crypto-price-fetchers — Engineering Reference

The files the programs read and write, the programs in `bin/` that the
README leaves out, the gates every change passes, the tests, and CI: the
same gates, run on each pull request and each push to `main` by GitHub Actions. The programs are this
repo's parts. The Sheets scripts run in Google Sheets, as Apps Script, and their Node versions run them on Node; both price tokens in USD. crypto-price-filler
is the Node tool that fills a CSV's price columns; the build step joins
the Sheets scripts into one file, with the saved api keys set in it, for
one paste into Apps Script; the key store keeps the api keys encrypted;
the versions tool sets a project's dependencies from GitHub to a branch or
a release; and the Summ CSV writer writes the CSV files the owner imports into Summ. The tools and terms this doc names without introducing
them are in [`docs/glossary.md`](glossary.md). For how the parts fit, see [`docs/architecture.md`](architecture.md); for
how each tool decides which price to give, see
[`docs/price-determination-rules.md`](price-determination-rules.md); for
the documentation audit every doc passes, see
[`docs/claude/CLAUDE-DOC-AUDIT.md`](claude/CLAUDE-DOC-AUDIT.md); for
every command, those the repo's `package.json` gives npm to run and those run with `node` or `source`, see
[`docs/project-commands.md`](project-commands.md).

The repo follows the coding standards of LP Ranger: its `CLAUDE.md` and
`docs/claude/`, in
[nottoseethesun/lp-ranger](https://github.com/nottoseethesun/lp-ranger).

---

## Table of Contents

- [Quick Start](#quick-start)
- [Files on Disk](#files-on-disk)
- [The Programs in `bin/`](#the-programs-in-bin)
  - [summ-csv.js](#summ-csvjs)
    - [Usage](#usage)
  - [unlock-api-keys.sh](#unlock-api-keyssh)
    - [Usage](#usage-1)
    - [In zsh, by Hand](#in-zsh-by-hand)
  - [github-project-deps.js](#github-project-depsjs)
    - [Usage](#usage-2)
  - [run-actionlint.js](#run-actionlintjs)
    - [Usage](#usage-3)
  - [run-zizmor.js](#run-zizmorjs)
    - [Usage](#usage-4)
  - [migrate-to-config-under-home-dir.js](#migrate-to-config-under-home-dirjs)
    - [Usage](#usage-5)
- [The Gate: `npm run check`](#the-gate-npm-run-check)
- [Lint](#lint)
- [Tests](#tests)
  - [Test Files](#test-files)
  - [How the Sheets Scripts (`.gs`) Are Tested](#how-the-sheets-scripts-gs-are-tested)
    - [The Node Tests](#the-node-tests)
    - [The Apps Script Test](#the-apps-script-test)
- [Security Audits](#security-audits)
- [The Build Step](#the-build-step)
  - [Packages That Ship in the Built File](#packages-that-ship-in-the-built-file)
- [Dead Code Detection](#dead-code-detection)
- [npm 12](#npm-12)
- [CI and Branch Protection](#ci-and-branch-protection)
  - [The Eight Steps to `main`](#the-eight-steps-to-main)
- [Publishing to npm](#publishing-to-npm)
- [The Listening Page](#the-listening-page)
- [Colors](#colors)
- [Known Bugs](#known-bugs)

---

## Quick Start

The repo supports two major versions of Node: 26 and
24. Every tool, every test and every npm command runs on both, and CI runs
the gate on each (below).

A working copy needs npm 12, on a version of Node it runs on
([npm 12](#npm-12)); the packages of the repo and of crypto-price-filler;
and the api keys. `npm run api-keys` runs the key
store's manager, `npm run check` the gate below, and
`npm run build apps-script` the build step, which gives the Sheets scripts
as one file, with the saved keys set in it, for one paste into Apps Script.
From the repo's top folder:

```bash
npm install --global npm@12 # npm 12, over the npm Node comes with, once
npm ci                      # the packages of the repo and of crypto-price-filler, its workspace
npm run api-keys            # save the api keys, once
npm run check               # the gate
npm run build apps-script   # the Sheets scripts as one file, for Apps Script
```

---

## Files on Disk

The programs and their tests read and write these files. Git keeps only the ones
that hold no key and none of the owner's own settings. The owner's
settings and keys, the five `config.json` files and `api-keys.json`, with
the files written beside it, are in the folder of the user's own files,
`crypto-price-fetchers/` in `~/.config` or in the folder `XDG_CONFIG_HOME`
names (`lib/own-folder.js`), at the path the table gives; a clone of an
earlier version kept them at that path in its own folders, where git
ignores them ([Files Left in a Clone](architecture.md#files-left-in-a-clone)).

| File | In git | What it holds |
| ---- | ------ | ------------- |
| `config.json` | no | The owner's list of the services whose keys the programs send, under `apiKeys`, and each job's price services, under `priceServices`, each in place of the shipped one, when the file is there; no key the shipped `config-example.json` does not hold. Never a key. `PROJECT_CONFIG_FILE_PATH` names another, as the tests do. |
| `config-example.json` | yes | The project's shipped settings: the services whose keys the programs send, under `apiKeys`; and, under `priceServices`, the price services the programs ask for each job, current and historical values, in the orders of priority they use until the owner ranks them. Never a key. |
| `apps-script-runner/config-example.json` | yes | The runner's shipped defaults: `requestTimeoutMs`, how long a script's request may take, unless the caller gives another time, and `cacheSecondsWhenNoneGiven`, how long Apps Script's cache keeps a value a script puts in it without a time of its own, with a comment beside it that says why it holds Google's own default. |
| `api-keys.json` | no | The keys, each encrypted with the owner's password (see [the key store](architecture.md#the-key-store)). `api-keys.json.tmp` is the file it is written through. An editor's backup of it, such as `api-keys.json~`, holds the same encrypted keys; git ignores it too, as every file whose name ends in `~`. `API_KEYS_FILE_PATH` names another, as the tests do. |
| `crypto-price-fetchers/config.json` | no | The fields of `DEXTOOLS_CONFIG`, `CACHE_SECONDS` and `LOCK_WAIT_MS`, that `bin/end-user/crypto-price-fetchers.js`, the Node version of `crypto-price-fetchers/src/crypto-price-fetchers.gs` and `crypto-price-fetchers-current.gs`, lays over its shipped defaults, held to its schemas (`CONFIG_SCHEMAS`), when the file is there. |
| `crypto-price-fetchers/config-example.json` | yes | The Node version's shipped defaults: those two fields, with the values written in the script. |
| `fetch-from-any-exchange/config.json` | no | Values the any-time script's Node version lays over its shipped defaults, held to its schemas of the script's `CONFIG` (`CONFIG_SCHEMAS`), when the file is there. |
| `fetch-from-any-exchange/config-example.json` | yes | The Node version's shipped defaults: every field of `CONFIG` its schemas name, with the value written in the script. |
| `summ-csv/settings.json` | yes | The Summ CSV writer's facts of each chain, by Summ's name for it: its own coin, the style of its hashes and addresses, and, for the [Summ price filler](architecture.md#crypto-price-filler), GeckoTerminal's id for it and the tokens that price a reference price's currencies; and the fiat currencies a reference price may be in. |
| `fetch-from-any-exchange/crypto-price-filler/config-example.json` | yes | The filler's shipped defaults: every setting it reads. |
| `fetch-from-any-exchange/crypto-price-filler/config.json` | no | The owner's settings, laid over `config-example.json`. |
| `fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config-example.json` | yes | The Summ price filler's shipped defaults: every setting it reads. |
| `fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config.json` | no | The owner's settings for the Summ price filler, laid over its `config-example.json`. |
| `fetch-from-any-exchange/crypto-price-filler/input/`, `summ-csv/input/` | its `.gitignore` alone | The owner's files a tool reads: the filler's dated rows, the csv file for Summ that the Summ price filler prices (its examples keep it there), and the Summ CSV writer's rows and template. |
| `fetch-from-any-exchange/crypto-price-filler/output/`, `summ-csv/output/`, and `output/csv/` in each | each folder's `.gitignore` alone | The csv files the tool writes: the files the filler and the Summ price filler write at their `--output` (their examples write them there), and the Summ CSV writer's file at `--out` in its examples. |
| `dist/apps-script/` | no | `crypto-price-fetchers.gs`, the one file `npm run build apps-script` writes, with `--file` or when there is no clipboard tool: it holds the api keys in the clear, readable by the owner alone. The lint, the security lint and the secret scan, below, pass over the folder. |
| `assets/readme-banner-caption/`, five JSON files | yes | The files of the caption of the README's banner in Sindarin, which no program here reads and the tests do ([The Listening Page](#the-listening-page)). |
| `pages-site/`, two files | yes | The repo's site on GitHub Pages: the page that plays the caption's reading, and the reading ([The Listening Page](#the-listening-page)). |

A folder git keeps by its `.gitignore` alone holds the owner's own data.
Its `.gitignore` ignores everything in it, at any depth, but itself,
which keeps the folder in the repo; an `output/` folder's takes its
folders back too (`!*/`), so each kind's folder, such as `output/csv/`,
is kept by a `.gitignore` of its own. npm reads each of them as it packs
the package, so none of the owner's files ships, though `files` names
`summ-csv/` whole, and the format check and the secret scan pass over
the folders.

---

## The Programs in `bin/`

The repo's README covers the programs only an end user runs, which are
in `bin/end-user/`. The others, in `bin/` itself, are run through an npm
target, by the lint or by the projects that install this repo, or, the script that keeps
the key store's password for a terminal, sourced rather than run, or, the
migrate program, once with `node` in a clone of an earlier version: the
command line of the Summ CSV writer, that script, the versions tool, the
runners of actionlint and zizmor, and the migrate program. Each sub-section
below covers one: how to run it, with an example, and, under its Usage,
the cases that take more. Run them from the repo's top folder, save the
versions tool, which a project that installs this repo runs from its
own; each
answers `--help` with its options, more examples and its exit codes, and
[`project-commands.md`](project-commands.md) lists every command with its
flags.

### summ-csv.js

Summ imports a CSV file in its own layout and takes what the file says as
written. `bin/summ-csv.js`, which `npm run summ-csv` runs, checks every
row with the Summ CSV writer, `summ-csv/`, such as one token per row, and
a contract address on every token but a blockchain's own coin, and writes
nothing while any row breaks a rule. It reads the rows from a JSON file
and the header from your copy of Summ's csv template, a file of one line.
Your files go in `summ-csv/input/`, and the csv in
`summ-csv/output/csv/`; git keeps nothing in either folder but the
folder. `missing.csv` written from `rows.json`, or every problem
listed and nothing written:

```bash
npm run summ-csv -- --rows summ-csv/input/rows.json --template summ-csv/input/advanced-template-reference.csv --out summ-csv/output/csv/missing.csv
```

Installed from npm, the command `summ-csv`, typed in any folder, takes
the same flags, and reads each path from that folder
([Run](../summ-csv/README.md#run)).

#### Usage

The same, writing over a `missing.csv` already there:

```bash
npm run summ-csv -- --rows summ-csv/input/rows.json --template summ-csv/input/advanced-template-reference.csv --out summ-csv/output/csv/missing.csv --replace
```

A program imports `writeSummCsv` from `crypto-price-fetchers/summ-csv`
instead. [Its README](../summ-csv/README.md) gives the rules and the form of
a row.

### unlock-api-keys.sh

`bin/unlock-api-keys.sh` asks for the key store's password once,
showing nothing of what is typed, checks that it opens the keys saved,
and keeps it for the terminal in `API_KEYS_PASSWORD`. Without it, each
program asks for the password as it starts, which is slow when several
run in turn; with it, the programs, the build and the key manager open
the keys with that password without asking, and the key manager saves
new keys with it. While no key is saved, any password passes, and the
first key saved is saved with it. It runs in bash or zsh, and with `source`, since a script run as a program
cannot set anything in the terminal that started it; no program runs
it. From the repo's top folder:

```bash
source ./bin/unlock-api-keys.sh
```

#### Usage

From any other folder, by the script's path:

```bash
source /path/to/crypto-price-fetchers/bin/unlock-api-keys.sh
```

Where the package is installed with `npm install --global`, the script
is in the package's folder, in the folder of installed packages that
`npm root --global` prints, and works from any folder:

```bash
source "$(npm root --global)/crypto-price-fetchers/bin/unlock-api-keys.sh"
```

Where a project of your own installs the package with `npm install`, the
script is in the package's folder under that project's `node_modules/`,
and works from that project's top folder:

```bash
source ./node_modules/crypto-price-fetchers/bin/unlock-api-keys.sh
```

The password kept, then checked by the key manager, which asks for
nothing:

```bash
source ./bin/unlock-api-keys.sh
npm run api-keys -- check-password
```

Installed from npm, the same:

```bash
source "$(npm root --global)/crypto-price-fetchers/bin/unlock-api-keys.sh"
crypto-price-fetchers-api-keys check-password
```

The file for a spreadsheet built with the password kept first, so the
build does not ask for it:

```bash
source ./bin/unlock-api-keys.sh
npm run build apps-script
```

Closing the terminal forgets the password, as does:

```bash
unset API_KEYS_PASSWORD
```

The script finds the project's top folder as the
one above its own, and runs the key manager there, at
`bin/end-user/manage-api-keys.js`.

Its help, `--help` or `-h`, gives each of these forms, with `<package>`
in place of the package's name: each project that copies the script
keeps it byte for byte the same
([Projects That Use This One](architecture.md#projects-that-use-this-one)),
so its help names no package.

#### In zsh, by Hand

The script finds its own folder by a different line in bash and in zsh.
The automated tests run it in bash alone: they rely on Node and on
programs every computer they run on has, bash, git and the programs
a shell script calls, such as sh, cat, dirname and basename, and zsh is
not on every such computer (Debian and Ubuntu, for example, do not
install it), so, by the owner's rule, its tests in zsh are a step run by
hand. The automated
tests skip them, and Node's test runner leaves them out of its count of
skipped tests.
On a computer with zsh, such as a Mac, run them by hand, from the repo's
top folder, after `npm ci`:

```bash
UNLOCK_SCRIPT_IN_ZSH=1 node --test --test-timeout=60000 test/unlock-api-keys.test.js
```

It lists the suite "unlock-api-keys.sh in zsh" with each of its tests
passed. Where zsh is missing, it lists that suite as skipped, with "zsh
is not installed".

### github-project-deps.js

A project that installs a package from GitHub names it with a ref: `#main`
for its main branch, or `#semver:*` for its latest release, the highest
version tag. `bin/github-project-deps.js`, this repo's bin
`github-project-deps`, the versions tool, sets every dependency the
project installs from GitHub to one of the two, and makes the project's
lockfiles again. A project runs it from its own top folder. Every such
dependency set to follow `main`, and its newest commit installed:

```bash
npm run github-project-deps -- main
```

#### Usage

Every such dependency set to its latest release:

```bash
npm run github-project-deps -- release
```

The owner's projects install this repo from npm, by a range of its
versions, so none of them runs the tool for it, and under npm 12 the tool
works only in a project that allows dependencies from git
([Which Version They Install](architecture.md#which-version-they-install)).

### run-actionlint.js

`bin/run-actionlint.js`, this repo's bin `run-actionlint`, checks GitHub
Actions workflow files with actionlint, downloaded once from its official
release and refused unless its SHA-256, and its program's, are the ones
this repo pins. `npm run lint` runs it on the repo's workflow files, as
does:

```bash
node bin/run-actionlint.js .github/workflows/*.yml
```

#### Usage

Every archive of the release, and the program in each, checked against
their SHA-256, running nothing, as `npm run audit:actionlint` does:

```bash
node bin/run-actionlint.js --check
```

### run-zizmor.js

`bin/run-zizmor.js`, this repo's bin `run-zizmor`, checks GitHub Actions
workflows, and the actions a repo defines, for security problems with
zizmor, downloaded once from its official release and refused unless its
SHA-256, and its program's, are the ones this repo pins: the steps
`run-actionlint` takes, which the two share (`lib/pinned-release.js`).
It runs zizmor with `--offline`, so zizmor asks GitHub nothing and needs
no token, and leaves out the five audits that would ask it about the
actions a workflow names: impostor-commit, which checks that the commit an
action is pinned to is one of that action's repository's, ref-confusion,
known-vulnerable-actions, stale-action-refs and ref-version-mismatch. `npm run lint` runs it on the repo's top folder, reporting only
the findings of high severity, as does:

```bash
node bin/run-zizmor.js --min-severity high .
```

#### Usage

Every finding zizmor reports by default, of every severity, in one
workflow file; it counts those it keeps for its pedantic persona as
suppressed:

```bash
node bin/run-zizmor.js .github/workflows/ci.yml
```

Every archive of the release, and the program in each, checked against
their SHA-256, running nothing, as `npm run audit:zizmor` does:

```bash
node bin/run-zizmor.js --check
```

### migrate-to-config-under-home-dir.js

A clone of a version before 2.4.0 kept the user's settings and keys in its
own folders, where no program reads them now, and each program stops
while the clone holds one
([Files Left in a Clone](architecture.md#files-left-in-a-clone)).
`bin/migrate-to-config-under-home-dir.js`, which the package does not
ship, moves each to the same path in the folder of the user's own files,
or, when any of them is there already, moves none and names each. Run it
once, in the clone's top folder:

```bash
node bin/migrate-to-config-under-home-dir.js
```

#### Usage

Its help, which lists the files it moves and the folder it moves them to:

```bash
node bin/migrate-to-config-under-home-dir.js --help
```

---

## The Gate: `npm run check`

`npm run check` runs every gate, in order, and stops at the first that
fails: the lint, the tests with coverage, crypto-price-filler's tests with
coverage, then the security audits. It must pass before every commit and
push, and CI runs it on Node 26 and on Node 24, the oldest the repo supports.

---

## Lint

The lint checks each file's form before any test runs: the rules the code
follows, its formatting, the workflows, and files nothing uses.
`npm run lint` runs six tools: four npm packages, and actionlint and zizmor, which the table's fourth and fifth rows explain:

| Tool | Configured in | What it holds the repo to |
| ---- | ------------- | ------------------------------------------- |
| ESLint | `eslint.config.js` | Its rules, with no warning allowed: cyclomatic complexity ≤ 17, ≤ 500 lines of code a file (blank lines and comments not counted), lines ≤ 80 characters but strings, template literals, regular expressions, urls and comments, `===`, no unused name, no `var`, `const` where nothing is reassigned, no `Math.random`, no comment that tells Prettier, the formatter in the row below, to skip code, and every import resolved; and `no-or-default` (`eslint-rules/`), this repo's rule against `a \|\| b` whose value is kept, as a default is, when `b` is no boolean, since `\|\|` takes its fallback for every falsy value, a 0 or an empty string held on purpose among them: a default is written with `??` or an explicit check. It reads the Sheets scripts too, as the paragraph below the table says. |
| markdownlint | `.markdownlint-cli2.jsonc` | Its settings, over every Markdown file, such as one top heading first and no HTML. |
| Prettier | `.prettierrc`, `.prettierignore` | Its formatting: in check mode, it fails on any JavaScript, Sheets script, JSON or YAML file the repo keeps whose layout its formatting would change. |
| actionlint | `actionlint/release.js` | The GitHub Actions workflow files, in `.github/workflows/`, free of mistakes in their syntax, their expressions and the shell scripts their steps run. The lint runs the official release of actionlint through this repo's bin `run-actionlint` (`bin/run-actionlint.js`, `actionlint/`, `lib/pinned-release.js`): the first run downloads the archive for its system, each try over a connection of its own (`lib/fetch-on-own-connection.js`) and stopped when its whole answer has not come within a minute, three tries in all, after which the run fails; refuses it unless its SHA-256 is the one `actionlint/release.js` pins, refuses the program in it unless its own SHA-256 is the one pinned beside it, and keeps the program in `node_modules/.cache/actionlint/`; each later run checks the kept program's SHA-256 again, and downloads the archive again when the program has changed. |
| zizmor | `zizmor/release.js` | The GitHub Actions workflows, and any action the repo defines, free of a finding of high severity among the audits zizmor runs offline ([run-zizmor.js](#run-zizmorjs) names those it leaves out), such as an action named by a tag, which its owner can move to other code, rather than by a commit, or a job that publishes and reads a cache another workflow can write. The lint runs the official release of zizmor through this repo's bin `run-zizmor` (`bin/run-zizmor.js`, `zizmor/`, `lib/pinned-release.js`) on the repo's top folder, with `--min-severity high`, and with `--offline`, so it asks GitHub nothing; it downloads, checks and keeps the program, in `node_modules/.cache/zizmor/`, as the row above says of actionlint. |
| knip | `knip.json` | Finds files outside the top folder's `test/` that nothing imports or runs, and fails on any. See [Dead Code Detection](#dead-code-detection). |

The Sheets scripts are plain scripts, not modules: they have no imports,
and use Apps Script's services as globals. ESLint reads them the same
way, and two settings follow from that. A name that one file of the
any-time script uses from another is declared in a `/* global */` comment,
since no import says where it comes from. And `no-unused-vars` passes a
script's top-level functions, since a cell or another file calls them, out
of ESLint's sight. The security lint reads the Sheets scripts too.

husky runs `npm run lint`
before each commit (`.husky/pre-commit`), so an unformatted or failing
file stops the commit; `npm run format` or
`npm run lint:fix` fixes formatting. No rule is ever switched off in a file,
no file git keeps is left out of the lint, and a file over 500 lines is
split, not excused. Besides `node_modules` and the `coverage/` folders
the tests write, the one folder the lint and the security lint pass
over is `dist/`, which git ignores: the build step writes its file there
when there is no
clipboard, and that file holds the api keys, the compiled address checks and, when asked for, DEX Screener's compiled code. The format check and the secret scan also pass over the
lockfile, which npm writes, and the
tools' `input/` and `output/` folders, which hold the owner's own files
and which git ignores but for their `.gitignore` files (`.prettierignore`,
`.secretlintignore`).

---

## Tests

Two test suites run in `npm run check`: the top folder's, on Node's own
test runner, and crypto-price-filler's, on vitest, which its tests were written for. Neither asks a service
outside the computer, but for one of the top folder's tests, the system
test of the package (below), and neither reads the owner's key file or
password.

**The top folder's tests** (`test/`, Node's test runner) cover these parts:

- the runner (`apps-script-runner/`), which runs a Sheets script under Node;
- the Node versions;
- the build step;
- the menu (`src/crypto-price-fetchers-menu.gs`), which runs a
  spreadsheet's price cells again, and its Settings dialog
  (`src/crypto-price-fetchers-settings.gs`, its page in
  `src/crypto-price-fetchers-settings-page.gs`), whose settings refresh
  them by themselves;
- the price clients (`dex-prices/`), which ask the services that price a
  token from its chain's pools;
- the key store;
- `no-secret-logging`, the lint rule that refuses printing a name that may
  hold a secret;
- the versions tool (`github-project-deps/`);
- the Summ CSV writer (`summ-csv/`);
- the runners of actionlint and zizmor (`actionlint/`, `zizmor/`), and
  the steps they share (`lib/pinned-release.js`);
- `no-or-default`, the lint rule that refuses a default made with `||`;
- the shared helpers (`lib/`);
- every command line's help, and its help into a closed pipe
  (`test/command-line-help.test.js`), with the checks in
  `lib/command-line-help.js`;
- the install of the operating system's programs (`install/`);
- the developer's tools (`util/dev-tools/`);
- the package `npm pack` makes, installed on a fresh Ubuntu
  (`test/lxd-package.test.js`);
- and the repo's tracked files, with the checks in `lib/repo-checks.js`.

`npm run test:coverage` fails below 80% of lines covered.

Stand-ins take the place of the services and programs the parts reach. The
scripts' and the clients' requests go to a stand-in fetch or a stand-in
server on the computer (`test/helpers/stand-in-web.js`;
`test/helpers/gecko-terminal-stand-in.js` stands in for GeckoTerminal, one
of those services). The build step's tests stand in for the clipboard, the
install, the questions and DEX Screener's part. `test/dex-screener.test.js`
builds that part from stand-in TypeScript sources, written in the test with
their checksums, served by a stand-in fetch, and compiled with the real
esbuild; `test/built-script.test.js` checks the joining of parts on short
scripts. The menu's tests run `src/crypto-price-fetchers-menu.gs`,
`src/crypto-price-fetchers-settings.gs` and
`src/crypto-price-fetchers-settings-page.gs` unchanged
against a spreadsheet held in memory
(`test/helpers/stand-in-spreadsheet.js`), which records each formula
written and the project's triggers. The Settings dialog's page runs in
jsdom, with stand-ins for Apps Script's calls between the page and the
script. The versions tool's tests run it on projects in temp folders, with
a stand-in npm that writes the lockfile an install would
(`test/helpers/github-project-deps-stand-ins.js`); in part two, git itself
lists their package.json files, and npm's dry-run pack shows what the
package ships for the bin. The shared helpers' tests ask npm's dry-run pack
whether `lib/message-of.js` ships, and import `messageOf` by the package's
own name, `crypto-price-fetchers/lib/message-of`, which Node resolves
through the package's `exports`, as it does in a project that installs this
repo. The Summ CSV writer's tests change only the values a rule is about, in
a row that passes every rule, so each test reads that rule's problems
(`test/helpers/summ-csv-rows.js`), read a copy of the owner's template
(`test/fixtures/summ-template.csv`), and write their files in temp folders;
their rows' wallets and hashes are made up, so no address of the owner's is
in the repo.

One test asks services outside the computer: `lxd-package.test.js`,
the system test of the package. In a new container of LXD
([the glossary](glossary.md#programs-and-platforms)), a fresh Ubuntu
24.04, it installs Node, after libatomic1, a library Node 26's build for
Linux needs and Ubuntu's image lacks, and npm 12; runs the gate in a copy
of the working copy's files, every file git keeps and every new one it
does not ignore; installs the archive `npm pack` makes as the computer's
commands and as another project's dependency, and runs them there; then
deletes the container. In a second fresh container, a new project runs
`npm install crypto-price-fetchers`, which installs the version npm's
registry gives as `latest`, and the test runs it there. So it takes what a fresh install takes from outside
the computer: Ubuntu's image and packages; the newest release of the major
version of the Node that runs the test, which it learns from nodejs.org's
list of releases, and takes from nvm's downloads when nvm, which the
glossary introduces too, has downloaded it, and from nodejs.org otherwise;
the packages from npm's registry; and what the gate downloads. It runs
only where LXD can run a container, on Linux, for a user LXD lets run one.
Elsewhere, as on macOS, on Windows, on CI's computers and in the
container's own copy of the repo, it prints a line that says why it does
not run, and is skipped. Its steps are in `lib/lxd-system-test.js`, which
a project that installs this repo can import for its own system test, as
`crypto-price-fetchers/lib/lxd-system-test`
([Projects That Use This One](architecture.md#projects-that-use-this-one)
names those that do).

No test touches the owner's keys or settings. The key store's tests save
keys in temp folders of their own (`test/helpers/temp-folders.js`), removed
when a test file ends; `test/fixtures/lp-ranger-api-keys.json` checks that
the store opens a key file. A test that starts a program gives it an
environment without `API_KEYS_PASSWORD`, and a key file of its own in
`API_KEYS_FILE_PATH`. For the top-level tests, the `test` and
`test:coverage` targets load `test/helpers/no-keys-preload.js` first
(`--import`), which takes `API_KEYS_PASSWORD` out of each test process and
names a key file that is never written, so no program a test starts, git and
npm among them, is handed the password. In the same way, it names in
`PROJECT_CONFIG_FILE_PATH` a settings file that is never written, in place
of the top `config.json`, the owner's own, as crypto-price-filler's
`vitest.config.js` does for its tests, so the key store reads only the
shipped `config-example.json` and no test passes or fails on the owner's
settings. Both also name, in `XDG_CONFIG_HOME`, a folder of the user's own
files that is never written, and hide each file of the user's a clone of
an earlier version kept, through the preload that
`util/migration/clone-files-hidden.js` names, in `NODE_OPTIONS`, so every
program a test starts runs as in a clone that holds none
([Files Left in a Clone](architecture.md#files-left-in-a-clone)). A tool that reads its settings files beside its own files takes
those of a test's own through the preload of `lib/stand-in-settings.js`,
which the projects that install this repo use too. `bin/unlock-api-keys.sh`,
the script that keeps the password for a terminal, is tested in bash; its
tests in zsh run only when the environment variable `UNLOCK_SCRIPT_IN_ZSH`
is 1, which [In zsh, by Hand](#in-zsh-by-hand) sets for their run by hand,
since zsh is not on every computer the automated tests run on, as that
section says.

`npm test` and `npm run test:coverage` pass `--test-timeout=60000` to
Node's test runner, so a test or hook still running after a minute fails,
by name, and the rest of its file runs: on Node 24 and 26, a test whose
promise never settles would otherwise keep its file running until the
run is stopped. The limit is per test, a minute, but for the hooks and
tests of the system test of the package, which give their own, since a
fresh install takes minutes: an hour for the hook that sets the first
container up and 45 minutes for the second's, whose steps have 15 minutes
each; 40 minutes for the gate's test; 15 for each install's; and 2 for
each hook that deletes a container.
It cannot end a test that
waits for a child process synchronously, as `spawnSync` does, which holds
its file's thread, nor a test file that leaves a timer running, whose
process never exits: [CI and Branch Protection](#ci-and-branch-protection)
says how CI ends those, and a run on a computer waits until it is
stopped. `--test-force-exit`, which would end such a file, is left out,
since it would hide the timer left running. crypto-price-filler's tests run on vitest, which fails a test
after 5 seconds, its default, unless the test gives its own limit, as the
five of `tests/coingecko-api-key.test.js` do: 30 seconds each.

**crypto-price-filler's tests** (`tests/`, vitest) cover the tool, its
sources, its command line and the Summ price filler, and run the any-time
script unchanged under Node: its price sources in `sheets-sources.test.js`, which carries what
each source must do for both tools, the windows the script asks MEXC for in `mexc-windows.test.js`, and the pair it keeps for a coin in `mexc-pairs.test.js`. Its
`vitest.config.js` names a key file
that does not exist and empties `API_KEYS_PASSWORD`, so no test finds the
owner's key, and fails a coverage run below 80% of lines. `tests/helpers/`
holds the stand-ins:

- `sheets-script.js` runs a Sheets script, one file or several, in the
  test's thread with the runner's services; its `UrlFetchApp` answers from
  a function the test gives, with any status or no response at all, the
  script's config is set as its Node version sets it, and more stand-in
  services, such as the top folder's spreadsheet or its own script lock
  that is never free (`busyLockService`), can be handed in. It also gives
  a custom function's time limit (`CUSTOM_FUNCTION_LIMIT_MS`).
- `stand-in-fetch.js` is a stand-in fetch for the tool's own sources: the
  exchange sources, whose Sheets script then runs for real in the runner's
  worker, and the pool sources, whose shared clients then ask it.
- `stand-in-fetch-preload.js` runs the real command line,
  `bin/end-user/crypto-price-filler.js`, in a
  child process against a stand-in MEXC, and a stand-in ping of CoinGecko that takes the one key in `stand-in-coingecko-key.js`.
- `summ-stand-in-web-preload.js` runs the real command line of the Summ
  price filler, `bin/end-user/summ-price-filler.js`, in a child process
  against a stand-in web: GeckoTerminal's pools and candles, at either of
  its apis, from a table of prices by contract, or of a token's own minute
  candles, paged as GeckoTerminal pages them; no pair listed at MEXC;
  and a 404 from every other service. It records the urls asked, thread
  by thread, since the any-time script's sources run in a worker.
- `stand-in-terminal-preload.js` makes a filler run in a child process
  take its stderr, a pipe, for a terminal, so it prints its warnings in
  their colors ([Colors](#colors)).
- `full-disk-preload.js` makes each file a command line, run in a
  child process, writes with Node's `fs.writeFile` or `fs.writeFileSync`
  fail as on a full disk: the file is opened as the write asks, which
  empties a file written over, and the write then fails with ENOSPC.
- `regression-runs.js` holds the settings, stand-in answers, times and
  runs that the regression tests share, as do the tests of what
  CoinPaprika gives without a key (`tests/coinpaprika-key.test.js`):
  answers for MEXC, CoinGecko and CoinPaprika, and for HEX on PulseChain with a GeckoTerminal candle whose low is 0 (`answerHexWithALowOfZero`), the committed token list with the tests' own entry for XTM, which names MEXC's symbol XTM (`tokensWithMexcXtm`), which every run of the command line takes unless a test gives a list of its own, and the token list's module stood in with it, for a test file's `vi.mock` (`supportedTokensWithMexcXtm`), a time as a cell writes it (`cellTime`), a stand-in for the script's clock (`dateAt`), the time a child run that opens a saved key may take (`KEY_RUN_TIMEOUT_MS`, 30 seconds, which `tests/coingecko-api-key.test.js` shares too), since opening one turns the password into the key's encryption key by 600,000 rounds of PBKDF2 ([the key store](architecture.md#the-key-store)), the path of the repo's copy of Summ's template and a row summ-csv takes (`SUMM_TEMPLATE`, `SUMM_ROW`), the command line run over one row in a child process, or
  in a folder of the test's own with the stand-in settings (`runIndexIn`,
  for `tests/regressions-command-line.test.js`), backfill's command line
  run on a CSV with a gap, with settings of the test's own (`backfillIn`,
  `CSV_WITH_A_GAP`, which `tests/backfill-file.test.js` shares too), a
  program run in a child process that asks the runner to open two scripts
  it refuses (`runProgramOfRefusedScripts`), and a
  call run with the computer's time zone set to
  another. A run's settings files of the test's own, the tool's
  `config.json` (`FILLER_CONFIG`), its token list (`FILLER_TOKENS`) and
  the any-time script's `config.json`, which its Node version reads at the
  script's tool folder's path, `fetch-from-any-exchange/`, in the folder
  of the user's own files, here the tests' own (`EXCHANGE_CONFIG`),
  reach the tool through the repo's shared preload of stand-in settings
  (`lib/stand-in-settings.js`), so a test never reads or writes the
  owner's settings.
- `log-lines.js` reads the lines the tool prints through the seam of its
  log, `utils/log.js`, a mock function in place of the console's log until
  the test ends, so no test replaces `console.log`.

### Test Files

Each test file and helper, by folder. `test/repo-checks.test.js` checks
that this file, or `CLAUDE.md`, names every one.

**The top folder's** (`test/`):

| File | What it covers |
| ---- | -------------- |
| `actionlint.test.js` | The actionlint runner's command line (`actionlint/`), against archives built in the test: the kept program run on the files given, with its exit code; `--check`, which runs nothing; a program that cannot be had; and the release `actionlint/release.js` pins. |
| `address-styles.test.js` | `lib/address-styles.js`: an EVM address in any letter case, a mixed case whose EIP-55 checksum fails among them, and an EVM transaction hash, taken, and what each refuses; an SVM address and an SVM transaction signature, taken by the bytes they decode to, and what each refuses; EIP-55's case written, whatever case an address comes in, and taken only as written; an address's canonical form, and the form a request names it in; and the two styles by name, each with its checks and the canonical forms of its addresses and hashes. |
| `api-key-store.test.js` | The key store (`api-key-store/`): keys encrypted with a password, saved with their types, opened, and read from key files; the key file held to its schema as it is read and before it is written, its order of priority among them, with no value of a key's entry quoted; the prompt for secrets, which keeps each answer piped in for its question; and the keys and types the key holder keeps for a run, its order of priority for each job, historical when none is named, and an order or a job it refuses; and an order of priority saved for each job, keeping the other's, with an earlier single list read as the historical order. |
| `apps-script-build.test.js` | The build step, `npm run build apps-script`: its questions, the file it gives, and where it puts it, the install it offers when there is no clipboard tool among them; and the address checks of `lib/address-styles.js`, compiled into a part of their own, which the loaded file's `getTokenCurrentPrice` reads, and the packages that part ships, held as dependencies. |
| `apps-script-services.test.js` | The runner's Node versions of the Apps Script services, the cache keeping a value the script gives no time for as long as the runner's shipped defaults say. |
| `ask-line.test.js` | `lib/ask-line.js`: a question written, and the line typed given, or null when the input ends first. |
| `built-script.test.js` | The joining of the built file's parts into one Apps Script project, on short scripts. |
| `calendar-day.test.js` | `lib/calendar-day.js`: the start of a day and of the day after it, in UTC and in a time zone each case names: America/New_York's days of summer time's start and end, 23 and 25 hours long, and America/Havana's, whose clock skips midnight on one and reaches it twice on the other; a day a zone skips whole; a day the calendar does not have refused, and a zone the helpers do not take. |
| `clipboard.test.js` | `lib/clipboard.js`: the clipboard tool found for each platform and session, the package that holds one named, a command found on `PATH`, and the copy. |
| `closed-output.test.js` | `lib/closed-output.js` and `helpIntoClosedPipe`: a command line that calls the helper ends with its exit code and writes nothing to stderr when its output's reader has closed the pipe, and one that does not shows the stack trace the check looks for. |
| `command-line-help.test.js` | Every command line's help, `--help` and `-h`, and its help into a closed pipe; the list of command lines held to the repo; the checks of `lib/command-line-help.js`, a command line's own environment laid over the one its help runs in among them; and each command the package on npm gives an end user, each program of `bin/end-user/` and the Summ CSV writer, naming that command in the help it answers from a clone. |
| `config-file.test.js` | A Node version's config file read, with and without its schemas; its shipped defaults read, and refused when they leave out a config object or a field the schemas name, or are missing; the config file laid over them, field by field; the command line and the open function running a script on the shipped defaults, in place of the values written in it, with `--config`'s values or the config given laid over them, on `test/fixtures/runner-check.gs`; the command line's `--verbose`, which prints each line the script logs, marked with its level, a line of the level warn in LP Ranger's colors of a warning at a terminal ([Colors](#colors)); and the opened keys laid over its values. |
| `config-schemas.test.js` | The runner's check of a Node version's schemas of its script's config objects (`configSchemaProblems`), on a small script, `test/fixtures/config-schema-check.gs`; the check run on each Node version's `CONFIG_SCHEMAS`, its script loaded as the build joins it; each Node version's shipped defaults, the `config-example.json` at the path in the repo of the `config.json` it reads in the folder of the user's own files, held to its schemas and to the values written in its script; the apis and headers the key store checks CoinGecko's keys at held to those the any-time script sends each type of key to; the any-time script's order of priority, as committed, held to the order the top `config-example.json` lists its services in; the current-price script's committed order for current values, `priceServices.current`'s; and a config.json refused for a field read as it loads, an api key, or a value of the wrong kind. |
| `crypto-price-fetchers-menu.test.js` | The menu (`src/crypto-price-fetchers-menu.gs`), against a spreadsheet held in memory: among the rest, ⚙️ Settings after the items that run cells and before the pages, and Clean up errors, which runs the cells that show the quota's message or a message of the builds whose timer retried busy cells; the menu runs with its Settings dialog's file and the price scripts' files, the current-price script's two among them. |
| `crypto-price-fetchers-settings.test.js` | The Settings dialog (`src/crypto-price-fetchers-settings.gs`), against a spreadsheet held in memory: its page, which shows the settings as shipped or saved; its save, which refuses settings with a problem, naming each, and sets the triggers of the person who saves by them; the triggers each menu item makes, which remove the timer of earlier builds, as that timer's first run does; Refresh on Open, which refreshes the prices now once they are as old as the age chosen; Auto-refresh, which refreshes them at its interval; neither while the price scripts keep a refusal for Apps Script's daily quota; the prices' age, kept by a refresh that reaches every cell; Last Good Price, whose tab and column a save checks, and which each run ends by copying good prices into, never over a formula or text; and useBestPrice. |
| `crypto-price-fetchers-tests.test.js` | `test`, the one test to run in Apps Script (`src/crypto-price-fetchers-tests.gs`), under Node with the built file's other parts but DEX Screener's: each check that passes, and the sum; a coin no source knows passed when its answer comes from the cache; a check not checked, neither passed nor failed, when its call gets the busy message or the daily quota's, as when Apps Script refuses every request; and a check failed when its call gives any other message, or throws. |
| `crypto-price-fetchers-settings-refreshes.test.js` | The Settings dialog, part two: a refresh cut short, gone on with by the next refresh from the first cell it left to the last, which keeps the prices' age, the refresh after it starting at the first cell; Refresh on Open and Auto-refresh running no cell while another refresh holds the document lock; Auto-refresh passing over prices younger than its interval less a minute; and each person's triggers, one of each, the timer made again at the saved interval. |
| `crypto-price-fetchers-settings-page.test.js` | The Settings dialog's page, run in jsdom: each setting's box turning its fields on and off; Save, which sends the settings as the page shows them and keeps its buttons off until the script answers, then closes the dialog or shows each problem; and Cancel. |
| `crypto-price-fetchers.test.js` | `bin/end-user/crypto-price-fetchers.js`, the Node version of the script of current prices, its settings file, `crypto-price-fetchers/config.json`, in the folder of the user's own files, and its command line: `current-price` among its commands, which gives the ranked services' value, a symbol's from the repo's token list, and takes an EVM address whose EIP-55 checksum fails, through the address checks the runner hands the script, asking for it in lower case; and the help of each price command, `current-fdv` among them. |
| `current-services-check.test.js` | `util/dev-tools/current-services-check.js`, the developer's check of the ranked services against the real ones, run here against a stand-in web: each service's numbers side by side for each token and value, with their spread; the waits after a call that sent a request; the marks of prices more than 5% apart and of a stablecoin's more than 2% from $1, with exit code 2; the requests of a service that gave no number; the services and tokens its options name; and the options it refuses, asking nothing. |
| `dex-prices-geckoterminal.test.js` | The GeckoTerminal client, part one: its settings, the budget of requests every caller without a key shares, a token's facts and pools, the token's side of each matched in any letter case and asked for in lower case, and the pools to read a past price from, deepest first. |
| `dex-prices-geckoterminal-candles.test.js` | The GeckoTerminal client, part two: a pool's candles, page by page, and the candle and price of a time; and a pool's candles nearest a time, the one before it and the one after it, sought in windows of 1000 minutes at most, within a limit, a candle of a minute not over left out, and a page answered 401 read as out of reach. |
| `dex-prices-geckoterminal-paid-key.test.js` | The GeckoTerminal client, part three, given a key of one of CoinGecko's paid plans: its requests to CoinGecko's Pro api at GeckoTerminal's paths, with the key in a header and never in a url, in the settings' JSON or in an error; GeckoTerminal's own api, with no key header, for no key or null; a key that is not text, or is empty, refused; a 401 for candles read as a page out of reach; its own budget of 250 requests in any 60 seconds; `fetchCandles` paging past 180 days, with day pages of 180, and keeping the 180 days for settings made by hand that name no history; and the key store checking a paid plan's key at the same api and in the same header. |
| `dex-prices-dextools.test.js` | The DexTools client: a token's price now, asked at the plan's path, an EVM token named in lower case, with the key in its header only, a 429 waited out, the errors it throws, which never name the key, and its time limit, against a stand-in server that never answers. |
| `dex-prices-moralis.test.js` | The Moralis client: the block a chain had at a time, a token's price at a block, the pairs that trade a token, read page by page up to 10 pages, the pick of the deepest active pair that lists a token first, and a pool's candles, read page by page and given oldest first, with the token Moralis priced; each address a request names in lower case, and each one given in EIP-55's case. |
| `dex-prices-web-request.test.js` | `dex-prices/web-request.js`: a request sent again after each wait while the service answers 429, each try with its time limit. |
| `dex-screener.test.js` | DEX Screener's part of the build: its files downloaded at one commit, checked against their SHA-256, and compiled, from stand-in sources. |
| `fetch-on-own-connection.test.js` | `lib/fetch-on-own-connection.js`, against a server on the computer itself: a new connection for each request, a redirect's included; a redirect followed, up to 20; a request, and its connection, ended when its signal aborts, with the signal's reason thrown; a try stopped at its time limit and the next on two connections; a connection broken partway; answers of status 404 and 204; and a url neither http nor https refused. |
| `file-to-read.test.js` | `lib/file-to-read.js`: a path at which a file is given back; an empty name, a path at which no file is and a folder each refused, in the words commander prints after the option's name. |
| `file-to-write.test.js` | `lib/file-to-write.js`: a good path given back, its folder left as it was, and a file already there that can be written over, left as it was; an empty name, a missing folder, a folder and a link that leads nowhere refused, each with its words; a file that cannot be written over, refused with the system's code, a test skipped as root, whom no file's modes stop; and a file in `/proc`, refused with the system's code, a test skipped on a system without `/proc`. |
| `files-left-in-clone.test.js` | The user's files a clone kept (`util/migration/files-left-in-clone.js`), in clones made in temp folders: those found, the problem that names them, given for every run but a help's (`leftInCloneStop`), their move to the folder of the user's own files with each file's text and mode, a second run that moves none, and a move refused whole when a file is there already; the migrate program's command line (`runMigration`), its words and its exit codes; the preload that hides the files from the tests, with a stand-in still found; the folder of the user's own files (`lib/own-folder.js`); git's ignoring of each file the list names at its place in a clone; and the stop of each of the seven programs that read the user's files, with exit code 1 and the file and the migrate program named, which a help run passes. |
| `format-date.test.js` | `Utilities.formatDate` under Node. |
| `get-price-of-any-crypto-at-any-time.test.js` | The any-time script's Node version, and its command line. |
| `github-project-deps.test.js` | The versions tool, part one: the refs it sets and its runs. |
| `github-project-deps-files.test.js` | The versions tool, part two: the package.json files a run reads, and what the package ships for the bin. |
| `help-page.test.js` | The pages the menu's User Manual, How To Get Started and Help items show, and the Canonical Blockchain Names, which the table in `crypto-price-fetchers/README.md` and the User Manual's last section give as the script's `CURRENT_CHAINS` does. |
| `home-folders.test.js` | `lib/home-folders.js`: a project's folder of settings in the one `XDG_CONFIG_HOME` names when that is an absolute path, else in `~/.config`; the process's environment and Node's home folder read when none is given; and a project's name that is not one folder's name refused. |
| `http-url.test.js` | `lib/http-url.js`: an http or https url taken, anything else refused. |
| `install-scripts.test.js` | That `allowScripts` in `package.json` allows or refuses every package the lockfile marks as having an install script, so npm 12 skips none it has not been told about. |
| `key-manager-help.test.js` | The key manager's help run from a clone of a project whose package names the command npm links to the manager: each help, the top one and each command's, naming that command before its examples. |
| `key-manager.test.js` | The key manager, which saves a CoinGecko key with the type CoinGecko takes it as, gives a typed password three tries and one in `API_KEYS_PASSWORD` a single one, and names a key file its schema refuses rather than blame the password, and this repo's `bin/end-user/manage-api-keys.js`, which asks for the order of priority of each job in turn, the historical one with a note that with a paid plan's CoinGecko key, ranking CoinGecko ranks GeckoTerminal too; the owner's `config.json` read, and the key file kept, in a project's own folder; and, in a package npm installed, the package's command in the usage line, the examples and the messages, with the unlock script by its full path, and no sentence of the command npm installs, which a project whose package names no command gets neither. |
| `key-prompts.test.js` | The flows that open the saved keys with one password, a saved CoinGecko key checked as its saved type alone, and save a key once its service takes it, with a password typed in three tries at most; and the commands their messages name (`keyCommands`): npm's, typed in the project's top folder, for a project run from a clone, and, for a package npm installed that names its command, that command and its unlock script by its full path, quoted for the shell where it must be. |
| `key-ranking.test.js` | The services' order of priority (`api-key-store/key-ranking.js`): the order typed, read as the services' numbers; the question, which saves the order typed, or the one shown for Enter alone, asks again on an order it refuses, and shows, below the list, the note a project gives for a service listed; a project's order, the one saved when it ranks exactly the services the project's `apiKeys` lists, else the order of that list, given with the keys a program opens; and the manager, which asks for an order when none is saved, as it lists the keys or sets one, though not once the password is refused, and changes it on `rank`; and, for a project whose settings name `priceServices`, an order for each job, the one listed until one is saved, an earlier single list read as the historical order, both given with the keys a program opens and kept for the run, each asked for in turn and saved under its job, with the notes given under the job's name. |
| `key-services.test.js` | The key store's services (`api-key-store/services.js`): each service's check of a key, CoinGecko's as each of its two types of key, each at its own api and in its own header, and a service found by its name. |
| `load-apps-script.test.js` | A Sheets script loaded into a `vm` context, configured and called, in the test's thread; a config value refused when the script's object has no such field or holds another kind of value there. |
| `lxd-package.test.js` | The system test of the package, where LXD can run a container: in a fresh Ubuntu 24.04, with npm 12, the gate passing in a copy of the repo after `npm ci`; the package's archive installed as the computer's commands, each answering `--help`, `run-zizmor` and `run-actionlint` checking a workflow from their pinned releases, the programs of `bin/end-user/` running in a folder of the user's own, `crypto-price-fetchers` giving a sea creature size, `crypto-price-backfill` filling a file's gap, `getPriceOfAnyCryptoAtAnyTime` refusing a time zone its script does not know, and the key manager's `check-password` naming the unlock script the package installed, which, sourced by bash at its path in the folder `npm root --global` prints, answers `--help` and keeps a password the installed key manager then takes, and none writing in its own folder; and the archive installed as another project's dependency, every package from npm's registry, none with an install script waiting on its review, two of its exports importing there, and its `run-zizmor` answering `--help`; and, in a second fresh container, `npm install crypto-price-fetchers` in a new project installing the version npm's registry gives as `latest`, every package from the registry and none with an install script waiting on its review, its exports importing, each of its commands answering `--help`, and its runners of zizmor and actionlint checking a workflow. |
| `lxd-system-test.test.js` | The steps of a system test that need no LXD (`lib/lxd-system-test.js`), so they run on every computer: why LXD cannot run a container, on macOS and Windows, without `lxc`, where `lxc info` fails, or where it gives no answer within its limit, and the line a system test prints then; the arguments of `lxc` that run a command as root and as the container's user; the command that writes a file there; a step's run, its exit code, its output, its input, its limit and a failure's message; the newest release of a major version of Node, from a stand-in for nodejs.org; npm's major version in a repo's `ci.yml`; and the packages a lockfile holds that do not come from npm's registry. |
| `message-of.test.js` | `lib/message-of.js`, and that the package ships it. |
| `migrate-to-current-price-functions.test.js` | `util/migration/migrate-to-current-price-functions.gs`, loaded into one project with the menu's and the price scripts' files, against a spreadsheet held in memory: each call of `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV` renamed, in any letter case, in every tab, its arguments kept; a longer name and text in quotes left as they are; only the changed cells written; what it says; and its preview, which writes nothing. |
| `new-file.test.js` | `lib/new-file.js`: null for a folder that takes a new file, which it leaves as it was, and the system's code for `/proc`, which refuses one even to root, whose check of modes passes it, which the test shows when run as root; a test skipped on a system without `/proc`. |
| `no-keys-preload.test.js` | `test/helpers/no-keys-preload.js`: a process it is loaded in, and a program that process starts, hold no `API_KEYS_PASSWORD`, and a key file and a project settings file of the tests' own; they find no file of the user's a clone kept, and name a folder of the user's own files that is never written; and the `test` and `test:coverage` targets load it. |
| `no-or-default.test.js` | `eslint-rules/no-or-default.js`, the lint's rule against a default made with `\|\|`. |
| `package-exports.test.js` | Every module the package exports, loaded by the package's name, as a project that installs this repo loads it, and shipped; each program of `bin/end-user/` given as a command, the key manager's by `KEY_MANAGER_COMMAND` (`lib/own-folder.js`); each command's start file, whose first line has the system run it with Node, shipped with every file of the repo's own it loads and every file that code names, its imports all named by the dependencies; and only files git keeps shipped. |
| `no-secret-logging.test.js` | `eslint-rules/no-secret-logging.js`, the security lint's rule against printing a name that may hold a secret. |
| `option-conflicts.test.js` | `lib/option-conflicts.js`: a typed option that conflicts with one a settings file sets refused, naming both and the file; the settings file's option alone, or the typed one alone, passed; and two typed options left to commander, which refuses them as it parses. |
| `os-dependencies.test.js` | The install of the operating system's programs (`install/os-dependencies.js`): a clipboard tool already installed, none needed with no desktop session, xclip or wl-clipboard installed with Homebrew, Homebrew recommended and apt asked for without it, a package left to be installed by hand, an install's exit code; `runAtTerminal`; and the command line's exit codes. |
| `pinned-release.test.js` | The steps both runners share (`lib/pinned-release.js`), against archives built in the test: the archive for a system downloaded and refused unless its SHA-256 and its program's match the pinned ones, a download that fails at once on a status other than 200, and one tried again, three tries in all, when a try has no answer in time, the tar file read, the program kept and checked on each run, every archive checked, and a run's exit code. |
| `project-keys.test.js` | A project's key list (`api-key-store/project-keys.js`): from its shipped `config-example.json`, or from the owner's `config.json` in its place, or from the file `PROJECT_CONFIG_FILE_PATH` names in place of that one; the refusals of either list, and of a key of the owner's file the shipped defaults do not hold, such as a misspelled `apiKeys`, while one they hold is taken; a key a program uses that the list leaves out refused before any key is opened; the key file's name, which `API_KEYS_FILE_PATH` may give, and git's ignoring it; this repo's own list, in the order the key manager numbers the keys in; and a project's `priceServices`, read for each job, a job's list of the owner's file in place of the shipped one, and refused for a service its job does not have, a service named twice, a job no service does, or in the owner's file when the shipped defaults name none; and the owner's `config.json` and key file in the folder a project names for them, apart from its top folder, where `unlockProjectKeys` opens the keys and names that `config.json`. |
| `readme-banner-caption.test.js` | The README's banner and the listening page ([The Listening Page](#the-listening-page)), held to the caption's files in `assets/readme-banner-caption/`: the picture a JPEG file the repo keeps in `assets/images/`; its alt text the caption, which is the gloss's English, the words that introduce the Sindarin and the gloss's Sindarin; the same caption beneath the picture, in two paragraphs in italics, and then the link, in the words of the page's heading, to the repo's site on GitHub Pages; the page in `pages-site/` showing that caption, its Sindarin marked as Sindarin, and playing the MP3 file the folder keeps, which holds no other file; and the caption's files themselves, each sentence with its literal reading, each word of the sentences in the record of words and no other, and the names' sounds given for words of the sentences alone. |
| `repo-checks.test.js` | `lib/repo-checks.js`, on repos made in temp folders, and this repo held to it: its EVM addresses in EIP-55's form, its npm targets and test files named in the docs, its docs' links, pointing at the files, folders and headings it keeps, and the paths in their code spans that start at the doc's own folder, at the files and folders it keeps, and no `config.json` git keeps, with a `config-example.json` beside each `config.json` the `.gitignore` names; the README's table of api keys in the order the top `config-example.json` gives; and the README within its first 65,536 characters, all of it that npm's registry keeps for the package's page. |
| `run-apps-script.test.js` | `openAppsScript`: a Sheets script run in a worker thread, with its web requests done on the caller's thread; and the runner's shipped defaults, a minute for a request and Google's 600 seconds for a cached value, read from `apps-script-runner/config-example.json`, with the comment beside the cache's time, the time limit a file of them holds given to a request when the caller gives none (`readOptions`), and refused when they leave a value out or give a time limit Node's timers cannot keep; and the libraries a script reads as globals, each a module's functions the worker hands it, refused when one is no list of libraries or its module exports no function of a name given. |
| `run-programmatically.test.js` | The examples of the package's use from a program, in [`docs/run-programmatically.md`](run-programmatically.md), which the README's [Run Programmatically](../README.md#run-programmatically) links: the install, and one block of JavaScript for each use, which imports only the subpaths `exports` names and only names those modules export, loaded by the package's name; and the examples that ask no service on the web and open no key, run as pasted in a temp folder whose `node_modules` links the package and commander: a Summ csv file written, a Sheets script's function run, the owner's settings laid over the shipped defaults, a command line that writes a file's line count and refuses a file that is not there, the two lint rules in an `eslint.config.js`, and the test helpers run as a test file of a project made in a temp folder. |
| `script-libraries.test.js` | `withoutBigIntLiterals` (`build/tools/apps-script-build/script-libraries.js`): each BigInt literal written as a call of BigInt that gives the same value, a string, a template and a computed key left as they are; a literal used as a key refused; and none left in the file the build gives, on the stand-in project. |
| `settings-file.test.js` | `lib/settings-file.js`: a settings file's JSON object read whole; a missing file giving no settings unless it is required; a file it cannot read, one that is not JSON and JSON that is no object refused, naming the file; each EVM address of a file, a value or a key, handed on in EIP-55's case, and an object that names one address twice, in different letter cases, refused; a file its schema finds problems in refused, listing every problem; settings about to be written held to their schema by the same rule (`checkSettings`); and a tool's two settings files (`readLaidSettings`): the shipped defaults, refused when they leave out a setting or a field of a group, though not a comment, with the owner's file laid over them, a setting replaced whole and a group field by field, the owner's file refused for a key the schema does not name or a value of the wrong kind, and missing when it is required, and either file read alone; and a setting the shipped defaults may leave out, which is held to its kind when they hold it. |
| `settings-schema.test.js` | `lib/settings-schema.js`: a schema compiled strict, with the shared formats and a project's own; every problem in a file named at once, in the words of its kind; a value no shape of a choice fits refused in one line; a key another needs named missing; a key its object's `propertyNames` refuses named as the key; a value whose schema is `writeOnly` never quoted; the kinds of a time limit and of a wait, up to the longest Node's timers keep; the kind of a token's contract, an EVM address in EIP-55's case or an SVM address; the kind of a time zone, named in full, or UTC; and an option parser made from a kind. |
| `stand-in-settings.test.js` | `lib/stand-in-settings.js` and the preload it names: a program run in a child process with the preload reads the text a test gives for each file it names, and `existsSync` tells it the file is there, whether the computer holds the file or not, through a link to its folder or by `readFileSync` or `existsSync` imported by name, and it reads and finds every other file as the computer has it; and the preload and its variable named by full paths. |
| `summ-csv.test.js` | The Summ CSV writer, part one: a header's columns, the rules a row must pass, among them the hashes and addresses of a row held to its chain's style, an EVM address taken in any letter case, a mixed case whose checksum fails among them, and an SVM chain's held to the bytes they decode to; and the text of a file, each address in EIP-55's case and each hash in lower case, whatever case a row gives them in. |
| `summ-csv-values.test.js` | How the Summ CSV writer turns a row's values into the text of cells. |
| `summ-csv-files.test.js` | The Summ CSV writer, part two: the template it reads; the settings it ships, PulseChain in the EVM style, with DAI priced by the DAI bridged from Ethereum, Solana, under both of Summ's names, and X1, in the SVM style, each chain's reference tokens found in the token list, on the chain, and the refusals of their schema; the file it writes, its command line, and what the package ships for it. |
| `page-colors.test.js` | That every CSS color of the repo's pages, the listening page's, the Settings dialog's and the help page's among them, is one of CSS's named colors or a mix of them, never a hex code or a color by its numbers, read from each value of a declaration in a file git keeps that may hold CSS, so a selector such as `#message` is never read as a color ([Colors](#colors)). |
| `terminal-colors.test.js` | `lib/terminal-colors.js`: a line of a warning in bold Black on Road Sign Yellow, LP Ranger's colors of a warning, for a terminal, and plain for a file or a pipe; `printWarning`, each line of a warning on a line of its own, colored apart at a terminal, an empty line plain; and no JavaScript file of the repo but the tests calling `console.warn`, which would print a warning plain ([Colors](#colors)). |
| `time-zone.test.js` | `lib/time-zone.js`: a zone's name matched in any letter case, a region's current name taken as the listed zone it resolves to, and an abbreviation, an offset and a name the platform does not know refused; the option parser's words; and the platform's zone, read in a program started with the zone named in `TZ`, null when the platform names none the list takes. |
| `time-limited-fetch.test.js` | `lib/time-limited-fetch.js`: an answer read in full, a server that never answers and one that stops in its body, each given up on at the limit with an error naming the service, a caller's own signal that aborts the request, an answer with no body, and a limit that is no whole number of milliseconds, or is below 1, refused. |
| `unlock-api-keys.test.js` | `bin/unlock-api-keys.sh`, in bash, and in zsh when `UNLOCK_SCRIPT_IN_ZSH` is 1, as [In zsh, by Hand](#in-zsh-by-hand) runs them: sourced, the password it keeps or refuses, the status it returns, which says which, and its help, which asks nothing, and which a copy in a folder laid out as npm lays out a package it installs, sourced by its full path from another folder, gives the same, with the forms installed from npm; run as a program, that it says to source it and stops with exit code 1. |
| `zizmor.test.js` | The zizmor runner's command line (`zizmor/`), against archives built in the test: the kept program run with `--offline`, the severity asked for and the inputs, with its exit code; a severity zizmor lacks, refused before anything is downloaded; `--check`, which runs nothing; and the release `zizmor/release.js` pins. |

Its helpers (`test/helpers/`), besides those the paragraphs above name:
`menu-script.js`, which loads the menu's three files, the price scripts' and
the test to run in Apps Script against the stand-in spreadsheet, with a
stand-in web a test may give, for the menu's, the Settings dialog's and
that test's tests; `apps-script-build-run.js`, the stand-in project of the build step's
tests, with a key file of its own, and a run of the build in process,
with stand-ins for the clipboard, the installs, the questions, DEX
Screener's part and the services' checks of the keys;
`captured-output.js`, a stream stand-in that keeps what is written to it,
for the tests of the command lines; `child-environment.js`, the
environment a test gives a program of this repo it starts, the terminal's
without `API_KEYS_PASSWORD` and with a key file and a project settings
file of the tests' own that are never written, and the environment a
test hands the key store in its own thread, with the same two files
unless it names its own (`keyStoreEnvironment`); `stand-in-mexc.js`, which answers a request for candles
with every candle that opens in the window asked, up to the request's
limit, or with none; `stand-in-exchanges.js`,
the answers of MEXC, CoinGecko's public api and its Pro api, and
CoinPaprika's paid server that the tests of the any-time script's Node
version give its requests, each for one case; `key-manager-runs.js`,
the stand-in project, services and prompt of the key manager's tests, and
a run of the manager whose question of the order of priority answers
from the test, so no run reads the terminal; `release-archives.js`, the
stand-ins of the releases the runners of actionlint and zizmor download:
tar archives built in the test, their SHA-256, and a fetch that serves
them; and `packed-files.js`, the files `npm pack --dry-run` lists for the
repo's package, which the tests of what the package ships read, from the
JSON npm 12 prints, or npm 11.

**crypto-price-filler's** (`tests/`):

| File | What it covers |
| ---- | -------------- |
| `backfill-cli.test.js` | `backfill.js`'s command and run, which `bin/end-user/backfill.js` starts, with stand-ins for `fs` and `loadConfig`. |
| `backfill-file.test.js` | The file `backfill.js` writes: written whole, with exit code 0, when the program reading its lines has stopped reading; left as it was, the error naming it, when it cannot be written, as on a full disk; a new file for `--output`; and the permissions, the link and the cells of a file written over, kept. |
| `backfill.test.js` | `utils/backfill.js`: the bracketing prices of a run of rows marked `Error`, the fill, the totals, a blank price left as it is, and `backfillChoice`; `takeBackfillSettings`'s refusals are in `regressions-command-line.test.js` and `regressions-backfill.test.js`. |
| `cache.test.js` | `utils/cache.js`, the cache held in memory, with each entry's expiry, aged through the cache's clock (`setCacheClockForTests`). |
| `coingecko-api-key.test.js` | The command line, `bin/end-user/crypto-price-filler.js`, opening the saved CoinGecko key before it prices anything. |
| `coinpaprika-key.test.js` | What CoinPaprika gives without a key: the any-time script's CoinPaprika source, which gives no average, high or low and asks nothing for one, and the cell, which says CoinPaprika needs a key, for a past day or today, or no source has a price for GridCoin; and `utils/coinpaprika-key.js`, the question a run for a high or a low asks when no CoinPaprika key is saved: not asked for close, for GridCoin, whose entry names no CoinPaprika id, for another token with none, or with a key saved; the run going on at y, and stopping at Enter, at n and at an input that ends; the question asked again after an answer it does not take; and the command line, which says why and stops with exit code 1 before any price is asked for, or goes on and writes its file. |
| `columns.test.js` | `utils/columns.js`: the columns a file needs, which the settings' `INPUT_COLUMNS` name, found by the text each name holds, with the tool's own `$usd amount` passed over; and both command lines, which stop with each column a file lacks and where the README lists its columns, crypto-price-filler's before it asks any price, and backfill's leaving the file as it was. |
| `exchange.test.js` | `sources/exchange.js`: the any-time script's price sources, opened once per run with the run's keys and order of priority, and closed at its end. |
| `far-apart-prices.test.js` | `utils/far-apart-prices.js`: a token's UTC days whose highest price is the setting's number of times the lowest, or more, found with the two, each token and day kept apart and a time no source priced passed over; and the warning, which names the setting and, for each day, the two prices in plain decimals, their times, where the file holds them, their sources, and how many times the lowest the highest is. |
| `geckoterminal-source.test.js` | `sources/geckoterminal.js`: a token that trades in pools, priced from the GeckoTerminal candle that holds a row's time, asked as the newest candle that opened before the period's last second, of the token's pools in turn, deepest first, whatever they traded in the last day, each pool's minute candle, then its hour's, before the next pool's, a pool whose request fails, with a 401 or any other error, passed over for the next and not asked for its hour, and null only once the last pool fails too; with a paid plan's CoinGecko key, through CoinGecko's Pro api with the key in its header, and with a Demo key, through GeckoTerminal's own api; and the verbose line that names CoinGecko's Pro api when it refuses a candle out of reach; and the mean of the closes of the nearest candles before and after a time, of the first pool that has both within `GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES`, a pool with one only, past the limit, or whose request fails passed over, null when none has both, and the verbose lines that say how far each pool's candles were. |
| `index.test.js` | The command line's helpers, the reading of a date in a time zone, and the command line, `bin/end-user/crypto-price-filler.js`, run as a program. |
| `mexc-pairs.test.js` | The pair the any-time script finds for a coin in MEXC's list of pairs, asked for once and kept for 6 hours, as is the answer that MEXC lists none; and nothing kept when the request for the list fails, or its answer lists no pair. |
| `mexc-windows.test.js` | The windows the any-time script asks MEXC for: the minute, or for an older time the hour, and, when nothing traded in it, each window up to the year, whose average of high and low then answers; and, when MEXC gives no candle of the hour, the climb when it gives one of the day before, or no price when it does not. |
| `moralis-source.test.js` | `sources/moralis.js`: a token that trades in pools, priced by Moralis at the block its chain had at a row's time. |
| `price.test.js` | `sources/price.js`: the sources asked in the order the Sheets script's rule gives, each skipped when the token names no id for it, the pool sources of a token whose `pools_from` names another, such as PLS, asked for that token's pools, and the cache; and the mean of the nearest candles, asked last, for the close only, once no source gave a price, never after one did, skipped for a token with no contract or network, and kept in the cache with its name. |
| `progress.test.js` | `utils/progress.js`, the progress bar. |
| `regressions.test.js` | The fixed bugs of the tool and its Sheets script, among them a source's answer of 0, such as a candle's low, passed over for the next source's price; a file written directly in a tool's `output/` folder, which git ignores, as it does one in `output/csv/`; and the owner's files in the tools' `input/` and `output/` folders, at any depth, each kept out by a `.gitignore` of the folder's own and not the repo's top one (`gitIgnoredBy`), but those `.gitignore` files. |
| `regressions-backfill.test.js` | The fixed bugs of backfill's command line, `backfill.js`: `BACKFILL_HIGHEST` taken from `config.json` when neither backfill flag is given; a backfill flag typed against the other backfill setting, the two flags typed together, or the two settings both true, refused, naming both, by backfill's command line, which leaves the file as it was; and backfill's runs with a flag beside its own setting, or with a setting alone. |
| `regressions-command-line.test.js` | The fixed bugs of crypto-price-filler's command line, `index.js`, and of what it shares with backfill's: their checks of a value, the settings they fall back to, a settings file or token list they cannot take refused as one error, a `config.json` of the any-time script that is not JSON ending the run before its first row, what `index.js` logs, `validate-parse` failing when node does not exit with code 0, the filler's `--output` required, a run without it stopped before the settings are read, and a `config.json` that holds `OUTPUT_FILE` refused; the settings laid under `--mode` and `--tz` when they are not typed; backfill leaving the rows that hold no data, such as a Total row, out of the fill and the grand total, and bracketing a block of `Error` prices with the nearest priced rows past them; a backfill flag typed against the other's setting refused by the filler's command line, which writes no file; `test:ci` and `test:debug` giving vitest their flags; an input file not found, or with no rows, named; exit code 1 when the program reading the log stops before the file is written; an output file the filler cannot write named, with the error, and exit code 1, with no stack trace; a file in a folder that does not exist refused as `--output`, by either command line, before it reads its input; a zone's current name, such as Asia/Kolkata, taken by `--tz`; a file already at the filler's `--output` stopping a run without `--replace`, before the input is read, and written over with it; a word neither command line takes refused; and, of the columns `Date (local)` and `Date (UTC)`, the UTC one read as the column of dates. |
| `regressions-other-command-lines.test.js` | The fixed bugs of the repo's other command lines: the Sheets scripts' Node versions', which name a time zone or a date the any-time script refuses, and a run on x1 with no `--pool`, before a key is opened or anything is asked, answer `--help` when node is started with the file's name without `.js`, and refuse a word past a command's arguments, asking nothing; the any-time script's settings, which refuse a `GENERAL_DELAY_MS` of 0; `npm run summ-csv`, which refuses a folder as `--out`, naming the option, before it reads the rows, and a word it does not take, writing nothing; the Summ price filler's, whose last line says it wrote 1 row, not 1 rows, for a file of one row; the key manager, which refuses a command it does not know, asking for no key, and asks for no order of priority once the password is refused; and `bin/unlock-api-keys.sh`, which finds the project's top folder when the shell's `CDPATH` lists `.`, its `cd` prints, or its `pwd` prints more than the folder, answers `--help` and `-h`, run or sourced, and returns 1 when it keeps no password. |
| `regressions-geckoterminal.test.js` | The fixed bugs of crypto-price-filler's GeckoTerminal source: no price from the minute not yet over, nor from the hour not yet over for a minute in which nothing traded; and a past price read from a pool that has the candle of the time, though none of the token's pools traded in the last day, or a shallower pool that did has none; and, while the hour is not over, the next pool's minute read, and no pool's hour. |
| `regressions-lib.test.js` | The fixed bugs of the repo's shared helpers in `lib/`: a file already there that cannot be written over, a test skipped as root, and a link that leads nowhere, each refused as commander parses the option that names a file to write; a schema compiled once, the words for an empty text and an empty list, the search for command lines, a time limit Node's timers cannot keep refused and a caller's own time limit passed on as the caller's error, the copy to the clipboard, which rejects, naming the exit code, when the tool exits without reading its input, and the questions at the terminal, which give each question its own line of the answers piped in together, null at once to a question asked after the input has ended, and a last answer with no line end, and give the key store's password prompt the line read past an answer; and the password prompt, which hands back once each line it read past its answers, nothing of a password piped in without a line end, once a line it read as the input ended, and nothing of a password it was stopped in with Ctrl+C; and the link check, which reads a code span as Markdown does: it takes no link from one, even one that runs over two lines or opens with two backticks, ends each with its block, as Markdown parses one, opens none at an escaped backtick, opens no block of code at a line that starts with a code span of three backticks, takes no link from an HTML comment that starts a line, and checks a link beside a code span. |
| `regressions-shared-code.test.js` | The fixed bugs of the code the projects that install this repo use: the runner's cache, which has `getAll`, `putAll` and `removeAll`, and its check of a config object against a Node version's schemas, as of a config file; the runner, which lets a program end once it refuses to open a script, such as one given as a web address or with a config that cannot be passed to it; the Summ csv utility, which refuses a time past the year 9999, as a time in milliseconds given for seconds is, and, told to replace a folder, leaves no file beside it, removes a new file it could not write whole, and lists the gas of one transaction on a second row with the other rules' problems, in one run; the key store's password prompt, which refuses at once a question asked after its input has ended; Moralis's block `null` read as no block, and a candle with a field Moralis gives as `null` dropped rather than read as 0; a request setting given as `undefined` keeping its default; GeckoTerminal's budget, kept when two calls wait at once, and its client's `tokenInfo` and `tokenPools`, which throw on a 401; and the security lint's `no-secret-logging`, which refuses a key printed through Apps Script's `Logger`, `tell` or `logv`, or inside a call, an object, `??`, `?:`, an array, a spread or `await`, or read through `?.`, and one inside a `new`, a tagged template, a key written as a string, an assignment or a sequence, and one printed through an assignment that adds to it or defaults it, or written as a template literal, while it passes a print in those forms of a value that holds no secret; crypto-price-filler's question without a CoinPaprika key, which takes an answer piped in after the key store's password; and the key manager, which saves a paid plan's CoinGecko key. |
| `regressions-sheets.test.js` | Fixed bugs whose tests run the any-time script in the test's thread: its pairs quoted in `CONFIG.QUOTE_CURRENCY`; and a time before MEXC listed a pair priced by CoinGecko, on an earlier day, before the first trade on the listing day, or, for a recent time, before it in the listing hour, while a time after it still climbs MEXC's windows, as does a recent time whose minute request fails or whose minute MEXC let go in the hour its minute candles begin in; a failed request for the day, which the script goes on past rather than take for no candle; a failed request for the day before, after a minute or an hour with no candle, for which CoinGecko answers, as it does for such a time on the listing day; a request with no response at all, which the next source answers; a call's waits for the lock and for requests refused as too many, within a custom function's time limit, with the busy message, kept nowhere, when no source gave a price; and a call cut short by refusals, by answers with a server error or a request timeout, or by requests with no response, after which CoinGecko is asked again, while its own lack of an answer is kept when only another source's request was cut short. Also CoinGecko's hourly prices kept for the time asked, not for its day, and the message that CoinPaprika needs a key kept for the cell, as no data is, so asking again asks nothing. Also a token that is not text, or is empty, answered with `Invalid token: …`. |
| `regressions-sheets-periods.test.js` | Fixed bugs of the period a price of the any-time script comes from, each test running the script in the test's thread: no MEXC price from the minute not yet over, the cell saying when to ask again, and `getPriceFromMEXC`, which crypto-price-filler calls, giving none, nor from the hour not yet over, for a minute in which nothing traded or one MEXC gives no candle of; for GridCoin, which MEXC is not asked about, the cell saying when CoinGecko's hours end, not the minute; no CoinGecko price for a time whose 24 hours are not over, the cell saying when to ask again once CoinGecko shows it prices the coin, and going on to CoinPaprika when it does not, or, when MEXC's request or the request for CoinGecko's prices so far was cut short, giving the busy message and asking CoinPaprika nothing; no CoinPaprika price from a UTC day not over, the cell saying when to ask again without asking CoinPaprika, no data for GridCoin, or the busy message when an earlier request of the call was cut short; and CoinGecko's close from its price at 00:00 UTC the next day, which ends the time's day, not asked for before 00:50 UTC that day. |
| `regressions-sheets-price-now.test.js` | Fixed bugs whose tests run the current-price script, with the menu, in the test's thread: a cell's own cache seconds outside 1 to 21600 refused with a message before any request, an empty cell taking the config's; each token's own FDV when two cells name one pool, and an answer kept for one cell's seconds never given to a cell with others; a pool named as text; the script's error message, not 0, for a request with no answer, whose time is still kept for the next call's wait, or for an answer with a status of 500 or above, from any of the script's four requests; a wait for the script lock of at most 20 seconds, after which a cell gives the busy message; the menu's Refresh, which runs again the cells that call `dexToolsGetTokenPrice`; the busy message, from each of the script's functions, when DexTools or x1.ninja refuses a request as one too many (429); and, of `getTokenCurrentPrice` and `getTokenCurrentFDV`, the ids of the token list's entry for the chain a cell names, when its address is on two chains, and DexTools' FDV read from every field `dexToolsGetTokenFDV` reads, its metrics' among them. |
| `settings-files.test.js` | `config.js` and `supported-tokens.js`: the committed settings and token list held to their schemas, committed settings that leave a setting out refused, a `PRICE_TARGET` or `TIME_ZONE` the tool does not take refused, the owner's `config.json` laid over the committed settings, `INPUT_COLUMNS` among them, set whole, and files with a key no schema names or a value of the wrong kind refused, listing every problem; and a token of an SVM chain, whose contract is its mint, taken, and a mint that is no SVM address refused; each live coin of an EVM or SVM chain the committed list holds priced from the token that wraps it on its chain, and each defunct one by MEXC, CoinGecko and CoinPaprika alone; a chain's own coin whose `pools_from` names the token whose pools price it taken, and a `pools_from` that names no token of the list, or a token that names no contract, or beside pool facts of the token's own, refused, listing every problem; and `GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES`, 4320 as committed, with 0, a fraction and text refused. |
| `source-priority.test.js` | The order sources are asked in: the Sheets script's rule (`sourcesInPriority`), which asks the sources that take a key in the order of priority and each that takes none next to its family's; the sheet's sources with CoinPaprika ranked first, asked first, passed over when it needs a key, and making a cell wait while its day is not over; the sheet's prices kept apart for each order of priority and set of keys a build gives; and the filler's sources in the run's order of priority, or, before a run opens its keys, in the order the top `config-example.json` gives, with GeckoTerminal ranked as CoinGecko, right before it, when the CoinGecko key is a paid plan's, and right after Moralis when it is a Demo key. |
| `sheets-current-values.test.js` | `getTokenCurrentPrice` and `getTokenCurrentFDV` (`crypto-price-fetchers/src/crypto-price-fetchers-current.gs`): the token a cell names, an EVM or SVM address, by the address checks of `lib/address-styles.js`, which take an EVM address in any letter case, asked for in lower case, or a symbol of the token list, whose entry gives its address and chain, and else a message, asking nothing; the message of a copy pasted without the build, which has no address checks; the order of priority for current values, the one laid over the script, the first number above 0 given; the services passed over, a symbol with no address but by CoinGecko and CoinPaprika, Moralis without a key, and x1.ninja asked first on X1 for a pool; each request sent under the script lock, one at a time, after the script's spacing, and a call's waits for the lock, all together, no longer than `LOCK_WAIT_MS`; a service's failure passed to the next, the error, busy and quota messages, and the number kept; and what DEX Screener's, CoinGecko's, CoinPaprika's and Moralis's answers give, at the urls, with the headers, each is asked at. |
| `sheets-daily-quota.test.js` | The Sheets scripts when a request throws Apps Script's error for its daily quota of requests: `getCryptoPrice`, `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV` show the quota's message, send no other request, and keep the refusal for an hour, in which no cell of either script sends one, though a number a script keeps for a cell is still given; another request with no response still gives the busy or error message. |
| `sheets-sources.test.js` | The any-time script's sources, MEXC, CoinGecko and CoinPaprika, which the sheet and the tool both price with. |
| `summ-price-filler.test.js` | The Summ price filler's parts, each on its own: its settings, a csv file for Summ read into rows with their lines, a row matched to its token by contract and chain, an EVM contract in any letter case and an SVM one exactly, or by Base Currency, the token that prices a reference price's currency, each row's plan, each token and time asked once, with the lines of the rows that ask it, the rows once priced, and the report. |
| `summ-price-filler-command-line.test.js` | The Summ price filler's command line, `bin/end-user/summ-price-filler.js`, run in a child process against a stand-in web (`summ-stand-in-web-preload.js`): a file of many tokens priced row by row, a DAI price turned into USD, a price below a millionth written as plain decimal, a row on Solana, a row with no token and a row no source prices, each named by its line, and `--overwrite` asking a token's price at one time once for two rows; and the stops before any price is asked: a file summ-csv refuses, each problem named by the line of its row in the input, as for a transaction whose gas is on two rows; settings files with problems; and a file at `--output` without `--replace`; and a row whose pool traded neither in its minute nor in its hour, priced by the mean of the nearest candles before and after its time, which the report names by its line. |
| `token-validation.test.js` | A token with no sources refused, naming the tokens the tool supports. |
| `warnings-at-a-terminal.test.js` | The fillers' warnings, each filler run in a child process against the stand-in web (`summ-stand-in-web-preload.js`) at a stand-in terminal (`stand-in-terminal-preload.js`), in LP Ranger's colors of a warning, a line at a time ([Colors](#colors)): crypto-price-filler's of a file with no row of a valid date, and each filler's of a token priced far apart on one UTC day, naming the rows or lines of the two prices; and, in crypto-price-filler's run, PLS priced from the pools of WPLS, which its entry's `pools_from` names. |
| `xtm-coingecko-id.test.js` | XTM priced from CoinGecko under the id of Minotari, its project. |

Code written to check something goes into the tests, so it is kept and run
again rather than written again.

### How the Sheets Scripts (`.gs`) Are Tested

A Sheets script is Google Apps Script: JavaScript that runs on Google's
servers, inside a spreadsheet, where a cell calls one of its functions.
The repo has two that give prices, each in the `src/` of its tool's
folder, and the menu, in the top `src/`.
The current-price script is two files, in `crypto-price-fetchers/src/`:
`crypto-price-fetchers.gs` and `crypto-price-fetchers-current.gs`. The
any-time script is three, in `fetch-from-any-exchange/src/`:
`getPriceOfAnyCryptoAtAnyTime.gs`, its requests in `-requests.gs`, and its
price sources in `-sources.gs`. The menu,
`src/crypto-price-fetchers-menu.gs`, its Settings dialog,
`src/crypto-price-fetchers-settings.gs`, with its page,
`src/crypto-price-fetchers-settings-page.gs`, and the test to run in
Apps Script, `src/crypto-price-fetchers-tests.gs`, give no price and
have no Node version.

Two separate sets of tests check the scripts:

- **The Node tests** run on this computer, in `npm run check` and in CI.
  They check the scripts' own logic: what each function returns, given the
  answers the price services give.
- **The Apps Script test** is `test`, one function in a file of its own.
  The owner runs it by hand, in the Apps Script editor. It asks Apps
  Script's own services and the price services for real answers.

The Node tests run `test` too, against stand-ins only
([The Apps Script Test](#the-apps-script-test)).

#### The Node Tests

Node runs the real `.gs` files, unchanged, so a Node test passes or fails
on the code the owner pastes into Apps Script. Apps Script and Node differ
in three ways, and the runner, `apps-script-runner/`, bridges each one:

1. **The services.** A `.gs` file imports nothing. It reaches the web, a
   cache and a lock through Apps Script's services, which are globals:
   `UrlFetchApp`, `CacheService`, `LockService`, `PropertiesService`,
   `Utilities` and `Logger`. The runner gives the script Node versions of
   every method of the cache and, of the other services, of the methods
   the scripts call (`apps-script-services.js`). A
   script that calls another method fails under Node with "is not a
   function", which names the method.
2. **One scope.** The any-time script's files call each other's
   functions with no import. The runner runs a script's files, in Apps
   Script's order, in one context of Node's `vm` module, which runs code
   in a global scope of its own (`load-apps-script.js`).
3. **Waiting for a web request.** In Apps Script, `UrlFetchApp.fetch` holds
   the script until the response arrives, then returns it. In Node, `fetch`
   returns a promise at once, and the response comes only after the running
   code has finished and Node's event loop has run. A script's code cannot
   finish without its response. So if the script ran on Node's main
   thread, the response could never arrive. The runner therefore runs the
   script in a worker thread, a second thread of JavaScript that Node runs
   beside the main one. For each request, the worker hands the
   request to the main thread and blocks. The main thread, whose event loop
   keeps running, does the request with Node's `fetch`, hands the response
   back and wakes the worker. To the script, `UrlFetchApp.fetch` has
   returned the response, as in Apps Script (`run-apps-script.js`,
   `script-worker.js`).

The tests run a script in one of two ways: in the runner's worker thread,
as the Node versions do, or in the test's own thread, with requests
answered at once.

| Tests | How the script runs | What they check |
| ----- | ------------------- | --------------- |
| `test/crypto-price-fetchers.test.js`, `test/get-price-of-any-crypto-at-any-time.test.js` | Through its Node version, in the worker thread. Each request goes to `standInFetch` (`test/helpers/stand-in-web.js`), which stands in for DexTools, x1.ninja or CoinGecko, for current prices, or MEXC, CoinGecko or CoinPaprika, for past ones. | What each Sheets function returns, as its cell would show it, and the Node versions' command lines. |
| `test/run-apps-script.test.js` | A small script, `test/fixtures/runner-check.gs`, in the worker thread. Its requests go through Node's own `fetch` to a web server on this computer, or to a stand-in fetch. | The hand-off between the threads: the worker waits, the main thread does the request, and each response reaches the request it answers. |
| crypto-price-filler's `tests/sheets-sources.test.js`, `tests/mexc-windows.test.js`, `tests/mexc-pairs.test.js`, `tests/regressions.test.js`, `tests/regressions-sheets.test.js`, `tests/regressions-sheets-price-now.test.js`, `tests/xtm-coingecko-id.test.js`, `tests/coinpaprika-key.test.js`, `tests/regressions-sheets-periods.test.js`, `tests/source-priority.test.js`, `tests/sheets-current-values.test.js`, `tests/sheets-daily-quota.test.js` | In the test's own thread (`tests/helpers/sheets-script.js`). `UrlFetchApp.fetch` answers at once from a function the test gives, so nothing waits. | What each price source gives, the cases the regression tests cover, what CoinPaprika gives without a key, that no file of the any-time script holds a CoinGecko api key, the order of the sources, what `getTokenCurrentPrice` and `getTokenCurrentFDV` give, and both scripts' handling of Apps Script's refusal for its daily quota. |
| crypto-price-filler's `tests/regressions.test.js`, `tests/xtm-coingecko-id.test.js`, through the tool | Through the any-time script's Node version, in the worker thread, as the tool runs it (`tests/helpers/stand-in-fetch.js`). | The same cases, reached through the tool's provider chain. |
| `test/load-apps-script.test.js`, `test/apps-script-services.test.js` | Small scripts in `test/fixtures/`, in the test's own thread, with requests answered at once; `apps-script-services.test.js` runs no script, and calls the services themselves. | That a script's files load into one scope, in order, and what each Node service does when called. |
| `test/crypto-price-fetchers-menu.test.js`, `test/crypto-price-fetchers-settings.test.js`, `test/crypto-price-fetchers-settings-refreshes.test.js`, `test/crypto-price-fetchers-settings-page.test.js`, its page in jsdom, `test/crypto-price-fetchers-tests.test.js`; crypto-price-filler's `tests/regressions-sheets-price-now.test.js`, `tests/regressions-sheets.test.js` and `tests/sheets-current-values.test.js` | In the test's own thread, with a spreadsheet held in memory (`test/helpers/stand-in-spreadsheet.js`) or a stand-in lock in place of Apps Script's. | What each menu item writes, in which order, and what it reports; the Settings dialog's settings, triggers and refreshes; and the price functions' waits for the lock. |

The Node tests run Node's versions of the services, one call at a time,
against stand-ins for the price services. So three things lie outside
them:

- **Apps Script's own services.** Google's `UrlFetchApp`, cache and lock
  never run under Node.
- **The lock.** The runner answers one call at a time, so under Node the
  `LockService` lock is always free. A script that releases the lock a
  second time, which in Apps Script ends its hold while it still asks a
  service, is not caught.
- **The price services' real answers.** Each stand-in answers as its
  service answered when the test was written.

The Apps Script test asks Apps Script's own services and the real price
services, and each of its price calls that asks a service takes the real lock; no check of
it looks for a lock released twice.

Node's coverage report lists the price scripts' `.gs` files, because the
runner compiles each under its own path. So their lines count toward the
top folder's 80% floor. It does not list the files in the top `src/`,
the menu, its Settings dialog and its page, and the test to run in Apps Script, which
their tests and the build compile under names relative to the repo's
top.
crypto-price-filler's coverage, from vitest,
does not count the `.gs` files.

#### The Apps Script Test

`test`, in `src/crypto-price-fetchers-tests.gs`, which the build step puts
after the scripts' files, is the one test to run in Apps Script. It runs
on Google's servers, through Apps Script's real services, and asks the real
price services, so it needs a network and the api keys the scripts read.
The owner runs it by hand, from the Run button in the Apps Script editor,
and reads its results in the editor's log
([README, The Sheets Test, in Apps Script](../README.md#the-sheets-test-in-apps-script)).
No automated run calls it in Apps Script; `test/crypto-price-fetchers-tests.test.js`
runs it under Node, against stand-ins.

It touches each of the repo's own parts of the built file once, and changes nothing
(`TEST_CHECKS`): `getTokenCurrentPrice` and `getTokenCurrentFDV` for HEX
on PulseChain, and `getTokenCurrentPrice` for wXNT's pool on X1;
`dexToolsGetTokenPrice` and `dexToolsGetTokenFDV` for HEX; `getCryptoPrice`
for BTC at a past time, for a coin no source knows and for a time to
come; `getSeaCreatureSize`; `useBestPrice`; the saved settings, held to
their rules; the Settings dialog's page; the triggers the settings call
for; and the menu's search for price cells. A check whose call gets the
busy message or the daily quota's, of either price script, is not
checked: it neither passes nor fails. So `test` ends with ALL PASSED, SOME
FAILED, or NONE FAILED, SOME NOT CHECKED.

---

## Security Audits

Six audits look for security problems: in the packages the repo
installs, through npm audit; in the code DEX Screener publishes that the build
step can put in its file; in the release of actionlint the lint runs, and
in the release of zizmor it runs; in
the repo's code, through ESLint with security rules; and in the text of
every file but those `.secretlintignore` names, through secretlint.

| Command | What it runs | What it catches |
| ------- | ------------ | --------------- |
| `npm run audit:deps` | `npm audit --audit-level=high`, over every package the one lockfile holds, the repo's and those of crypto-price-filler, its workspace, the development packages among them, since the end user installs them too, to build the file to paste, then `npm run audit:dex-screener`, `npm run audit:actionlint` and `npm run audit:zizmor` | Known vulnerabilities, of high severity or worse, in any of those packages; then what the next three rows say. |
| `npm run audit:dex-screener` | `build/tools/audit-dex-screener.js`: downloads each file of DEX Screener's Google Sheets functions at the commit `build/tools/apps-script-build/dex-screener-files.js` names | A file that cannot be downloaded, or whose SHA-256 differs from the one written there. npm audit covers only packages installed from npm, and this code is not one. The build step runs the same audit before it compiles those files. |
| `npm run audit:actionlint` | `run-actionlint --check`: downloads every archive of the actionlint release `actionlint/release.js` names | An archive that cannot be downloaded, or whose SHA-256, or its program's, differs from the one written there. npm audit does not cover actionlint, which is no npm package; the lint makes the same checks on the one archive it runs. |
| `npm run audit:zizmor` | `run-zizmor --check`: downloads every archive of the zizmor release `zizmor/release.js` names | An archive that cannot be downloaded, or whose SHA-256, or its program's, differs from the one written there. npm audit does not cover zizmor, which is no npm package; the lint makes the same checks on the one archive it runs. |
| `npm run audit:security` | ESLint with `eslint-security.config.js` | Code open to attack (eslint-plugin-security), strings that look like keys (eslint-plugin-no-secrets), and printing a name that may hold a secret (`no-secret-logging`). |
| `npm run audit:secrets` | secretlint, with `.secretlintrc.json` and `.secretlintignore` | Keys and credentials in any file but those `.secretlintignore` names. |

The security lint allows no warning, with
`detect-non-literal-fs-filename` and `detect-object-injection` off. Two
things are this repo's own:

- `no-secret-logging` covers api keys and these ways of printing:
  `console` and Apps Script's `Logger`, a
  stream's `write`, and `say`, `tell` and `logv`. It looks at the names
  in what is printed, a member's object and a call's arguments among
  them, as the rule's header lists, so a name that holds no secret but
  sounds like one is
  renamed rather than excused: the environment variable that holds the
  password is named in the code as `UNLOCK_VARIABLE`.
- no-secrets passes the public X1 and Solana addresses the code names, listed in the
  config as `PUBLIC_ADDRESSES`, which are base58 and look random to it.

---

## The Build Step

`npm run build apps-script`, the build step, joins the Sheets scripts into
`crypto-price-fetchers.gs`, the one file the owner pastes into a
spreadsheet's Apps Script project, on the clipboard, or in
`dist/apps-script/` with `--file` or when there is no clipboard tool; [The Build Step](architecture.md#the-build-step)
in `docs/architecture.md` says how it works. When the owner asks, it also
compiles DEX Screener's Google Sheets functions into that file.

### Packages That Ship in the Built File

DEX Screener's code imports zod and lodash. esbuild compiles both,
from this repo's `node_modules`, into the pasted file, where they run in
the spreadsheet with DEX Screener's functions. So `package.json` lists them
as dependencies, not development packages: the built file holds their
code.
`test/dex-screener.test.js` holds them there, and compiles a stand-in that
checks an answer with them.

The current-price script's address checks, `lib/address-styles.js`, import
the modules of ethers 5, `@solana/addresses` and `@solana/keys`. esbuild
compiles them, with what they import, into a part of the pasted file of
its own (`build/tools/apps-script-build/script-libraries.js`). So
`package.json` lists them as dependencies too, and
`test/apps-script-build.test.js` holds them there.

---

## Dead Code Detection

A file nothing in the repo uses is dead code. knip finds such a file: it
follows the imports from each entry point, a file that a program or a test
starts from, and reports any file it never reaches. `npm run knip:files`
fails on one. Some files are started by their path rather
than imported, so `knip.json` names them as entry points: the command
lines, the worker the runner starts, the four preloads that
crypto-price-filler's tests start, and the tests. knip's plugin for
ESLint takes the security config as an entry point, from the `-c` of the
script `audit:security` that names it, and its plugin for Node's test
runner, which `npm test` runs, takes every file under the top folder's
`test/`, so knip reports no file there. Unused exports are not
gated.

---

## npm 12

The repo is built with npm 12, whose defaults limit what an install
fetches and runs. It fetches no dependency from git or from a url
(`allow-git` and `allow-remote` are `none`). It still installs one
from a folder or a tarball file on the computer (`allow-directory` and
`allow-file` are `all`), and the repo's `package.json` files name none
but the workspace, crypto-price-filler, which npm links from its folder,
so every other dependency comes from the npm registry, by a range of
versions. And it runs no dependency's install script unless
`allowScripts`, in the repo's `package.json`, allows it;
[What Installing It Runs](architecture.md#what-installing-it-runs) says
which it allows and which it refuses. `npm install-scripts ls` lists each installed package
whose script `allowScripts` does not name.

npm 12 runs on Node 24 from 24.15, and on Node 26, as npm 12.0.0's
release notes say. Node 24 and 26 come with npm 11, so a working copy
installs npm 12 over it once, as [Quick Start](#quick-start) does, and
each job of CI that runs npm installs it after setting up Node, the major
version `NPM_VERSION` names in its workflow. zizmor reports that step,
of low severity, as a package installed outside a lockfile; the lint
fails only on a finding of high severity.

---

## CI and Branch Protection

CI runs the gate again on GitHub, so a change reaches `main` only after it
passes there too. Two workflows run on every push to `main`, every pull
request to `main`, and by hand:

| Workflow | Job | Runs |
| -------- | --- | ---- |
| `ci.yml` | check-latest-nodejs-lts (Node 26), check-oldest-nodejs-supported (Node 24) | `npm run check`, after npm 12 is installed and `npm ci`, which installs the repo's packages and crypto-price-filler's. |
| `security-audit.yml` | Dependency Audit, Security Lint, Secret Scan | Each audit as a job of its own, after npm 12 is installed and `npm ci`; Dependency Audit runs `npm run audit:deps`, so the checks of DEX Screener's files and of actionlint's and zizmor's archives with it. |

The two checks of `ci.yml` are named for their roles, not their Node
versions, and each stops at 20 minutes (`timeout-minutes`),
which ends a hang no test's time limit can ([Tests](#tests)).
Moving to newer versions renames no check: it changes the two
`node-version` values in `ci.yml`, `NODE_VERSION` in `security-audit.yml`
and `publish.yml`, the `engines` of both `package.json` files, the
repo's and crypto-price-filler's, and the docs; a newer major version of
npm changes `NPM_VERSION` in those three workflows and the docs. `engines` names only the oldest supported major as a minimum,
`>=24`, raised to a minor version, such as `>=24.15`, only when the code
needs what that version added; no file pins one exact version of Node.

`main` is protected: a change reaches it only by a pull request whose
five checks, those five jobs, have passed. Force pushes and deletion are
refused. A change takes
[the eight steps to `main`](#the-eight-steps-to-main) to get there.

A third workflow, `pages.yml`, deploys the repo's site on GitHub Pages on
every push to `main`, and by hand; it is no check of a pull request
([The Listening Page](#the-listening-page)). A fourth, `publish.yml`,
stages a version on npm when the owner publishes a release on GitHub; it
is no check of a pull request either
([Publishing to npm](#publishing-to-npm)).

### The Eight Steps to `main`

A change goes from a branch of its own to `main` in eight steps. They are
LP Ranger's, copied from its `docs/claude/CLAUDE-CI.md` as of its commit
`acfe6f7`, with this repo's gate and checks in place of LP Ranger's. Their
principle: GitHub is shared, so a failure is caught on this computer, and
none ever shows there. Steps 6 and 8 use gh
([Programs and Platforms](glossary.md#programs-and-platforms)).

| Step | What | Command or action |
| ---- | ---- | ----------------- |
| 1 | Make the change on a branch of its own | Never commit on `main`. |
| 2 | Run the gate on the branch | `npm run check` ([The Gate](#the-gate-npm-run-check)). |
| 3 | Check the branch merged into `main`, here, only with the owner's word, asked each time | `git checkout main && git merge <branch>`, then `npm run check`, which shows that the merged result passes before anything reaches GitHub. |
| 4 | Undo that merge | `git reset --hard origin/main`, which puts `main` back as GitHub holds it. |
| 5 | Push the branch to GitHub | `git push -u origin <branch>`. CI does not run on the push of a branch; it runs on the pull request of step 6. |
| 6 | Open the pull request, and merge it on GitHub | `gh pr create`, then `gh pr checks <number> --watch`, which waits for the five checks, then `gh pr merge <number> --merge`: never squashed, and the branch never deleted. |
| 7 | Bring `main` here | `git checkout main`, then `git pull origin main`. |
| 8 | Check `main`'s CI | `gh run list -b main -L 3`: the runs of `ci.yml`, `security-audit.yml` and `pages.yml` on the merge commit passed, before new work starts. |

Step 2 catches a problem before it reaches anything shared. Steps 3 and 4
catch a conflict, or a failure of the merged result, here, then put
`main` back, so the checks of step 6 do not fail. Step 3 is the one step
that needs the owner's word, each time: it is the only step that leaves
the branch, and LP Ranger's rules forbid checking out `main` until the
owner says so
([Git & CI](https://github.com/nottoseethesun/lp-ranger/blob/main/docs/claude/CLAUDE-BEST-PRACTICES.md#git--ci)).
From outside, `git checkout main && git merge` cannot be told from a
merge, so the question says that step 4 puts `main` back. Without the
owner's word, the change goes on to step 5, and the checks of step 6
carry the risk step 3 would have taken. Step 6 merges through a pull
request, never a push to `main`, so that branch protection holds the
merge to its five checks: check-latest-nodejs-lts,
check-oldest-nodejs-supported, Dependency Audit, Security Lint and
Secret Scan.

The rules of the steps:

- Never push to `main`. A change reaches it by a pull request on GitHub.
- Never commit on `main`. A change is made on its branch first.
- Format before a commit: `npm run format` runs Prettier over every file
  it formats, then `npm run check` runs again. Prettier can lengthen a
  file past the lint's limit of 500 lines, so formatting first keeps
  that count true. The `npm run lint` that husky runs before each commit
  checks the format and never rewrites it, so a file not formatted stops
  the commit, rather than changing under a check that has passed.
- Never skip the gate: `npm run check` runs before every push.
- Never merge a branch whose checks failed: `gh pr checks <number> --watch`
  shows the five passed before `gh pr merge` runs.
- Never delete a branch: `gh pr merge` runs without `--delete-branch`. A
  branch costs nothing and keeps its history.

---

## Publishing to npm

The package is on npm as `crypto-price-fetchers`, and the owner's
projects install it from there
([Which Version They Install](architecture.md#which-version-they-install)).
npm holds what `npm pack` makes of the repo: the files that `files`, in
`package.json`, names, with `package.json`, the README and the licence.

A version reaches npm in three steps:

1. On a branch, taken to `main` by
   [the eight steps](#the-eight-steps-to-main), the change
   raises `version` in `package.json` by semantic versioning, as from
   `2.1.0` to `2.2.0` for something new.
2. The owner publishes a release on GitHub whose tag is that version,
   with no `v`.
3. `publish.yml` checks out the release's commit and installs npm 12. It
   fails, staging nothing, when the release's tag is not `package.json`'s
   version, and ends, staging nothing, when npm has published that version
   already. Otherwise it runs the gate and stages the version, with its provenance. The owner
   then approves it from his computer, logged in to npm with `npm login`:
   `npm stage list crypto-price-fetchers` gives the staged version's id,
   and `npm stage approve <id>` publishes it, asking for his second
   factor.

The workflow holds no npm token. npm's settings for the package trust
`publish.yml`, run in the GitHub environment named `npm`, to stage a
version and nothing else: with `--allow-stage-publish` alone, the job can
stage a version but cannot publish one, and npm keeps one trust for a
package, so no other workflow or environment is trusted. The owner sets
that trust once, on npm's site or with

```bash
npm trust github crypto-price-fetchers --file publish.yml --repo nottoseethesun/crypto-price-fetchers --env npm --allow-stage-publish
```

npm sets a package's trust only once the package exists, so the first
version, 2.1.0, is staged from the owner's computer, after `npm login`,
with `npm stage publish`, and approved the same way. He stages it from a
clone of the release's commit, after `npm ci` and the gate pass, since
`npm stage publish` packs the working copy as it stands. A version staged
there has no provenance: npm records one only for a version a workflow
stages or publishes. He publishes 2.1.0's release on GitHub only once he
has approved it, and `publish.yml` then finds 2.1.0 on npm and stages
nothing; a release published before that runs the gate and then fails,
since `npm view` shows no staged version, and npm stages no version
number twice.

---

## The Listening Page

The README's banner gives its caption twice, in English and in Sindarin,
and the link beneath the caption opens a page that plays a spoken reading
of the Sindarin. That page is the repo's site on GitHub Pages, at
<https://nottoseethesun.github.io/crypto-price-fetchers/>. The reading has
a page of its own because GitHub's page for an audio file kept in a repo
has no player: it hands the file over as a download.

The Sindarin, its reading and the page were made with
tolkien-language-and-speech-tools, whose docs, at
<https://github.com/nottoseethesun/tolkien-language-and-speech-tools>,
give the method of the translation and the steps of a reading. No program
here reads what it made. Its tools are run from a clone of it, on the
caption's files, which this repo keeps, and what they write is kept here
too:

| Folder | What it holds |
| ------ | ------------- |
| `assets/readme-banner-caption/` | The caption's files, which the tools take. `caption.gloss.json` holds the caption's sentences in Sindarin, in order, each with a literal reading in English and the part of the English caption it renders; the price that stands in round brackets there is kept as the picture writes it, and the reading leaves it out. `caption.words.json` is the record of every word of those sentences: its dictionary form in Eldamo, Eldamo's mark for how far the word is attested, the change its first consonant or its vowels carry in the text, a source, and a note where the word stands for another of the English. `caption.names.json` gives the sounds of the one name not spelt by Sindarin's rules, HEX. `caption.reading.json` holds the figures of the reading: its speaker, its pace, its pauses, its loudness and the rise of its pitch. `caption.page.json` holds the words of the page that are not the caption's: its heading, its introduction, the note on the voice and the voice's credit, the words that introduce the Sindarin, and the reading's file name. |
| `pages-site/` | The site, as the tools wrote it: `index.html`, the page, and `readme-banner-caption_sindarin-language.mp3`, the reading. The page's heading is the words of the README's link. A player follows, which plays the reading when its play button is pressed. Beneath it are the caption in Sindarin and in English, and the sources of the Sindarin's words and of the voice. |

npm ships neither folder to a project that installs this repo: `files`
in `package.json` names neither.

The caption's words are written in three places that must agree: the
README, the gloss and the page. `test/readme-banner-caption.test.js`
holds the README and the page to the gloss ([Test Files](#test-files)),
so a change to one of the three alone fails the gate. A change to the
caption is made in this order:

1. The sentences of `caption.gloss.json` are changed, and the record in
   `caption.words.json` with them, by the method the tools' docs give.
2. The README's picture and the two paragraphs beneath it are given the
   new words.
3. The reading and the page are made again, by the two commands below,
   run from the top folder of a clone of the tools' repo that stands
   beside this repo.

```bash
npm run spoken-reading -- --language sindarin --figures ../crypto-price-fetchers/assets/readme-banner-caption/caption.reading.json --gloss ../crypto-price-fetchers/assets/readme-banner-caption/caption.gloss.json --exceptions ../crypto-price-fetchers/assets/readme-banner-caption/caption.names.json --out ../crypto-price-fetchers/pages-site/readme-banner-caption_sindarin-language.mp3
npm run listening-page -- --language sindarin --page ../crypto-price-fetchers/assets/readme-banner-caption/caption.page.json --gloss ../crypto-price-fetchers/assets/readme-banner-caption/caption.gloss.json --reading ../crypto-price-fetchers/pages-site/readme-banner-caption_sindarin-language.mp3 --out ../crypto-price-fetchers/pages-site
```

The first command speaks the gloss's sentences and writes the reading. It
needs the voice and the outside programs that the tools' README names.
The second writes the page, with the caption's words in it, beside the
reading. Neither file of `pages-site/` is changed by hand.

`pages.yml` deploys the site on every push to `main`, and when it is run
by hand:

| Job | Runs |
| --- | ---- |
| upload-pages-site | Uploads `pages-site/` for Pages, as the repo keeps it: the workflow builds nothing. |
| deploy-pages-site | Deploys that upload to GitHub Pages, once the upload job has finished. It is the one job given the rights a deploy asks for, and it is skipped on any branch but `main`. |

Two settings of the repo on GitHub go with the workflow: Pages takes its
site from a workflow, and the environment the deploy runs in,
`github-pages`, takes a deploy from `main` alone.

---

## Colors

The repo names its colors rather than give their codes, by the owner's
rule and LP Ranger's: a code, such as `#FFCC00`, cannot be read at a
glance, and a name, such as Road Sign Yellow, can. The rule comes from LP
Ranger's coding standards, at its release 1.0.1: the rule of color name
comments, in its `docs/claude/memory/feedback_css_rules.md`, and the
named colors of its log, in `src/lib/log.js`.

- **In CSS**, a color is one of CSS's named colors, such as `black`, or
  is made from them, as `color-mix(in srgb, black 65%, white)` makes a
  gray: Black mixed into White, the share of Black setting how dark the
  gray is. The listening page's grays are made so
  ([The Listening Page](#the-listening-page)), as are those of the
  Settings dialog and the help page of the Sheets scripts, whose blue is
  Dodger Blue mixed with a third as much Navy. Each page writes each of
  its colors once, as a variable of its CSS, so it is changed in one
  place. `test/page-colors.test.js` refuses a color code in the CSS of a
  file git keeps.
- **In a terminal**, a color is an ANSI escape of the color's decimal
  red, green and blue, as a terminal reads no CSS. Each color is a
  constant named for it, with its name, in capitals, and its hex code in
  the comment beside it, and each escape is built from those names,
  never written with a raw code. Each color is written once, so it is
  changed in one place.

`lib/terminal-colors.js` holds the terminal's colors: Black (`#000000`)
and Road Sign Yellow (`#FFCC00`), and `warningText`, which gives a line
in bold Black on Road Sign Yellow, the colors in which LP Ranger prints
the one warning its operator must not scroll past
(`src/bot/rpc-endpoints-exhausted.js`), when the line goes to a
terminal, and plain when it goes to a file or a pipe.

Every warning a program of the repo prints goes through `printWarning`,
by the owner's rule of 2026-12-29, which prints each of its lines in
those colors at a terminal, each line's escapes ended before its
newline, since a terminal that scrolls while a background color is set
can fill the whole new line with it, and an empty line plain. So
crypto-price-filler prints its warning of a file with no row of a valid
date, both fillers their warning of a token priced far apart on one day
([Prices Far Apart on One Day](price-determination-rules.md#prices-far-apart-on-one-day)),
and the runner's command line, with `--verbose`, each line a Sheets
script logs with `console.warn`. An error, which stops a program, prints
plain, as do the other lines. `test/terminal-colors.test.js` refuses
`console.warn` in the repo's JavaScript, which would print a warning
plain, and crypto-price-filler's `tests/warnings-at-a-terminal.test.js`
runs each filler at a stand-in terminal to hold them to it. The colors
and the warning's style are a second copy of LP Ranger's, as LP Ranger
is no dependency of the repo
([Share LP Ranger's Code Through a Project of Its Own](roadmap/nice-to-haves/project_share_lp_ranger_code.md)).
The package exports them as `crypto-price-fetchers/lib/terminal-colors`
for the projects that install it
([Command Lines](run-programmatically.md#command-lines)).

---

## Known Bugs

A bug found but not yet fixed is recorded as a test, which fails once the
bug is gone, so the record cannot go stale. The
repo's [`CLAUDE.md`](../CLAUDE.md#known-bugs) gives the steps: where a
known bug's test goes, how its fix moves it, and, while any is known, the
table of the bugs known. A fixed bug's test stays among the regression tests of its area,
where it keeps the fixed behavior from coming back:
`tests/regressions-command-line.test.js`,
`tests/regressions-backfill.test.js`,
`tests/regressions-geckoterminal.test.js`,
`tests/regressions-other-command-lines.test.js`,
`tests/regressions-lib.test.js`, `tests/regressions-shared-code.test.js`,
`tests/regressions-sheets.test.js`,
`tests/regressions-sheets-periods.test.js`,
`tests/regressions-sheets-price-now.test.js` and
`tests/regressions.test.js`, whose rows in the table of
crypto-price-filler's tests say what each guards.
