# crypto-price-fetchers — notes for Claude

The rules an agent follows in this repo, each with a link to the doc that
holds the facts it rests on. This file states no fact a doc holds
([One Home for Each Fact](docs/claude/CLAUDE-DOC-AUDIT.md#one-home-for-each-fact)):
read the doc a rule links before acting on it. The repo's parts this file
names, such as the runner, the Node versions and the any-time script, are
introduced in [The Parts](docs/architecture.md#the-parts), and the basic
tools and terms in [docs/glossary.md](docs/glossary.md).

## Where the Facts Are

| Topic | Its home |
| --- | --- |
| What each tool does for its user: install, run, configure | [README.md](README.md), and each tool's README: [crypto-price-fetchers/](crypto-price-fetchers/README.md), [fetch-from-any-exchange/](fetch-from-any-exchange/README.md), [crypto-price-filler](fetch-from-any-exchange/crypto-price-filler/README.md), [api-key-store/](api-key-store/README.md), [summ-csv/](summ-csv/README.md), [util/migration/](util/migration/README.md) |
| How the parts work and fit | [docs/architecture.md](docs/architecture.md) |
| Which price each tool gives, and in what order it asks its sources | [docs/price-determination-rules.md](docs/price-determination-rules.md) |
| The files, the programs in `bin/`, the gate, the tests and CI | [docs/engineering.md](docs/engineering.md) |
| Every command, with its flags and an example | [docs/project-commands.md](docs/project-commands.md) |
| The package's use from a program of your own, with an example of each use | [docs/run-programmatically.md](docs/run-programmatically.md) |
| How to run the developer's tools in `util/dev-tools/`, and read what they print | [docs/dev-tools.md](docs/dev-tools.md) |
| The basic tools and terms | [docs/glossary.md](docs/glossary.md) |
| The documentation audit | [docs/claude/CLAUDE-DOC-AUDIT.md](docs/claude/CLAUDE-DOC-AUDIT.md) |

## Conventions

- Follow LP Ranger's coding standards: its `CLAUDE.md` and everything
  under `docs/claude/`, in
  [nottoseethesun/lp-ranger](https://github.com/nottoseethesun/lp-ranger)
  or its local clone, which is at `~/code/lp-ranger-project/lp-ranger/`
  on the owner's development computer and at
  `~/code/lp-ranger/github-repo/lp-ranger/` on his staging computer. Read
  them, and never change anything in LP Ranger.
- Work in this repo, never in a copy of it. Code written to check
  something goes into the tests, so that later sessions reuse it.
- The Sheets scripts change only here. The build step joins them into one
  file, in which every file shares one global scope, so no two files
  declare one top-level name; the lint reads each file alone, so a name
  one file uses from another is declared in a `/* global */` comment
  ([The Sheets Scripts](docs/architecture.md#the-sheets-scripts),
  [The Build Step](docs/architecture.md#the-build-step)).
- A Node version runs its Sheets script unchanged, through the runner,
  and never copies its logic, so a fix goes in the `.gs`, where it fixes
  both ([The Node Versions](docs/architecture.md#the-node-versions)).
  crypto-price-filler keeps no price source of its own for MEXC,
  CoinGecko or CoinPaprika, and orders all its sources with the any-time
  script's own rule, `sourcesInPriority`
  ([crypto-price-filler](docs/architecture.md#crypto-price-filler)).
- Code that more than one part or repo uses lives once, and the projects
  that install this repo import it and keep no copy: the helpers in
  `lib/`, the price clients in `dex-prices/`, the key store, the runner,
  the Summ CSV writer, the lint rules and `github-project-deps`, save
  `bin/unlock-api-keys.sh`, of which each keeps a copy that its tests hold
  to this one ([Projects That Use This One](docs/architecture.md#projects-that-use-this-one)).
- `bin/`, with its subfolders, is the place for the app-level programs
  that are run from a terminal, not for tools; a developer's own tool,
  run by hand with `node`, goes in `util/dev-tools/` (the owner's rule;
  [docs/dev-tools.md](docs/dev-tools.md)).
  `bin/end-user/` is for the
  app-level programs the app's end user runs, who is usually not its
  developer: typically a person at the keyboard, typing in a terminal (the
  owner's rule; [The Parts](docs/architecture.md#the-parts)). A program
  reads the owner's own files from its `input/` folder and
  writes its results in its `output/` folder, a folder for each kind of
  file; each such folder's own `.gitignore` keeps the owner's files out
  of git and out of the package npm packs, never the repo's top one (the
  owner's decision of 2026-12-18); a test names its own files, in temp
  folders, and never writes in those folders
  ([Files on Disk](docs/engineering.md#files-on-disk)).
- A function that reads an EVM or SVM address, from a cell, a command
  line, a file, a settings file, a caller or a service, takes it in any
  letter case, puts it in its canonical form at once, and holds, compares,
  logs and writes only that form; a request to a service names an EVM
  address in lower case (the owner's rule;
  [Addresses](docs/architecture.md#addresses)).
- Colors are named, never written as codes: in CSS, one of CSS's named
  colors or a mix of them made with `color-mix`; at a terminal, a
  constant named for the color, each written once, of which each escape
  is built. Every warning a program prints goes through `printWarning`
  (`lib/terminal-colors.js`), never `console.warn` (the owner's rules of
  2026-12-29; [Colors](docs/engineering.md#colors)).
- No README names `bin/unlock-api-keys.sh` (the owner's rule):
  [docs/engineering.md](docs/engineering.md#unlock-api-keyssh) describes
  it, once.
- A question about PulseChain that one json-rpc request answers, such as
  one transaction's receipt, a block's time, a trace or a contract call
  at a past block, goes through pulsechain-analytics' rpc call,
  `pca-rpc-call` installed from npm or `npm run rpc-call` in its clone,
  which sends only methods that only read, never through a script
  written for the occasion (the owner's rule;
  [The Rpc Call](https://github.com/nottoseethesun/pulsechain-analytics/blob/main/docs/architecture.md#the-rpc-call)).

## Keys

- **Never show any character of an api key once it is entered**: not in a
  reply, a log line, an error message, a test's output, or a listing.
- No api key is committed: the keys live in `api-keys.json`, encrypted,
  in the folder of the user's own files, outside the repo's folders
  ([The Key Store](docs/architecture.md#the-key-store)).
- A test names a key file of its own, never the owner's, and never passes
  on the terminal's `API_KEYS_PASSWORD`, the variable that holds the key
  store's password ([unlock-api-keys.sh](docs/engineering.md#unlock-api-keyssh),
  [Tests](docs/engineering.md#tests)).
- A name the security lint's `no-secret-logging` refuses because it
  sounds like a secret, but that holds none, is renamed, never excused
  ([Security Audits](docs/engineering.md#security-audits)).
- Where more than one service can do one job, the code asks them in the
  owner's order of priority for that job, current or historical values;
  for historical values, through the any-time script's
  `sourcesInPriority`, which is written once
  ([The Order of the Sheet's Sources](docs/price-determination-rules.md#the-order-of-the-sheets-sources),
  [The Order of the Filler's Sources](docs/price-determination-rules.md#the-order-of-the-fillers-sources)).

## Summ Csv Files

- **Every csv file for Summ is written by `summ-csv/`**, through
  `npm run summ-csv`, the bin `summ-csv`, or `writeSummCsv`, never by a
  script written for the occasion (the owner's rule;
  [summ-csv/README.md](summ-csv/README.md)).
- This public repo holds no address of the owner's.

## Settings Files

- A tool checks each settings file against its JSON Schema before it takes
  any setting: an object of settings refuses a key its schema does not
  name, a value of the wrong kind is refused, never corrected, and every
  problem is listed at once
  ([Settings Files](docs/architecture.md#settings-files)).
- A key is added to a schema only with the owner's go-ahead.
- A user's settings and keys, each `config.json` and `api-keys.json`, are
  in the folder of the user's own files, `crypto-price-fetchers/` in
  `~/.config`, or in the folder `XDG_CONFIG_HOME` names by its full path,
  for a clone and an installed package alike, never in the repo's or the
  package's folders (the owner's rule of 2026-12-16); `lib/own-folder.js`
  names the folder, and each file there has the path its example has in
  the repo ([Settings Files](docs/architecture.md#settings-files)).
- Code that serves only a one-time migration, such as the move of a
  clone's files of the user's, is in `util/migration/`, never in `lib/`,
  whose code lasts ([Files Left in a Clone](docs/architecture.md#files-left-in-a-clone)).
- Each kind of `config.json` ships with a `config-example.json`, which git
  keeps. No `config.json` is committed (the owner's rule).
- No setting's default is written in a tool's code, a command line's
  option among them (the owner's rule): a tool reads its shipped defaults
  from its `config-example.json`, which must hold every setting it reads,
  and lays its `config.json` over them. A shell script may keep its
  defaults in its code, and a program is written in Node rather than as a
  shell script wherever it can be. A Sheets script, which reads no file,
  holds the same values, held to the example by a test
  ([Settings Files](docs/architecture.md#settings-files)).
- Each coin of an EVM or SVM chain in crypto-price-filler's token list,
  a chain's own coin, names in `pools_from` the token that wraps it on
  its chain, whose pools price it, unless it is defunct, its chain having
  died or moved to another: a defunct coin names none, as its pools have
  too little liquidity, so only MEXC, CoinGecko and CoinPaprika price it
  (the owner's rules of 2026-12-30;
  [The Token and the Rows](docs/price-determination-rules.md#the-token-and-the-rows)).
- Every tool reads its two settings files with the one shared reader,
  `lib/settings-file.js`, in this repo and in the projects that install
  it alike, and none keeps a copy of its steps (the owner's rule;
  [Settings Files](docs/architecture.md#settings-files)).

## DEX Screener's Functions

- None of DEX Screener's code is ever committed here: its repo carries no
  license ([The Build Step](docs/architecture.md#the-build-step)).
- zod and lodash ship in the built file, with DEX Screener's functions,
  and the modules of ethers 5 and `@solana/addresses` with the address
  checks, so `package.json` lists them as dependencies, never as
  development packages
  ([Packages That Ship in the Built File](docs/engineering.md#packages-that-ship-in-the-built-file)).

## Docs

- A change keeps every text true, in the same change: the docs, a help, a
  doc block, a test title.
- Each fact has one home, and other texts link to it. A basic tool or term
  is introduced only in [docs/glossary.md](docs/glossary.md), save in a
  text a user sees apart from the docs, such as a command line's help or
  the Sheets help page, which introduces what its reader needs in a few
  words ([Where an Introduction Appears](docs/claude/CLAUDE-DOC-AUDIT.md#where-an-introduction-appears),
  [One Home for Each Fact](docs/claude/CLAUDE-DOC-AUDIT.md#one-home-for-each-fact)).
- Every text meets the documentation audit's standard, and an audit is led
  by the code ([docs/claude/CLAUDE-DOC-AUDIT.md](docs/claude/CLAUDE-DOC-AUDIT.md)).
- This file holds rules and links, and no fact a doc holds.

## Command Lines

- Every command line answers `--help` and `-h` with each option and
  argument, examples of its common uses and its exit codes. Each one in JavaScript
  is declared with commander, with the examples and exit codes in
  `addHelpText("after", …)`; `bin/unlock-api-keys.sh`, the one a shell
  sources, holds its help itself
  ([Command-Line Help](docs/claude/CLAUDE-DOC-AUDIT.md#3-command-line-help-and-the-command-list)).
- Each entry point calls `endQuietlyWhenOutputCloses`
  (`lib/closed-output.js`) before it starts. A value a command line takes
  is checked as commander parses it, with `InvalidArgumentError`, so a
  mistake names its option before anything runs; `lib/calendar-day.js`
  checks a day, `lib/time-zone.js` a time zone and `lib/http-url.js` an
  http or https url, for every repo. A
  command line that takes its defaults from a settings file makes its
  options' parsers from that file's schema, and refuses a typed option
  that conflicts with the file with `checkConflicts`
  (`lib/option-conflicts.js`), since commander refuses two conflicting
  options only when both are typed
  ([The Parts](docs/architecture.md#the-parts),
  [Settings Files](docs/architecture.md#settings-files)).
- [docs/project-commands.md](docs/project-commands.md) lists every npm
  target and every command line run with `node` or `source`, each with
  its flags and an example. LP Ranger's rules do not yet ask for the
  examples; this repo does.

## Gates and CI

- `npm run check` is the one gate. It must pass before a commit and a push
  ([The Gate](docs/engineering.md#the-gate-npm-run-check)).
- `package.json` has no `prepare`, `install` or `postinstall` script
  ([What Installing It Runs](docs/architecture.md#what-installing-it-runs)).
- actionlint and zizmor run only from their authors' releases, pinned by
  SHA-256, never from a package that wraps them
  ([run-actionlint.js](docs/engineering.md#run-actionlintjs),
  [run-zizmor.js](docs/engineering.md#run-zizmorjs)). No workflow keeps a
  finding of zizmor's of high severity, which the lint refuses.
- The repo is built with npm 12, which CI installs over the npm its Node
  bundles. No dependency comes from git or a url, and a dependency's
  install script runs only when `allowScripts` allows it
  ([npm 12](docs/engineering.md#npm-12)).
- Every version after the first reaches npm only from `publish.yml`,
  staged, once the owner approves it with his second factor; the first,
  2.1.0, which npm needs before it can trust the workflow, is staged from
  his computer ([Publishing to npm](docs/engineering.md#publishing-to-npm)).
- No package's version is pinned, by `overrides` in `package.json` or
  otherwise, unless that is needed to avoid a vulnerability of high
  severity or worse, the level at which the gate's npm audit fails (the
  owner's rule; [Security Audits](docs/engineering.md#security-audits)).
- A default is written with `??` or an explicit check, never with `||`
  (`eslint-rules/no-or-default.js`; [Lint](docs/engineering.md#lint)).
- `main` is protected, and a change reaches it by
  [the eight steps](docs/engineering.md#the-eight-steps-to-main), LP
  Ranger's, copied with this repo's gate and checks; when LP Ranger's
  `docs/claude/CLAUDE-CI.md` changes, the copy is brought up to date by
  hand.
- The repo supports two major versions of Node, the newest LTS and the one
  two majors before it, and every tool, test and npm target runs on both.
  CI's two checks are named for their roles, never for their versions;
  `engines` names only the oldest major as a minimum; no file pins one
  exact version of Node
  ([CI and Branch Protection](docs/engineering.md#ci-and-branch-protection)).

## Tests

- No test but the system test of the package, `test/lxd-package.test.js`,
  asks an outside service, and it alone has time limits longer than a
  minute, its own (the owner's go-ahead; [Tests](docs/engineering.md#tests)):
  a script's requests go to a stand-in fetch or a stand-in server.
- The automated tests use only programs every computer they run on has,
  but for the system test of the package, which skips itself where LXD
  cannot run a container (the owner's go-ahead); the zsh tests of `bin/unlock-api-keys.sh` are a step run by hand (the
  owner's rule; [unlock-api-keys.sh](docs/engineering.md#unlock-api-keyssh)).
- [docs/engineering.md](docs/engineering.md#test-files) names every test
  file and helper, which the repo checks hold it to.

A new clone installs both packages, by the one `npm ci` of
[Quick Start](docs/engineering.md#quick-start), and runs the gate,
`npm run check`, which needs no saved key
([Tests](docs/engineering.md#tests)).

## Known Bugs

None is known. A bug found in committed code gets a test in
crypto-price-filler's `tests/known-bugs.test.js`, declared with `it.fails`,
so it passes while the bug is present, and a row here, in a table of the
bug and its test's name. The test goes in a commit of its own, before the
fix's ([Significant and Minor Findings](docs/claude/CLAUDE-DOC-AUDIT.md#6-significant-and-minor-findings)).
Its fix makes that test fail; the same change
declares the test with `it`, moves it to the regression tests of its area
([Known Bugs](docs/engineering.md#known-bugs) lists them, and
[Test Files](docs/engineering.md#test-files) gives each one's area), and
removes the row. The known-bug file and the table go with the last test
and row, since vitest fails a test file that holds no test. A bug found in
work not yet committed is fixed in that work, with an ordinary test.
