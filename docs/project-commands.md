# crypto-price-fetchers — Project Commands

Every command of crypto-price-fetchers, the owner's repo of code his
projects share, with what each does and what to type. Most run through npm, from a `package.json`: those its top `package.json` defines,
which run from the repo's top folder, and those of crypto-price-filler,
its tool that fills a CSV's price columns, which has a package of its own.
The rest run with `node`, or `source`, at a terminal
([Commands Run Without npm](#commands-run-without-npm)).

Each command runs on both major versions of Node the repo supports: 26 and 24.

Companion to [`docs/engineering.md`](engineering.md), which covers how the
gates work. This file covers how to drive them. The tools and terms it
names without introducing them are in [`docs/glossary.md`](glossary.md).

---

## Table of Contents

- [Passing Flags](#passing-flags)
- [Operating-System Programs](#operating-system-programs)
- [Api Keys](#api-keys)
- [Build](#build)
- [Summ CSV Files](#summ-csv-files)
- [Developer Tools](#developer-tools)
- [Test](#test)
- [Commands That Are Usually Not Run Alone](#commands-that-are-usually-not-run-alone)
- [crypto-price-filler's Commands](#crypto-price-fillers-commands)
- [Commands Run Without npm](#commands-run-without-npm)
- [See Also](#see-also)

---

## Passing Flags

Run with `npm run <name>`; `test` also works without `run`. Flags go after
a `--` separator, which tells npm the rest belongs to the script; a word
with no dashes, such as `apps-script`, needs none. A command that runs one
of the repo's command lines passes `--help` on to it, which then lists its
options, examples of its common uses and its exit codes:
`npm run build -- --help`. These three commands replace the saved key of
DexTools, a service that gives current prices ([Api Keys](#api-keys)),
run the tests whose names hold `unlockApiKeys` ([Test](#test)), and give the Sheets scripts as one file, with their keys ([Build](#build)):

```sh
npm run api-keys -- set dextools
node --test --test-timeout=60000 --test-name-pattern="unlockApiKeys" "test/*.test.js"
npm run build apps-script
```

---

## Operating-System Programs

One program the build step uses comes from the computer's operating
system rather than from npm: the clipboard tool, which puts the built
file on the clipboard. One command says whether it is installed and
installs it where it is missing.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `os-dependencies` | `--help` | Runs `install/install-os-dependencies.js`. Says which clipboard tool is installed: pbcopy on macOS, clip on Windows, wl-copy, xclip or xsel in a Linux desktop session. Where none is, it installs wl-clipboard for a Wayland session or xclip for an X11 one with Homebrew, when `brew` is installed. Without Homebrew, it recommends installing it, as <https://brew.sh> says, then running the command again, and, where apt is installed, asks whether to install the package with `sudo apt install -y` instead. With neither, or when an install fails, it names the package to install by hand. With no desktop session open, as over ssh, it installs nothing. Exits with 0 when nothing is missing, 1 when a program still is or an argument is not one it takes. | `npm run os-dependencies` · `node install/install-os-dependencies.js` |

---

## Api Keys

The api keys the programs send are kept encrypted in `api-keys.json`, in
the folder of the user's own files
([Configure](../README.md#configure)), by this repo's key store,
`api-key-store/`. One command runs its key manager.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `api-keys` | `set <service>`, `rank`, `check-password`, `--help` | The key manager. Lists each key the top `config-example.json` names under `apiKeys`, or the user's `config.json`, numbered in the order it lists them in, saved or not, never showing a key's characters, and asks for each one not saved, and, after the first key typed in a run, for the password, which gets three tries when typed; a password refused ends the run. Each key is saved, encrypted, once its service takes it. It then asks for each order of priority not saved, of the services `priceServices` lists for each job, current values, then historical values, typed as the services' numbers, highest priority first; where more than one service can do one job, the programs ask them in its order. `set <service>` replaces one key. `rank` shows each order of priority, the historical one with a note that a paid plan's CoinGecko key ranks GeckoTerminal with CoinGecko, and saves a new one. `check-password` says, by its exit code, whether the password in `API_KEYS_PASSWORD` opens every key saved; `bin/unlock-api-keys.sh`, the script that keeps the password for a terminal, runs it. Installed from npm, the command `crypto-price-fetchers-api-keys`, typed in any folder, takes the same commands. | `npm run api-keys` · `npm run api-keys -- set coingecko` · `npm run api-keys -- rank` · installed: `crypto-price-fetchers-api-keys rank` |

`source ./bin/unlock-api-keys.sh`, a script in the repo's `bin/` folder,
keeps the password for a terminal ([Commands Run Without npm](#commands-run-without-npm));
[the key store's README](../api-key-store/README.md) explains the store.

---

## Build

A spreadsheet runs the Sheets scripts from its project in Apps Script, which cannot read the key file and runs every script file in one global scope,
so the scripts are pasted as one file, with the keys written in. One
command gives that file.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `build` | `apps-script`, `--file`, `--help` | `apps-script` first reads the settings each Node version, the script's twin that runs it on Node, reads, its shipped defaults in its config-example.json with its config.json laid over them, and checks them as that Node version does, stopping, with every problem listed, when a file sets a field the script does not take or a value of the wrong kind, or the shipped defaults leave a field out. It then asks whether to include the Google Sheets functions of DEX Screener (Enter or y includes them, n leaves them out), naming the commit of DEX Screener's repo they come from, and saying that the step is optional and that a build that fails should be run again with n. On a yes, it checks that those files are the ones this repo pinned: it downloads each and compares its SHA-256 with the one written in the repo, the check `audit:dex-screener` runs on its own; then it prints the result and compiles the files it checked. Then it opens the saved keys, as the programs do, and joins the menu, the address checks of `lib/address-styles.js`, compiled with the packages they import, every Sheets script and DEX Screener's functions into one file, with the keys, the orders of priority, the token list, those settings, and the pages of the menu's User Manual, How To Get Started and Help set at its end. It puts the file on the clipboard, says how to paste it, waits for Enter, and clears the clipboard. With no clipboard tool installed, on a Linux desktop with Homebrew or apt, it offers the install `os-dependencies` runs; declined, failed, or with no install to offer, it warns, when the file holds a key, that the keys go to disk in the clear, then writes the file to `dist/apps-script/crypto-price-fetchers.gs`, readable by the owner alone. With `--file`, it writes the file there in place of the clipboard, after the same warning, and prints its path. It takes no other argument; `--help` gives its exit codes. | `npm run build apps-script`; `npm run build apps-script -- --file` |

---

## Summ CSV Files

Every CSV file the owner imports into Summ is written by one utility, this repo's `summ-csv/`,
which checks every row first and writes nothing while any row breaks a
rule ([its README](../summ-csv/README.md) lists the rules). The Summ price
filler, a command of crypto-price-filler's package, fills the USD reference
prices of a CSV file for Summ whose rows hold many tokens, and writes the
file again through that utility.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `summ-csv` | `--rows <file>`, `--template <file>`, `--out <file>`, `--replace`, `--help` | Reads a JSON array of rows from `--rows`, checks each, and writes the file at `--out`: the header of the template at `--template`, as it is written there, then a line per row. Prints the rows written and where, with exit code 0, or every problem with its row, with exit code 1. A file already at `--out` is written over only with `--replace`. The example keeps the rows and the template in `summ-csv/input/`, and the csv in `summ-csv/output/csv/`, folders where git keeps nothing but the folder. Installed from npm, the command `summ-csv`, typed in any folder, takes the same flags. | `npm run summ-csv -- --rows summ-csv/input/rows.json --template summ-csv/input/advanced-template-reference.csv --out summ-csv/output/csv/missing.csv` · installed: `summ-csv --rows rows.json --template advanced-template-reference.csv --out missing.csv` |
| `summ-price-filler` | `--input <file>`, `--output <file>`, `--replace`, `--mode <mode>`, `--overwrite`, `--verbose`, `--help` | Runs `bin/end-user/summ-price-filler.js`. Reads the CSV file for Summ at `--input` and prices each row of a type the settings' `pricedTypes` name, by its own token at its own `Timestamp (UTC)`, in USD, at the price `--mode` names (high, low or close), or the settings' `priceTarget` when it is not typed. A row with a reference price in USD already is kept unless `--overwrite` is typed, and a reference price in another currency, such as DAI, is turned into USD at the price `--mode` names, whatever the row's type. Writes the file at `--output`, through summ-csv, with the input's header as it is written there, prints a report, then a warning of the days whose prices lie [far apart](price-determination-rules.md#prices-far-apart-on-one-day), when a day has them, and exits with 0. A file already at `--output` is written over only with `--replace`. When it writes no file it exits with 1; `--help` gives each case. The example keeps the input in crypto-price-filler's `input/` and the output in its `output/csv/`, folders where git keeps nothing but the folder. Installed from npm, the command `summ-price-filler`, typed in any folder, takes the same flags. | `npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv` · installed: `summ-price-filler --input wallet.csv --output wallet-priced.csv` |

---

## Developer Tools

These commands check or fix the form of the code: `lint` runs the checks,
and `format` and `lint:fix` make the fixes the tools can make.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `format` | — | The write pass of Prettier over every JavaScript, Sheets script, JSON and YAML file but those `.prettierignore` names. | `npm run format` |
| `knip:files` | — | The dead-code check: fails on any file nothing reaches. `lint` runs it. | `npm run knip:files` |
| `lint` | — | The linters: ESLint, with its rules and `no-or-default`, this repo's rule against a default made with `\|\|`; markdownlint; Prettier in check mode; actionlint, on the GitHub Actions workflow files, run from its official release by this repo's bin `run-actionlint`, which checks the release's SHA-256; zizmor, on the workflows and the actions the repo defines, failing on a finding of high severity, run from its official release by this repo's bin `run-zizmor`, which checks that release's SHA-256 too; and knip's check for files nothing uses. husky runs it before each commit. | `npm run lint` |
| `lint:fix` | — | ESLint and markdownlint with their fixes, then `format`. | `npm run lint:fix` |

---

## Test

These commands run the gates: the tests and the audits. `check` runs all of
them, after the lint, and must pass before a commit and a push.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `audit:actionlint` | `--help` | Runs `run-actionlint --check`: downloads every archive of the release of actionlint that `lint` runs, and fails when one cannot be downloaded, or its SHA-256 or its program's differs from the one `actionlint/release.js` pins; npm audit does not cover actionlint, which is no npm package. `audit:deps` runs it. | `npm run audit:actionlint` |
| `audit:deps` | — | `npm audit` at the `high` threshold over every package the one lockfile holds, the repo's and crypto-price-filler's, the development packages among them, then `audit:dex-screener`, `audit:actionlint` and `audit:zizmor`. | `npm run audit:deps` |
| `audit:dex-screener` | `--help` | Downloads each file of DEX Screener's Google Sheets functions at the commit the build step uses, and fails when one cannot be downloaded or its SHA-256 differs from the one the build checks; npm audit does not cover that code. `audit:deps` runs it. | `npm run audit:dex-screener` |
| `audit:secrets` | — | Every file of the repo but those `.secretlintignore` names, checked for keys and credentials by secretlint. | `npm run audit:secrets` |
| `audit:security` | — | The security lint, ESLint with `eslint-security.config.js`: the rules of eslint-plugin-security, against code open to attack, of eslint-plugin-no-secrets, against strings that look like keys, and `no-secret-logging`, this repo's rule against printing a name that may hold a secret. | `npm run audit:security` |
| `audit:zizmor` | `--help` | Runs `run-zizmor --check`: downloads every archive of the release of zizmor that `lint` runs, and fails when one cannot be downloaded, or its SHA-256 or its program's differs from the one `zizmor/release.js` pins; npm audit does not cover zizmor, which is no npm package. `audit:deps` runs it. | `npm run audit:zizmor` |
| `check` | — | The full gate: `lint`, `test:coverage`, `test:filler`, `audit:deps` (with `audit:dex-screener`, `audit:actionlint` and `audit:zizmor`), `audit:security` and `audit:secrets`, in that order, stopping at the first that fails. | `npm run check` |
| `format:check` | — | Prettier in check mode; fails rather than rewriting. | `npm run format:check` |
| `test` | — | The tests of the runner, which runs a Sheets script under Node; the Node versions; the build step; the menu the built file adds to a spreadsheet; the price clients of the services that price pools; the key store; the two lint rules; the versions tool; the Summ CSV writer; the runners of actionlint and zizmor, and the steps they share; the shared helpers; the system test of the package, in a container of LXD, where LXD can run one; the developer's check in `util/dev-tools/`, against a stand-in web; every command line's help, and its help into a closed pipe; the package's exports; and the repo's tracked files, held to the checks of `lib/repo-checks.js`; on Node's test runner. The tests whose names hold some words run as `node --test --test-timeout=60000 --test-name-pattern="openAppsScript" "test/*.test.js"`. | `npm test` |
| `test:coverage` | — | The same tests with coverage, failing below 80% of lines covered. | `npm run test:coverage` |
| `test:filler` | — | crypto-price-filler's `test:strict`, from the top folder, in its workspace (`--workspace`). | `npm run test:filler` |

`test` and `test:coverage`, and so `check`, pass `--test-timeout=60000`
to Node's test runner: a test or hook still running after a minute
fails, by name, and the rest of its file runs, but for the system test's
hooks and tests, which give their own limits
([Tests](engineering.md#tests)). crypto-price-filler's tests run on vitest, which fails a
test after 5 seconds, unless the test gives its own limit.

---

## Commands That Are Usually Not Run Alone

npm runs this command itself, before another one.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `prelint` | — | Runs before `lint`; installs the husky hooks, so the pre-commit hook is in place once `lint` or `check` has run. It is here rather than in `prepare` ([What Installing It Runs](architecture.md#what-installing-it-runs)). | automatic |

---

## crypto-price-filler's Commands

crypto-price-filler is a package of its own, a workspace of the top
package, with its own commands. They run in
`fetch-from-any-exchange/crypto-price-filler/`, after `npm ci` in the
repo's top folder, which installs its packages too. Its lint is the top
folder's.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `clean` | — | Remove the files a test run can leave: `output/csv/mock-filled*.csv`, which the run with real data in `index.js`'s header writes, and `test.log` and `test.html`, which the header's commands that save the tests' logs write. | `npm run clean` |
| `start` | the tool's options; `--help` | Run the tool: read a CSV, fill its price columns, write the output. See its README. | `npm start -- --token=xtm --input=input/in.csv --output=output/csv/out.csv` |
| `test` | — | vitest, with coverage, quietly. | `npm test` |
| `test:ci` | — | vitest with coverage and no cache. | `npm run test:ci` |
| `test:debug` | — | vitest with `VERBOSE=1`, the verbose reporter, coverage and no cache. | `npm run test:debug` |
| `test:strict` | — | `validate-parse`, then the tests with coverage, failing below 80% of lines covered. What `npm run check` runs. | `npm run test:strict` |
| `test:watch` | — | vitest in watch mode, with coverage. | `npm run test:watch` |
| `validate-parse` | — | Runs the command line, `bin/end-user/crypto-price-filler.js`, with `--help`, so a broken import fails before the tests run. | `npm run validate-parse` |

---

## Commands Run Without npm

These command lines run with `node`, or, for the password script,
`source`, at a terminal, from the repo's top folder: the Node version of
each Sheets script, which prints the number the script gives a cell,
crypto-price-filler's command line and its backfill, the Summ price filler, the script that
keeps the key store's password for a terminal, the runners of actionlint and zizmor, which `lint`, `audit:actionlint` and `audit:zizmor` run, the migrate program, run once in a clone of an earlier version, and the developer's check of the current-price script's ranked services against the real ones, in `util/dev-tools/`, whose use [The Developer's Tools](dev-tools.md) describes. The other programs in `bin/end-user/` and
`bin/` run through the npm targets above, the key manager as `api-keys`
and the Summ CSV writer as `summ-csv`, or, the versions tool, in a
project that installs a package from GitHub (See Also, below). Each Node command
line answers `--help` with its options, examples and exit codes;
[the README's Run](../README.md#run) shows those an end user runs at
work, the backfill among them, with the command the package on npm gives
for each program of `bin/end-user/`, which takes the same flags, and
[The Programs in `bin/`](engineering.md#the-programs-in-bin) the
password script and the runners of actionlint and zizmor.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `node bin/end-user/crypto-price-fetchers.js` | `price <chain> <token>`, `fdv <chain> <token>`, `current-price <chain> <token>`, `current-fdv <chain> <token>`, `sea-creature-size <fraction>`, `--pool <address>` (after `price`, `fdv`, `current-price` or `current-fdv`), `--config <file>`, `--verbose`, `--help` | The Node version of the current-price script, `crypto-price-fetchers/src/crypto-price-fetchers.gs` and `crypto-price-fetchers-current.gs`: a token's price, or fully diluted value (FDV), in USD now, from DexTools, or from x1.ninja for X1, which needs `--pool`; with `current-price` or `current-fdv`, from the first service, in the order of priority for current values, that has it, for a token's EVM or SVM address or the symbol of a token in `supported-tokens.json`, such as `btc`; or, with `sea-creature-size`, the sea creature size of a holding, from its fraction of a token's fully diluted total. `--config` names a settings file in place of `crypto-price-fetchers/config.json`. Installed from npm, the command `crypto-price-fetchers`, typed in any folder, takes the same flags. | `node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39` · `node bin/end-user/crypto-price-fetchers.js current-price bitcoin btc` · installed: `crypto-price-fetchers current-price bitcoin btc` |
| `node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js` | `<token> <date>`, `--tz <abbreviation>`, `--mode <mode>`, `--config <file>`, `--verbose`, `--help` | The Node version of the any-time script: a coin's USD price at a past time, from MEXC, CoinGecko and CoinPaprika, in [their order](price-determination-rules.md#the-order-of-the-sheets-sources). `--config` names a settings file in place of `fetch-from-any-exchange/config.json`. Installed from npm, the command `getPriceOfAnyCryptoAtAnyTime`, typed in any folder, takes the same flags. | `node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js btc "2026-01-15 14:30:00"` · installed: `getPriceOfAnyCryptoAtAnyTime btc "2026-01-15 14:30:00"` |
| `node bin/end-user/crypto-price-filler.js` | `--token <symbol>`, `--input <path>`, `--output <path>` (each required), `--replace`, `--mode <mode>`, `--tz <zone>`, `--list-valid-timezones`, `--backfill-highest`, `--backfill-lowest`, `--verbose`, `--version`, `--help` | crypto-price-filler's command line: fills the price columns of a CSV file of dated rows with the token's USD price at each row's time, from the pools a token trades in and from MEXC, CoinGecko and CoinPaprika, in [their order](price-determination-rules.md#the-order-of-the-fillers-sources); a row no service priced gets `Error`. A file already at `--output` is written over only with `--replace`, and once the file is written the run warns of the days whose prices lie [far apart](price-determination-rules.md#prices-far-apart-on-one-day). A file that lacks its column of dates or of amounts stops the run before a price is asked for ([Usage of crypto-price-filler.js](../README.md#usage-of-crypto-price-fillerjs)). It loads the package in `fetch-from-any-exchange/crypto-price-filler/`, whose `npm start` runs it too; `--input` and `--output` are read from the folder it runs in. With no `--mode` or `--tz`, it takes the settings' `PRICE_TARGET` and `TIME_ZONE`. Your files go in its package's `input/`, and its examples write in its `output/csv/`; git keeps nothing in either folder but the folder. Installed from npm, the command `crypto-price-filler`, typed in any folder, takes the same flags. | `node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv` · installed: `crypto-price-filler --token=grc --input=mining.csv --output=output.csv` |
| `node bin/end-user/backfill.js` | `--input <path>`, `--output <path>`, `--backfill-highest`, `--backfill-lowest`, `--verbose`, `--version`, `--help` | crypto-price-filler's backfill: fills each price the filler marked `Error`, in a CSV it wrote, with the price of the nearest priced row before or after it, the higher of the two or the lower, asking no service. `--input` and `--output` are read from the folder it runs in, and with no `--output` it writes over the input. A file that lacks a column backfill needs stops the run and is left as it was ([Usage of backfill.js](../README.md#usage-of-backfilljs)). Installed from npm, the command `crypto-price-backfill`, typed in any folder, takes the same flags. | `node bin/end-user/backfill.js --input=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest` · installed: `crypto-price-backfill --input=output.csv --backfill-highest` |
| `node bin/end-user/summ-price-filler.js` | `--input <file>`, `--output <file>`, `--replace`, `--mode <mode>`, `--overwrite`, `--verbose`, `--help` | The command line the npm target `summ-price-filler` runs ([Summ CSV Files](#summ-csv-files)). `--input` and `--output` name paths from the folder it runs in. Installed from npm, the command `summ-price-filler`, typed in any folder, takes the same flags. | `node bin/end-user/summ-price-filler.js --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv --mode high` · installed: `summ-price-filler --input wallet.csv --output wallet-priced.csv --mode high` |
| `node bin/run-actionlint.js` | `[files...]`, `--check`, `--help` | Runs actionlint from its official release: on its first run it downloads the archive for this system, refuses it unless its SHA-256, and its program's, are those `actionlint/release.js` pins, keeps the program in `node_modules/.cache/actionlint/`, and runs it on the files named; later runs check the kept program's SHA-256 again. `--check` downloads every archive of the release and checks each, and its program, running nothing. `lint` runs it on `.github/workflows/*.yml`, and `audit:actionlint` with `--check`. | `node bin/run-actionlint.js .github/workflows/*.yml` |
| `node bin/run-zizmor.js` | `[inputs...]`, `--min-severity <level>`, `--check`, `--help` | Runs zizmor from its official release, with `--offline`, on the workflow files, action files and folders named: its first run downloads the archive for this system, refuses it unless its SHA-256, and its program's, are those `zizmor/release.js` pins, and keeps the program in `node_modules/.cache/zizmor/`; later runs check the kept program's SHA-256 again. `--min-severity` reports only the findings of that severity or worse: `informational`, `low`, `medium` or `high`. `--check` downloads every archive of the release and checks each, and its program, running nothing. `lint` runs it with `--min-severity high` on the repo's top folder, and `audit:zizmor` with `--check`. | `node bin/run-zizmor.js --min-severity high .` |
| `node bin/migrate-to-config-under-home-dir.js` | `--help` | Moves each file of the user's that a clone of an earlier version kept in its own folders, the five `config.json` files and `api-keys.json`, to the same path in the folder of the user's own files, printing each move, or moves none when any is there already, naming each; until then, each program but its help stops with exit code 1 ([Files Left in a Clone](architecture.md#files-left-in-a-clone)). Exits with 0 when the files were moved or none was left, and 1 when none was moved. | `node bin/migrate-to-config-under-home-dir.js` |
| `node util/dev-tools/current-services-check.js` | `--case <text>`, `--service <names...>`, `--help` | A developer's check, run by hand, of `getTokenCurrentPrice` and `getTokenCurrentFDV` against the real services the script asks without a key, DEX Screener, CoinGecko's public api and CoinPaprika's free server: each service's price and FDV of ten tokens, side by side. `--case` asks only for the tokens whose name holds its text, `--service` only the services it names. [The Developer's Tools](dev-tools.md#current-services-checkjs) says how to run it and read what it prints. | `node util/dev-tools/current-services-check.js --service coingecko` |
| `source ./bin/unlock-api-keys.sh` | `--help` | Asks for the key store's password, showing nothing typed, checks that it opens every key saved, which any password does while no key is saved, and keeps it in `API_KEYS_PASSWORD` for the terminal, so the programs open their keys without asking. Runs in bash or zsh, and returns 0 when it keeps the password, 1 when it keeps none. `--help`, or `-h`, prints its help, asks nothing and returns 0. Installed from npm, it is in the package's folder, in the folder `npm root --global` prints, and is sourced from any folder ([unlock-api-keys.sh](engineering.md#unlock-api-keyssh)). | `source ./bin/unlock-api-keys.sh` · installed: `source "$(npm root --global)/crypto-price-fetchers/bin/unlock-api-keys.sh"` |

---

## See Also

This repo's bin, `github-project-deps`, the versions tool, is no command
of this repo: a project that installs a package from GitHub runs it, as
`npm run github-project-deps -- main` or `-- release`. Its bin `summ-csv`
is the command above, for a project that installs this repo, and its bins
`run-actionlint` and `run-zizmor` are the actionlint and zizmor of
`lint` above.

- [Which version they install](architecture.md#which-version-they-install)
  — what that bin does.
- [`docs/engineering.md`](engineering.md) — the gates, the tests and CI,
  the checks GitHub Actions runs on each pull request and each push to `main`.
- [`docs/architecture.md`](architecture.md) — how the parts fit.
- [LP Ranger's `docs/claude/CLAUDE-CI.md`](https://github.com/nottoseethesun/lp-ranger/blob/main/docs/claude/CLAUDE-CI.md)
  — the merge protocol these gates feed.
