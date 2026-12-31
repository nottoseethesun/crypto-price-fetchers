# crypto-price-fetchers — System Architecture

crypto-price-fetchers prices crypto tokens in USD: the price now, from the pools of decentralized exchanges or from services that gather the exchanges' prices,
and the price at a past minute, from centralized exchanges and, for a token
that trades in pools, from the services that price those pools. It does so
in Google Sheets, as Apps Script, and on a computer, as programs that run the same scripts on Node. Other projects of the owner's build on it, LP Ranger, his bot that
manages his liquidity positions, among them
([Projects That Use This One](#projects-that-use-this-one)).

Three companion references sit alongside this one:

- [`docs/engineering.md`](engineering.md): the files on disk, the gates,
  the tests and CI, the checks GitHub runs on each pull request and each
  push to `main`.
- [`docs/project-commands.md`](project-commands.md): every command,
  those the repo's `package.json` gives npm to run and those run with
  `node` or `source`, with its flags.
- [`docs/glossary.md`](glossary.md): the tools and terms the docs name
  without introducing them, such as npm, Apps Script or CoinGecko.

---

## Table of Contents

- [The Parts](#the-parts)
- [The Sheets Scripts](#the-sheets-scripts)
- [The Runner](#the-runner)
- [The Node Versions](#the-node-versions)
- [The Build Step](#the-build-step)
- [crypto-price-filler](#crypto-price-filler)
- [Prices of Tokens That Trade in Pools](#prices-of-tokens-that-trade-in-pools)
- [The Key Store](#the-key-store)
- [The Summ CSV Writer](#the-summ-csv-writer)
- [Settings Files](#settings-files)
- [Addresses](#addresses)
- [Projects That Use This One](#projects-that-use-this-one)
  - [Which Version They Install](#which-version-they-install)
  - [What Installing It Runs](#what-installing-it-runs)
- [Technology Choices](#technology-choices)

---

## The Parts

The Sheets scripts do the pricing. The other parts run the scripts on a
computer, price a whole CSV file, keep the api keys, stop a key from being
printed, set a project's dependencies from GitHub to a branch or a
release, check GitHub Actions workflows with actionlint and zizmor, and
write the CSV files the owner imports into Summ.

`bin/`, with its subfolders, is the place for the app-level programs
that are run from a terminal, and not for tools: `bin/end-user/` holds
those the app's end user runs, who is usually not its developer, typically
a person at the keyboard typing in a terminal, and `bin/` itself the
others. The package on npm gives each program of `bin/end-user/` as a
command, which `bin` in package.json names, with every file it needs
([Node and the Packages](../README.md#1-node-and-the-packages)). Each of the two
price tools has a folder of its own at the repo's top, which holds its
Sheets scripts, in its `src/`, its README and its settings:
`crypto-price-fetchers/`, a token's price now, and
`fetch-from-any-exchange/`, a token's price at a past time, by the
script this doc calls the any-time script,
`getPriceOfAnyCryptoAtAnyTime.gs` and its two other files, with
crypto-price-filler's package, which prices from the pools of
decentralized exchanges as well as from centralized ones. The top `src/` holds the menu, its Settings dialog and the dialog's page, and the test to run in Apps Script; the build's
tools are in `build/tools/`, the install of the operating system's
programs the tools use in `install/`, each of those run through its npm
target, a developer's own tools, run by hand with `node`, in
`util/dev-tools/`, the code of one-time migrations, a spreadsheet's, run
from Apps Script's editor, and the move of the user's files out of a
clone, in `util/migration/`, and the code the programs share in
folders of its own; the file the build writes, with `--file` or when there
is no clipboard, goes to `dist/apps-script/`, which git ignores.

The owner's own files for a tool that reads them, crypto-price-filler or
the Summ CSV writer, are kept in its folder's `input/`, and it writes its
results in its folder's `output/`, in a folder for each kind of file, such as
`output/csv/`, at the paths its options name, which the tool requires.
Those files hold the owner's data, and the repo is public,
so each of those folders holds a `.gitignore` of its own, which git keeps
there and nothing else: its rules keep every other file in the folder,
at any depth, out of git, and out of the package npm packs, since npm
reads a folder's own `.gitignore`, though not the repo's top one, for
the files of a folder `package.json`'s `files` names, as it names
`summ-csv/`. The format check and the secret scan pass over the folders
too.

| Part | Where | What it is |
| ---- | ----- | ---------- |
| The Sheets scripts | `crypto-price-fetchers/src/crypto-price-fetchers*.gs`, `fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime*.gs`, `src/crypto-price-fetchers-menu.gs`, `src/crypto-price-fetchers-settings.gs`, `src/crypto-price-fetchers-settings-page.gs`, `src/crypto-price-fetchers-tests.gs` | Apps Script functions a sheet's cells call, and the menu that runs them again, shows their help, and shows the Settings dialog, whose settings refresh them by themselves. |
| The runner | `apps-script-runner/` | Runs a Sheets script under Node, unchanged. |
| The Node versions | `bin/end-user/crypto-price-fetchers.js`, `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js` | Each Sheets script as a Node module and a command line, through the runner. |
| The build step | `build/tools/build.js`, `build/tools/apps-script-build/`, `build/tools/audit-dex-screener.js` | Joins the Sheets scripts, and, when asked, the Google Sheets functions that DEX Screener publishes, into one file with the saved api keys set at its end, on the clipboard, for one paste into Apps Script; and audits DEX Screener's files. |
| The install of the operating system's programs | `install/install-os-dependencies.js`, `install/os-dependencies.js` | `npm run os-dependencies`: says which of the programs the tools use from the computer's operating system, rather than from npm, is installed, today the build's clipboard tool, and installs what is missing: with Homebrew, or, without it, it recommends Homebrew and offers apt. The build offers the same install when it finds no clipboard tool. |
| crypto-price-filler | `fetch-from-any-exchange/crypto-price-filler/`, started by `bin/end-user/crypto-price-filler.js`, `bin/end-user/backfill.js` and `bin/end-user/summ-price-filler.js` | A Node tool that fills a CSV's price columns, row by row, from the pools' price services and the any-time script's sources. A package of its own, which the top package names as a workspace, so one `npm ci` installs both. It holds the Summ price filler, in `summ-price-filler/`, a command that prices a csv file for Summ whose rows hold many tokens, each row by its own token at its own time ([crypto-price-filler](#crypto-price-filler)). |
| The price clients | `dex-prices/` | Moralis, GeckoTerminal and DexTools, which price a token from a blockchain's pools, GeckoTerminal through CoinGecko's Pro api when it is given the key of a paid plan, and the one loop that sends a refused request again. |
| The key store | `api-key-store/`, `bin/end-user/manage-api-keys.js`, `bin/unlock-api-keys.sh` | Api keys kept encrypted with a password. |
| The lint rules | `eslint-rules/` | `no-secret-logging.js`, the security lint's, refuses printing a name that may hold a secret; `no-or-default.js`, the lint's, refuses a default made with `\|\|`. |
| The versions tool | `bin/github-project-deps.js`, `github-project-deps/` | The bin `github-project-deps`, which sets a project's dependencies from GitHub to their projects' main branch or latest release. |
| The actionlint runner | `bin/run-actionlint.js`, `actionlint/` | The bin `run-actionlint`, which runs actionlint from its official release, refused unless its SHA-256, and the program's in it, are the ones this repo pins. |
| The zizmor runner | `bin/run-zizmor.js`, `zizmor/` | The bin `run-zizmor`, which runs zizmor from its official release, refused unless its SHA-256, and the program's in it, are the ones this repo pins; the two runners share those steps, in `lib/pinned-release.js`. |
| The developer's tools | `util/dev-tools/current-services-check.js` | Run by hand: a check of `getTokenCurrentPrice` and `getTokenCurrentFDV` against the real services the script asks without a key, which prints each service's numbers side by side ([The Developer's Tools](dev-tools.md)). |
| The migration of a sheet | `util/migration/migrate-to-current-price-functions.gs` | Pasted into a spreadsheet's project and run once from Apps Script's editor: renames each call of `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV` in the sheet's formulas to `getTokenCurrentPrice` and `getTokenCurrentFDV`, keeping the arguments ([its README](../util/migration/README.md)). |
| The move of the user's files out of a clone | `bin/migrate-to-config-under-home-dir.js`, `util/migration/files-left-in-clone.js`, `util/migration/clone-files.js`, `util/migration/clone-files-hidden.js`, `util/migration/clone-files-hidden-preload.js` | Moves the user's files that a clone of an earlier version kept in its own folders to the folder of the user's own files, stops each program while the clone holds one, and hides them from the tests ([Files Left in a Clone](#files-left-in-a-clone)). |
| The Summ CSV writer | `bin/summ-csv.js`, `summ-csv/` | Writes the CSV files the owner imports into Summ, once every row has passed its rules: `npm run summ-csv`, the bin `summ-csv`, and `writeSummCsv` for a program. |
| The shared helpers | `lib/` | Code more than one part uses, exported by the package's name for the projects that install this repo (`exports` in package.json): `messageOf`, which gives the message of something thrown (`crypto-price-fetchers/lib/message-of`); the checks of a command line's help, every option its examples use listed in it among them, and of its help into a closed pipe, each help run with the command line's own environment laid over the one it runs in (`…/lib/command-line-help`); the steps of a system test of a package in a container of LXD (`…/lib/lxd-system-test`); for tests, `STAND_IN_SETTINGS_PRELOAD`, a preload for `node --import` that makes a program a test starts read settings files of the test's own, and find them there, each by its full path, through any link, in place of those beside its code, and `standInSettings`, which makes the environment variable that hands them, `STAND_IN_SETTINGS`, so no test reads the owner's `config.json` (`…/lib/stand-in-settings`); `endQuietlyWhenOutputCloses`, which ends a command line quietly when the program reading its output stops (`…/lib/closed-output`); `dayStartSeconds`, a day of the calendar written YYYY-MM-DD as the start of that day, in UTC or in a time zone, the first second whose date in the zone is the day, refusing a day the calendar does not have, and `nextDayStartSeconds`, the start of the day after it, where a range that ends with the day ends, read in the zone, since a day of summer time's start or end lasts 23 or 25 hours (`…/lib/calendar-day`); the reading of a time zone named in full, as the IANA time zone database names it, such as America/Chicago, or UTC, in any letter case: `canonicalTimeZone`, which gives the name as Node's list of zones spells it, or null, `validTimeZones`, the zones taken, `timeZoneArgument`, which refuses any other name as commander parses an option, and `platformTimeZone`, the zone the platform runs in, read when it is asked for (`…/lib/time-zone`); `isHttpUrl` (`…/lib/http-url`); `printWarning`, which prints a warning in LP Ranger's colors of a warning at a terminal, a line at a time, and plain to a file or a pipe, and `warningText`, which gives one line so (`…/lib/terminal-colors`), the one way the repo's programs print a warning ([Colors](engineering.md#colors)); the checks of a repo's tracked files: EVM addresses in EIP-55's form, the npm targets and test files the docs must name, the links in the docs, which must point at files, folders and headings the repo keeps, and the paths in their code spans that start at the doc's own folder, which must point at files and folders it keeps, and the `config-example.json` beside every `config.json` (`…/lib/repo-checks`); `fetchWithinTimeLimit`, which sends a request and reads its whole answer within a time limit, naming the service when the time runs out (`…/lib/time-limited-fetch`): the price clients, the runner, the key store's checks and the downloads of actionlint's and zizmor's releases and of DEX Screener's files send their requests through it; the checks of a settings file against its JSON Schema: the kinds of value, with the words of a refusal (`…/lib/settings-schema`), and `readSettingsFile`, which reads a settings file and checks it against its schema (`…/lib/settings-file`), as [Settings Files](#settings-files) describes; `checkConflicts`, which refuses a typed option that conflicts with one a settings file sets (`…/lib/option-conflicts`); `newFileRefusal`, which says why a folder refuses a new file, by making one there and removing it, for a command line that checks the folders of the files it writes before it asks a service anything (`…/lib/new-file`); `fileToWriteArgument`, which refuses, as commander parses the option that names a file a command line will write, an empty name, a missing folder, a folder that takes no new file, and, already at the path, a folder, a link that leads nowhere and a file that cannot be written over (`…/lib/file-to-write`); `fileToReadArgument`, which refuses in the same way, for the option that names a file a command line will read, an empty name and a path at which no file is, a folder among them (`…/lib/file-to-read`); and the styles of addresses and transaction hashes, EVM and SVM, each with its checks and the canonical form of each, `isEvmAddress` and `canonicalAddress` among them ([Addresses](#addresses); `…/lib/address-styles`), which the Summ CSV writer, the Summ price filler (`summ-price-filler/token-match.js`), the shared settings reader and its formats `eip55-address` and `svm-address`, the price clients of `dex-prices/`, the check of a repo's tracked files, the Sheets functions of current prices, as `ADDRESS_CHECKS`, and the projects that install this repo use. Four more serve this repo's parts alone, and are not exported: `askLine`, which asks a question at the terminal and gives the line typed (`lib/ask-line.js`); the desktop's clipboard tool, found, handed text, and the package that holds one named (`lib/clipboard.js`); the steps the runners of actionlint and zizmor share, which download a release's archive, check it and keep its program (`lib/pinned-release.js`); and the fetch that gives each try of those downloads a connection of its own (`lib/fetch-on-own-connection.js`). |

---

## The Sheets Scripts

A Sheets script is Google Apps Script: JavaScript that runs on Google's
servers, inside a spreadsheet, where a cell calls one of its functions.

`crypto-price-fetchers/src/crypto-price-fetchers.gs` gives a token's
current price and its fully diluted value, from DexTools, and from x1.ninja for X1. A cell
names the chain and the token, or a pool. With it,
`crypto-price-fetchers-current.gs` gives the same from the price services
in the order of priority for current values (`CURRENT_CONFIG.PRIORITY`),
for an EVM or SVM address, which `ADDRESS_CHECKS` checks, or the symbol
of a token in the repo's token list, `supported-tokens.json`: DexTools,
DEX Screener, CoinGecko, Moralis
and CoinPaprika, as shipped, each passed over when it cannot price what
the cell names, and x1.ninja first on X1 when the cell names a pool
([The Ranked Services](price-determination-rules.md#the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)).
The build step, and the Node version, lay that order, the keys of the
services it asks and the token list over `CURRENT_CONFIG`
(`keyConfig`, `bin/end-user/crypto-price-fetchers.js`).

`fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime.gs` gives a
token's price at a past minute. It reads the candle that holds that minute.
By default, it gives the average of the candle's high and low. A cell can
ask instead for its high, low or close. Its sources are MEXC, CoinGecko and
CoinPaprika. Their order is in [The Order of the Sheet's
Sources](price-determination-rules.md#the-order-of-the-sheets-sources).
`sourcesInPriority` works it out from `CONFIG.API_KEY_PRIORITY` ([The Key
Store](#the-key-store)).

The script is in three files:

- the function and its settings;
- the call's budget, the requests, and the busy and quota messages
  (`-requests.gs`);
- the price sources (`-sources.gs`).

Each file names what it uses from the others. It names them in a `/* global
*/` comment, for the lint.
[`docs/engineering.md`](engineering.md#how-the-sheets-scripts-gs-are-tested)
says how both scripts are tested.

Each source has its own rules for the price of a time. The price rules
doc gives them, source by source: [MEXC](price-determination-rules.md#mexc),
[CoinGecko](price-determination-rules.md#coingecko) and [CoinPaprika](price-determination-rules.md#coinpaprika). They
cover periods not yet over, and a missing key.
[When a Cell Gets No Price](price-determination-rules.md#when-a-cell-gets-no-price) gives a cell's
messages.
[When a Past Price Stops Changing](price-determination-rules.md#when-a-past-price-stops-changing)
says when to freeze a tab.

crypto-price-filler asks each source itself (`sources/exchange.js`). Its
rules are in
[MEXC, CoinGecko and CoinPaprika in the Filler](price-determination-rules.md#mexc-coingecko-and-coinpaprika-in-the-filler).
Say it runs for a high or low without a CoinPaprika key. Say too that the
token has a CoinPaprika id. The filler says so, and asks whether to go on
without it. `utils/coinpaprika-key.js` asks the question.

The script's lock makes many cells take turns at the services. Its cache
answers a question already asked, without asking again. Each call keeps
to 25 seconds (`CALL_BUDGET_MS`).
The details are in
[Before Any Source Is Asked](price-determination-rules.md#before-any-source-is-asked).

Apps Script may refuse a request for its daily quota. Both price scripts
then keep the refusal in the script cache. They keep it for an hour,
under one key. The key has two names: `EXCHANGE_QUOTA_CACHE_KEY` and
`DEXTOOLS_QUOTA_CACHE_KEY`. For that hour, no cell of either script sends
a request. Such a cell shows the quota's message.

`crypto-price-fetchers-menu.gs` adds the Crypto Price Fetchers menu, which
its `onOpen` builds when the spreadsheet opens. The menu's items run a cell
again: each adds a `!` to a cell's formula, then puts the formula back.
They work 20 cells at a time, and wait for those to finish before the next
20. Before each write, the cell's formula is read again, so a cell that
changed during the run, as when the tab is sorted, is left alone and
reported. Clean up errors does this for the cells that show `#ERROR!`, or
a price script's busy message or daily quota's message, which the menu
reads from the scripts' own constants (`DEXTOOLS_BUSY_MESSAGES`,
`EXCHANGE_BUSY_MESSAGES`, `DEXTOOLS_QUOTA_MESSAGES`,
`EXCHANGE_QUOTA_MESSAGES`); Refresh for
every cell that asks for a current value; and Refresh & freeze historical
prices for the past prices of one tab, whose numbers it keeps in place of
their formulas block by block, within the run's time. A current value
that Refresh runs again may come from a script's cache: the scripts keep
a current price or FDV above 0, from any service, for 5 minutes, as the script
is written (`DEXTOOLS_CONFIG.CACHE_SECONDS`), or for the seconds the
cell's fourth argument gives,
and ask again for a 0, an error or a busy message. ⚙️ Settings shows the
Settings dialog. User Manual shows the page the build step
makes from the help sections of the scripts' headers, and ends with the
Canonical Blockchain Names, from
`build/tools/apps-script-build/help-chain-names.md`. No Node version
loads the menu, since it gives no price.

`crypto-price-fetchers-settings.gs` holds the Settings dialog and what
its settings do: two refreshes, which each do what Refresh does, and Last
Good Price, with the cell function `useBestPrice`. The dialog's page,
with its style and its own script, is in
`crypto-price-fetchers-settings-page.gs`.

1. The settings live in a script property, as JSON. They are laid over
   the shipped settings (`SETTINGS_SPEC`) as they are read.
2. The dialog's Save hands them to the script through
   `google.script.run`, Apps Script's call from a page to the script. The
   script refuses a setting it does not read, a
   missing one, or a value the setting does not take. It names every
   problem at once and changes nothing.
3. Two triggers follow the settings, for each person who runs a menu
   item. Refresh on Open's runs as the spreadsheet opens. It refreshes
   the prices now when they are as old as the age chosen, or older.
   Auto-refresh's timer refreshes them at its interval, except while they
   are younger than that interval less a minute.
4. Each menu item first makes or removes the person's triggers the
   settings call for, one of each, the timer made again when its interval
   is not the settings', and does nothing where none can be made, as
   when the spreadsheet opens.
5. The prices' age is a script property. A refresh cut short keeps where
   it stopped, and the next refresh runs from there to the last cell. Once
   a round of runs has reached the last cell, the time the round began is
   kept as the age, and the next refresh starts at the first cell.
6. Refresh on Open and Auto-refresh each hold the spreadsheet's document
   lock while they run, so the two never run at once. The menu's Refresh
   holds none.

Neither refresh runs a cell while the price scripts keep a refusal for
the daily quota. Refresh on Open is on as shipped, at 12 hours;
Auto-refresh is off. The help section of the file's header gives the
choices.

Last Good Price, off as shipped, names a tab and a column, J as shipped. Each run of
`runItem_`, in the menu's file, which each item that runs cells again and each refresh goes through, ends by copying each price now above 0 on that tab
into its row's cell of that column. A row's price now is its one cell
that calls a price-now function; FDV cells do not count. The copy writes
over a number, never a formula or text. `useBestPrice(currentPrice,
lastGoodPrice)` gives the first of the two that is a number above 0, or
else the price now as it is.

`test`, the one test to run in Apps Script, is in
`src/crypto-price-fetchers-tests.gs`: it touches each of the repo's own
parts of the built file once, against the real services.

The owner pastes the one file the build step gives into a spreadsheet's
Apps Script project; the repo is where the scripts change.

---

## The Runner

The runner runs a Sheets script under Node, unchanged, so a Node program
can call the script's functions and get what a cell would show. A script
reaches the world only through Apps Script's services. So the runner gives
it Node versions of the ones it calls: web requests, cache, lock, script
properties, sleep, date formatting and logs (`apps-script-services.js`).

Web requests need more than a stand-in service. In Apps Script,
`UrlFetchApp.fetch` holds the script until the response arrives, then
returns it. In Node, `fetch` returns a promise, and the response arrives
only after the running code has finished. A script's code cannot finish
without its response, so the script cannot run on the thread that does
the request. The runner therefore loads the script in a worker thread of
its own, a second thread of JavaScript that Node runs beside the main one. The worker blocks on each web request while the caller's thread
does it, with the caller's `fetch`, and wakes with the response
(`run-apps-script.js`, `script-worker.js`). The caller's thread never
blocks, so a program that uses the runner goes on with its other work.

A script of several files loads as follows: every file is
compiled first, so one that does not compile stops the load before any
runs, then each runs, in order, in one scope (`load-apps-script.js`).
A script may read libraries as globals: a Node version names each, a
global's name, a module's path and the functions of the module the global
holds (`libraries`), and the worker imports the module and hands the
script those functions under that name before its files run. The
current-price script reads `ADDRESS_CHECKS` so, the address checks of
`lib/address-styles.js`, which use the modules of ethers 5 and
`@solana/addresses`; the build step compiles the same module into a part
of the built file ([The Build Step](#the-build-step)).

The runner also lays a config over the script's config objects, such as an
api key the script reads from `CONFIG`. A Node version's settings are its
shipped defaults, the `config-example.json` in its tool's folder, which
must set every field its schemas name, with its config file laid over
them; the runner checks both files against the Node version's schemas of
those objects before the script opens (`config-file.js`). It holds every
config it lays to a schema built from the objects
themselves: each field an object has, of the JSON type of the value
the script gives it, or of any type where the script leaves it null
(`load-apps-script.js`). It sets Script
Properties the script reads, and makes a command line of a script's
functions (`command-line.js`), whose `--verbose` prints each line the
script logs on stderr, marked with its level, a line of the level warn
through `printWarning` ([Colors](engineering.md#colors)). Tests can run a script in their own thread
instead, with stand-in services (`loadAppsScript`), as
[`docs/engineering.md`](engineering.md#the-node-tests) describes.

---

## The Node Versions

A Node version exports a function that opens its Sheets script through
the runner and returns the script's functions, which take the Sheets
arguments and return what the cell would show. It never copies the
script's logic: a fix in the `.gs` fixes both.

What differs from the sheet: there is no daily cap on requests, and no
30-second limit per call, though the any-time script's `getCryptoPrice`
keeps to its 25 seconds a call (`CALL_BUDGET_MS`), and `getTokenCurrentPrice`
and `getTokenCurrentFDV` start no service after their 15
(`CURRENT_CALL_BUDGET_MS`), under Node too; the
cache lasts while the script is open; and the api keys come from the key
store, not the script. Each Node version lays
the keys it opens over the script's config: `bin/end-user/crypto-price-fetchers.js`
opens only the keys its call needs: DexTools' or x1.ninja's, for
`DEXTOOLS_CONFIG.API_KEY` or `X1_CONFIG.API_KEY`, and, for `current-price`
and `current-fdv`, CoinGecko's, Moralis's and CoinPaprika's too, for
`CURRENT_CONFIG`, with the order of priority for current values and the
token list;
`bin/end-user/getPriceOfAnyCryptoAtAnyTime.js` opens CoinGecko's and
CoinPaprika's, for `CONFIG.COINGECKO_API_KEY`, with the CoinGecko key's
type in `CONFIG.COINGECKO_API_KEY_TYPE`, which names the api the script
sends the key to, and `CONFIG.COINPAPRIKA_API_KEY`, with the services'
order of priority in `CONFIG.API_KEY_PRIORITY`. Its `openCentralizedExchangeSources` opens
the script's three price sources rather than its Sheets function, for
crypto-price-filler.

---

## The Build Step

A spreadsheet runs its scripts from its Apps Script project, where the
owner pastes them. A key reaches a sheet only inside the script pasted
there, and the scripts must work as one.
`npm run build apps-script` (`build/tools/build.js`,
`build/tools/apps-script-build/`) gives one
file that holds them all, with the keys written in, for one paste.

- **The parts**, in the order they run: the menu
  (`src/crypto-price-fetchers-menu.gs`), its Settings dialog
  (`src/crypto-price-fetchers-settings.gs`) and the dialog's page
  (`src/crypto-price-fetchers-settings-page.gs`); then the libraries the scripts
  read as globals, each a module of this repo compiled with esbuild, with
  the packages it imports, into one minified part whose one top-level name
  is the global, as `ADDRESS_CHECKS`, of `lib/address-styles.js`
  (`script-libraries.js`), each BigInt literal the compiled packages hold,
  such as `2n`, written as a call that gives the same value,
  `BigInt("2")`, so the file holds none; then each script whose Node version
  exports a build spec, `APPS_SCRIPT_BUILD`, which names the script's
  files in Apps Script's order, the services whose keys it sends, the
  libraries it reads, and the function that lays the keys over its config:
  `crypto-price-fetchers/src/crypto-price-fetchers.gs` and
  `crypto-price-fetchers-current.gs`, then the any-time script's three
  files; then `test`, the one test to run in Apps Script
  (`src/crypto-price-fetchers-tests.gs`);
  then DEX Screener's functions, when the owner asks for them.
- **DEX Screener's functions.** DEX Screener published Google Sheets functions of its own, such as `DEX_SCREENER_PAIR_PROP`,
  and this repo holds none of their code. Every build
  asks whether to include them; Enter includes them. The build then runs the
  audit that `npm run audit:dex-screener` runs (`dex-screener-files.js`): it
  downloads their files from raw.githubusercontent.com at the commit written
  there, checks each file's SHA-256 against the one written beside it, and
  says its line. It compiles only the files the audit gave with esbuild, with zod and lodash, which DEX
  Screener's code imports and this repo lists as dependencies, since the file holds
  their code (`dex-screener.js`). Their code runs inside a function of its
  own in the file, so its names, its own `onOpen` among them, stay inside
  it, and a top-level function of each custom function's name hands a cell's
  call on. A failed download, a file that differs, or a failed compile stops
  the build with the advice to run it again and answer n. npm audit does not cover that code, so `npm run audit:dex-screener`
  (`build/tools/audit-dex-screener.js`), which `npm run audit:deps` runs after npm
  audit, runs the same audit on its own.
- **The values.** The build opens the keys as the programs do
  (`unlockProjectKeys`), and sets, as the file's last statements, the
  values each Node version would set: its shipped defaults, with the
  values of the config.json it reads and then the keys laid over them. It
  reads each Node version's two files before its first question and
  checks them against the Node version's schemas, so a file they refuse
  stops the build before it asks anything or opens a key. Code
  a script runs as it loads has run by the last statements, so a field it
  reads there keeps the value written in the script, as under Node, and
  the schemas refuse such a field. The last three values are the pages the menu's User Manual, How To Get Started and Help items show; the User Manual is the page
  made from the help section of each script's header (`help-page.js`).
- **The checks.** Before it hands the file over, the build checks that the
  parts make one Apps Script project (`built-script.js`). Each part,
  loaded alone, must declare no function or `var` that another part
  declares, since the one that runs later would replace the other without
  a word; the whole file must load, which a name declared twice with
  `const` prevents; each value must name a field the scripts have; and DEX
  Screener's functions, when asked for, must be functions.
- **The hand-over.** The build puts the file on the clipboard, through the
  desktop's tool (`lib/clipboard.js`), says how to paste it, waits for
  Enter, and clears the clipboard. With no tool installed, on a Linux
  desktop with Homebrew or apt, it offers the install
  `npm run os-dependencies` runs (`install/os-dependencies.js`), and runs
  it on a yes. Declined, failed, or with no install to offer, it warns
  that the keys go to disk in the clear, then writes the file to
  `dist/apps-script/`, which git ignores, readable by the owner alone.
  With `--file`, it writes the file there in any case, after the same
  warning, and looks for no clipboard tool.

No line it prints holds a key.

---

## crypto-price-filler

The filler reads a CSV of timestamps and writes it out with each row's
price, for as many rows as the file holds, asking its sources in turn
(`sources/price.js`), with a cache of answers (`utils/cache.js`). Before
it opens a key or asks a price, it checks that the file has the two
columns its settings name in `INPUT_COLUMNS`, one of dates and one of
amounts, and stops with each one the file lacks (`utils/columns.js`); its
backfill checks its file the same way, before it changes anything. The
order is the one the any-time script's rule gives (`sourcesInPriority`),
which the filler runs through the script's Node version, so the sheet and the filler follow one rule, in the run's order of
priority ([The Order of the Filler's Sources](price-determination-rules.md#the-order-of-the-fillers-sources),
[The Key Store](#the-key-store)). Its sources are of two kinds:

- For a token whose entry in `supported-tokens.json` names its contract
  and chains, or names in `pools_from` a token whose entry does, as PLS's
  names WPLS, the pool sources, asked for that token's pools: Moralis
  (`sources/moralis.js`), when a Moralis key is saved, and GeckoTerminal
  (`sources/geckoterminal.js`), through the price clients (see
  [Prices of Tokens That Trade in Pools](#prices-of-tokens-that-trade-in-pools)).
- For every token, MEXC, CoinGecko and CoinPaprika: the any-time
  script's own sources, which the filler runs in a worker through the
  script's Node version (`sources/exchange.js`), opened at the first
  price asked and closed at the end of the run.

As it starts, it opens the CoinGecko, CoinPaprika and Moralis keys from the
key store, each one saved, and, run for a high or a low with no CoinPaprika
key saved, for a token with a CoinPaprika id, asks whether to go on without
CoinPaprika's prices. Its backfill, `backfill.js`, started by
`bin/end-user/backfill.js`, fills the prices marked `Error` in a file already
written. A file already at the filler's `--output` stops its run, before
the input is read, unless `--replace` is typed. Once the file is written,
the filler warns of each UTC day whose prices lie far apart
(`utils/far-apart-prices.js`;
[Prices Far Apart on One Day](price-determination-rules.md#prices-far-apart-on-one-day)).
It writes its file through a file beside it that is then renamed,
and waits on nothing before that, so the file is either as it was or
written whole, even when the write fails or the program reading its lines
stops reading.

Its settings are `config-example.json`, committed, with the user's
`config.json`, at the same path in the folder of the user's own files
([Settings Files](#settings-files)), laid over them, and its tokens are those
`supported-tokens.json` lists; each file is checked against its schema
(`config.js`, `supported-tokens.js`) before the tool takes it, as
[Settings Files](#settings-files) describes. The exchange sources run on
the script's own `CONFIG`, with the values of the user's `config.json` at
the script's tool folder's path, `fetch-from-any-exchange/`, in the folder
of the user's own files laid over it, which the script's Node version reads when it opens
the script, at the first price. So the filler checks that file against
the Node version's schemas before its first row
(`checkExchangeSettings`, `sources/exchange.js`), and a file they refuse
ends the run there, with exit code 1, as its own settings files do.

The Summ price filler, `summ-price-filler/`, started by
`bin/end-user/summ-price-filler.js`, prices a csv file for Summ whose rows
hold many tokens, where the filler prices a file of one token. It finds
each row's token in the same token list, `supported-tokens.json`
(`token-match.js`). It asks that token's price at the time in the row's
`Timestamp (UTC)`, in the filler's order of sources, through
`getCryptoPriceAndSource` (`sources/price.js`), which gives the price with
the name of the source that gave it; the run's cache keeps the source
beside each price. Then it writes the file again through the Summ CSV
writer. [Prices for a File for Summ](price-determination-rules.md#5-prices-for-a-file-for-summ-the-summ-price-filler)
says which price each row gets, and
[the filler's README](../fetch-from-any-exchange/crypto-price-filler/README.md#usage-of-summ-price-fillerjs)
how to run it. A run goes in these steps:

1. Commander reads and checks the options.
2. `readStartUpSettings` (`start-up.js`) reads each settings file the run
   reads, each checked against its JSON Schema: the Summ price filler's own
   (`config.js`), `summ-csv/settings.json`, the token list, the filler's
   settings, which its pool source reads, the any-time script's settings, and
   the `apiKeys` of the repo's top settings files. It then checks that each
   token that `summ-csv/settings.json` names in a chain's
   `referencePriceTokens` (the token that prices a currency, other than the
   fiat ones, in which the input may state a reference price for the run to
   turn into USD; [The Summ CSV Writer](#the-summ-csv-writer)) is in the
   token list, on the network the chain's `geckoterminalNetwork` names, with
   a contract the chain's style takes, and that no two tokens share a
   contract on a network a chain's `geckoterminalNetwork` names, since a row
   of that contract would match neither. When any file
   has a problem, every problem of them all is listed at once and the run
   stops.
   The settings' `priceTarget` is the mode when `--mode` is not typed.
3. A file at `--output` stops the run unless `--replace` is typed. The
   input is read (`summ-file.js`), each row is planned (`price-plan.js`),
   and summ-csv checks the rows as they will be written, so a problem stops
   the run before any price is asked, each named by its line in the input.
4. With a price to ask, the keys are opened as the filler opens them. For
   a high or a low, with no CoinPaprika key saved and a token to price that
   has a CoinPaprika id, the run then asks whether to go on without
   CoinPaprika's prices.
5. Each token's price at each time is asked once.
6. The prices go into the rows, which `writeSummCsv` writes with the input
   as the template, so the header is kept as the input has it, and the run
   prints a report (`report.js`), then the warning of the days whose prices
   lie far apart, as crypto-price-filler does (`utils/far-apart-prices.js`),
   each price named by the lines of the rows it prices.

---

## Prices of Tokens That Trade in Pools

A token that trades in a blockchain's pools has a price wherever it
trades, and the services that read the pools give it. `dex-prices/` holds
their clients:

- Moralis (`moralis.js`) gives the token's price at a block: the block the
  chain had at a time, then the price there. It needs a key, and gives one
  price, with no high or low. It also gives a pool's candles over a span of
  time (`pairCandles`), in USD, of the token the pool lists first, as in
  HEX / WPLS, which prices HEX; its answer names that token. To find a pool
  whose candles price a token, `tokenPairs` lists the pairs that trade the
  token, up to 10 pages, each with the token it lists first, and
  `pairListingFirst` picks the deepest of those that list the token first,
  leaving out a pair Moralis marks inactive.
- GeckoTerminal (`geckoterminal.js`) gives a pool's candles.
  `poolsByLiquidity` gives, of the first pools GeckoTerminal ranks for a
  token, those that hold it on one of their sides, deepest first, without
  reading the last day's trading, and crypto-price-filler asks each in
  turn for the candle of a row's time, passing over one whose request
  fails, with a 401 or any other error, until the last.
  `nearestCandles` gives a pool's minute candles nearest a time no candle
  of its own holds, the one before it and the one after it, within a
  number of minutes, of which crypto-price-filler prices a row no source
  priced, by the mean of their closes
  ([The Nearest Candles](price-determination-rules.md#the-nearest-candles-for-the-rows-no-source-priced)). The settings a caller gives choose the api the client
  asks (`geckoTerminalSettings`):
  - Without a key, GeckoTerminal's own api. `fetchCandles` asks no page
    older than 180 days, and the client keeps every such caller in the
    process within one budget of 20 requests in any 60 seconds.
  - With `paidKey`, the key of one of CoinGecko's paid plans, CoinGecko's
    Pro api, at the same paths after `/onchain`. The key goes in the
    `x-cg-pro-api-key` header, never in a url. The settings keep it only
    inside a function that makes the header, which `JSON.stringify` leaves
    out, and an error names "CoinGecko's Pro api", never the key. A
    `paidKey` that is neither text that is not empty nor null is refused
    with a TypeError. `fetchCandles` pages back with no edge, as far as the
    earliest time asks, and a page asks for no more candles than 180 days
    hold, so a page of day candles asks for 180; a page that comes back
    short is no end, and one with no candle steps back the 180 days, so a
    stretch with no trade does not end the pages. The client keeps every
    such caller in the process within a budget of its own, 250 requests in
    any 60 seconds, a rate the code takes to be within what any paid plan
    allows, since the key's plan is not known to it, with room left for the
    any-time script's requests for coins' prices, which are sent with the
    same key.
    `api-key-store/services.js` takes the Pro api's address and the header
    from the client (`COINGECKO_PRO_API_URL`, `COINGECKO_PRO_KEY_HEADER`),
    so the key store checks a paid plan's key where the client sends it.
  - At either api, a 401 for a page of candles is read as a page out of
    reach, with no candles, and throws no error.
- DexTools (`dextools.js`) gives a token's price now. It needs a key,
  which it sends at the path of the plan the caller names, the standard
  plan unless another is named.
- Every request goes through `web-request.js`, the one loop that sends a
  request again after each wait while a service refuses it as one too
  many (status 429). Each try has 30 seconds to answer in full, the body
  included (`fetchWithinTimeLimit`, `lib/time-limited-fetch.js`), and a try
  that runs out of time fails with an error that names the service. The
  any-time script keeps a loop of its own, `fetchWithRetries` in
  `-requests.gs`, which every request of its `-sources.gs` goes through, since Apps
  Script cannot load a Node module.
- The Moralis and DexTools clients read the numbers of an answer
  through `answerNumber` (`answer-number.js`), which takes a number, or
  text that writes one, and gives NaN for anything else: a block, a
  price or a candle's field that is missing or empty fails the client's
  check rather than pass as 0, and a pair's liquidity that is no number
  counts as 0, which ranks the pair last. GeckoTerminal's client counts
  a pool's missing liquidity or volume as 0.

crypto-price-filler's pool sources use these clients, and other repos
install them from this one. Its GeckoTerminal source
(`sources/geckoterminal.js`) gives the client the run's CoinGecko key as
`paidKey` when the key store opened a paid plan's key for the run, and asks
GeckoTerminal's own api, without a key, when the run has no CoinGecko key or
a Demo key.

---

## The Key Store

An api key must not be committed, and should not sit on disk in plain
text. The key store keeps a project's keys encrypted, with one password the
owner types.

A project lists the services whose keys its programs send in its top
`config-example.json`, under `apiKeys`; a list in the owner's
`config.json`, beside it or in the folder the project names for the
owner's files (below), takes its place (`readNeededKeys`). The keys are
kept in `api-keys.json`, in the same folder as that `config.json`, each
encrypted by AES-256-GCM with a key made from
one password by PBKDF2-SHA512 at 600,000 rounds.
A key of a service whose keys come in
types has its type beside it, the services' orders of priority are kept
there too, and the file is held to its JSON Schema (`key-file.js`) as it
is read and before it is written.

Where more than one service can do one job, a program asks them in the
order of priority the owner ranked them in. This repo's top
`config-example.json` names `priceServices`, so it has an order for each
job (`price-services.js`): current values, a price or an FDV now, of
DexTools, DEX Screener, CoinGecko, Moralis and CoinPaprika; and
historical values, a price at a past time, of Moralis, CoinGecko and
CoinPaprika, in which the any-time script asks CoinGecko and
CoinPaprika, and crypto-price-filler Moralis, CoinGecko and CoinPaprika.
Until the owner ranks them, each is the order `priceServices` lists them
in (`projectPriorities`, `project-keys.js`). A project whose settings
name no `priceServices` has one order, of the services `apiKeys` lists.
x1.ninja is in neither: the chain decides when the current-price script
asks it.

- `npm run api-keys`, the key manager (`key-manager.js`), lists the keys,
  saved or not, never showing a key's characters, and saves each key typed
  once its service takes it (`services.js` holds each service's check).
  The manager checks a CoinGecko key as each of two types in turn, as a
  Demo key at CoinGecko's public api and as a paid plan's key at its Pro
  api, saves it with the type CoinGecko takes it as, and lists that type.
  It numbers the keys in the order `apiKeys` lists them in, for a project
  that names `priceServices`, else in their order of priority; asks for each
  order of priority not saved, typed as the services' numbers, highest
  priority first, and `npm run api-keys -- rank` changes each
  (`key-ranking.js`).
  As it asks for an order, it shows, below the services, the note the
  project's manager gives for each one listed (`rankingNotes`): this
  repo's says that with a
  paid plan's CoinGecko key, ranking CoinGecko ranks GeckoTerminal too
  ([The Order of the Filler's Sources](price-determination-rules.md#the-order-of-the-fillers-sources)).
- `source ./bin/unlock-api-keys.sh`, a script in the repo's `bin/`, asks
  for the password once, checks that it opens the keys saved, and keeps it
  for that terminal in `API_KEYS_PASSWORD`.
- A program calls `unlockProjectKeys` as it starts. It opens the keys it
  uses with that password, or asks for one, has each service check its key,
  as the type saved with it, and keeps the keys in memory for the run, with
  their types and the two orders of priority (`key-holder.js`), which it
  also gives with the keys, as `priority`, the historical order, and
  `currentPriority`. A key a service refuses stops the run with
  a message that says how to save a new one.

The password is kept nowhere on disk, and the plain keys only in memory.

A project that keeps the owner's `config.json` and `api-keys.json` in a
folder of their own, its folder in the user's home
([Settings Files](#settings-files)), as this repo does and as a project
must whose programs also run from the folder npm installs its package in,
which npm empties and fills again at each update, gives that folder to the
key store as `ownFolder`; its top folder keeps `config-example.json`. It also names the command its package links to its
key manager. Run from the folder npm installed, the manager's help and
the messages of both the manager and `unlockProjectKeys` name that command,
typed in any folder, and the project's `bin/unlock-api-keys.sh` by its
full path; run from a clone, `npm run api-keys` and
`source ./bin/unlock-api-keys.sh`, typed in the project's top folder
(`keyCommands`, `key-prompts.js`), and the manager's help names the
command too, before its examples, as the one an install from npm gives
(`installedHelp`, `key-manager.js`). A project that names neither keeps
its files in its top folder, as above.

---

## The Summ CSV Writer

Summ imports a CSV file in its own layout and
takes whatever the file says, so a token named wrongly, an amount rounded
or gas put on two rows reaches the books as written. The owner's rule is
that every such file is made by one utility, `summ-csv/`, which checks
every row first and writes nothing while any row breaks a rule. Its README,
[`summ-csv/README.md`](../summ-csv/README.md), lists the rules and the
form of a row.

The utility works in three steps, each in a module of its own:

1. **The header.** The owner keeps Summ's header in a template file of one
   line, sixteen columns: Summ's fifteen and the token's contract address.
   `columns.js` reads it and gives the key a row holds each column's value
   under, in the header's order, and refuses a header that lacks a column,
   names one twice, or names one Summ's import does not have.
2. **The rules.** `rules.js` checks each row: its shape, the columns every
   row fills, one token per row, the forms of times and amounts, gas in the
   chain's own coin, and, for a row on a blockchain, its hash and
   addresses, each held to the check of the chain's style, EVM or SVM, which
   a library makes (`lib/address-styles.js`;
   [Technology Choices](#technology-choices)), and a contract address on
   every token. A chain's facts, its own coin and the style of its hashes
   and addresses, come from `settings.json`, by Summ's name for the chain,
   so a chain is added there, with no change to the code; the file is
   checked against its schema (`SUMM_CSV_SETTINGS_SCHEMA`) as it is read. A
   chain may also name the id GeckoTerminal gives it
   (`geckoterminalNetwork`) and the tokens that price a reference price's
   currencies (`referencePriceTokens`, each by its contract): the rules
   read neither, and the Summ price filler reads both
   ([crypto-price-filler](#crypto-price-filler)). A last rule reads the
   cells that would be written and refuses a transaction's gas on a second
   row.
3. **The cells.** `values.js` writes each value as text at the file's edge:
   an amount, kept by a program as a
   whole number of the token's smallest units and its decimals, as plain
   decimal text cut by the text alone, never through a JavaScript number;
   a time as Summ's `YYYY-MM-DD HH:MM:SS`; and each hash and address of a
   row's chain in its canonical form ([Addresses](#addresses)), which
   `index.js` writes by the chain's style (`lib/address-styles.js`).

`index.js` puts the steps together, as `summCsvText` and `writeSummCsv`,
and writes over an existing file only when the call says so, through a
file beside it that is then renamed; a write or a rename that fails
leaves no file of its own behind. `command-line.js` reads rows from a
JSON file for `npm run summ-csv` and the bin `summ-csv`. A project that
installs this repo imports `crypto-price-fetchers/summ-csv` to write such
a file from its own code.

---

## Settings Files

A tool keeps its settings in a JSON file, such as its `config.json`, and a
setting in a file is a decision the owner made: a misspelled key that the
tool passes over, or a value of the wrong kind that the tool bends to fit,
runs the tool on a setting the owner did not choose. So each settings file
has a JSON Schema, and the file is checked against it before
the tool takes any setting.

Ajv compiles each schema on the 2020-12 draft of JSON Schema, strict, so a keyword or format it does
not know is refused as the schema compiles. A schema written once in the
code is compiled once, the first time a file is read against it, and the
check is kept for every later read: crypto-price-filler reads its token
list for every row. A schema built anew at each read, as the one for the
list of services in the top settings files is, is compiled at each. An
object of settings names the keys it takes and refuses any other
(`additionalProperties: false`). An object keyed by names or addresses the
owner chooses, such as the filler's tokens by symbol, takes any such key,
held to a form where the code needs one (`propertyNames`): the filler's
symbols in lower case. A value of the wrong kind is refused,
never corrected, and every problem in the file is listed at once, one line
each. An EVM address in any letter case is no wrong value: before the
check, the reader puts each one the file holds, a value or a key, in its
canonical form ([Addresses](#addresses)), and refuses an object that names
one address twice, in different letter cases:

```text
/home/you/.config/crypto-price-fetchers/fetch-from-any-exchange/crypto-price-filler/config.json → BACKFILL_HIGEST is not a setting this tool reads
/home/you/.config/crypto-price-fetchers/fetch-from-any-exchange/crypto-price-filler/config.json → BACKFILL_LOWEST must be true or false; it is "no"
```

`lib/settings-schema.js` holds the shared part:

- `compileSettingsSchema` compiles a schema with the formats code checks,
  since JSON Schema cannot: `http-url`, an http or https url
  (`lib/http-url.js`); `eip55-address`, an EVM address in EIP-55's form,
  which every EVM address is by the time of the check; `svm-address`, an SVM address, base58 that decodes to 32 bytes
  (`lib/address-styles.js`); and `time-zone`, a time zone named in full,
  such as America/Chicago, or UTC (`lib/time-zone.js`).
- `KINDS` holds the kinds of value the settings files share, each a schema
  whose `description` is the words a refusal uses, such as "a whole number
  above 0". The two kinds of a time limit, in seconds and in milliseconds,
  and the kind of a wait, which may be 0, take a whole number up to
  2147483647 milliseconds, the longest Node's timers keep: a timer set for longer fires after 1 millisecond, and
  `fetchWithinTimeLimit` refuses a limit past it.
- `kindParser` makes a command line's option parser from a kind, so a
  value typed and the same value in a settings file meet one rule.
- `settingsProblems` words Ajv's errors, one line for each value at
  fault.

`lib/settings-file.js` reads a file with them. A missing file gives no
settings, so the tool runs on its defaults, unless the caller marks the
file required; a file that cannot be read, is not JSON, holds no JSON
object or has a problem its schema finds stops the run.

A tool's settings come from two files, read by one shared reader,
`readLaidSettings` in `lib/settings-file.js`, which every tool uses, in
this repo and in the projects that install it, and none copies. The
shipped defaults, the `config-example.json` git keeps, must hold every
setting the tool's schema names, but one the tool names optional, as the
key store names `priceServices`, and every field of each group of
settings the tool names; a comment, a key whose name starts with `_`,
is no setting and is not required. The owner's `config.json` may be
missing, and may give only some settings. A tool that runs from the
folder npm installs its package in, which npm empties at each update,
reads the user's `config.json` from the tool's folder in the user's home,
which every update keeps: the folder of the project's name in the one
`XDG_CONFIG_HOME` names, or in `~/.config`, as the XDG Base Directory
Specification sets out (`settingsFolder`, `lib/home-folders.js`). This
repo's tools read the user's files there, `crypto-price-fetchers/`, for a
clone and an installed package alike, each at the path its
`config-example.json` has in the repo (`lib/own-folder.js`). The owner's
are laid over the shipped: a setting given replaces the shipped one
whole, save in a group, where each field given replaces the same field
and the group's other fields stay. `readShippedSettings` and
`readOwnSettings` read either file alone, for a tool that, with the
owner's file refused, still answers `--help` from the shipped defaults.

The settings files of this repo, and the schemas they are held to:

| File | Schema | Read by |
| --- | --- | --- |
| A project's top `config-example.json` and `config.json`, their `apiKeys` and `priceServices` | `shippedKeysSchema` and `ownKeysSchema` in `api-key-store/project-keys.js`: `apiKeys`, a list of services the key store knows, each once, which the example must hold; `priceServices`, which the example may hold, a list for each job, current and historical values, of the price services that can do it (`price-services.js`), each once, which `config.json` may replace job by job only when the example holds it; the example's other keys are the project's, which its own schemas hold, and `config.json` may hold `apiKeys` and those keys and no other, so a misspelled key is refused. `config.json` is in the project's top folder, or in the folder it names for its owner's files (`ownFolder`); `PROJECT_CONFIG_FILE_PATH` names a file to read in place of `config.json`, as the tests name one no test writes | The key store, for any project |
| `apps-script-runner/config-example.json`, the runner's shipped defaults | `SETTINGS_SCHEMA` in `apps-script-runner/runner-defaults.js`: `requestTimeoutMs`, the time limit on a script's request unless the caller gives another; `cacheSecondsWhenNoneGiven`, how long Apps Script's cache keeps a value a script puts in it without a time of its own; and the comment beside that value, `_cacheSecondsWhenNoneGiven_comment` | The runner, as a script opens and as its services are built (`readRunnerDefaults`) |
| `api-keys.json`, the key file | `KEY_FILE_SCHEMA` in `api-key-store/key-file.js`: each key's entry an object; for each service whose keys come in types, CoinGecko's, the type of its key, `"demo"` or `"paid"`, with the key and only with it; the order of priority, `priority`, a list of services' names, each once, or such a list for each job; and no other entry. It is checked as the file is read and before it is written | The key store, for any project |
| A Node version's `config-example.json`, its shipped defaults, in its tool's folder, `crypto-price-fetchers/` or `fetch-from-any-exchange/`, and the user's `config.json`, at that path in the folder of the user's own files | `CONFIG_SCHEMAS` in the Node version (`bin/end-user/crypto-price-fetchers.js`, `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`), which it passes to the runner and the build as `configSchemas`: for each config object it names, every field the script reads each time it is called, of its kind of value. An api key, a key's type or the order of priority, which the key store sets, and a field the script reads as it loads, which a value laid after the load does not reach, are refused. The runner's `configSchemaProblems` (`apps-script-runner/config-schema-check.js`) holds each schema to its script: it loads the script with each config object watched, and names a field a schema names that the script reads as it loads, that the key store sets or that the object lacks, a field read only when called that no schema names, and a value of the script's own that its schema refuses; `test/config-schemas.test.js` runs it on each Node version | The runner, before the script opens (`apps-script-runner/config-file.js`), and the build step, before its first question |
| `crypto-price-filler/config-example.json`, `crypto-price-filler/config.json` | `SETTINGS_SCHEMA` in `config.js` | crypto-price-filler |
| `crypto-price-filler/summ-price-filler/config-example.json`, `crypto-price-filler/summ-price-filler/config.json` | `SETTINGS_SCHEMA` in `summ-price-filler/config.js`: `pricedTypes`, one or more of the types Summ's csv import takes, each once, and `priceTarget`, `high`, `low` or `close` | The Summ price filler (`loadSummPriceFillerConfig`) |
| `crypto-price-filler/supported-tokens.json` | `SUPPORTED_TOKENS_SCHEMA` in `supported-tokens.js`, in which a token's `contract` is an EVM address, in any letter case, or, on an SVM chain such as Solana or X1, the token's mint, an SVM address | crypto-price-filler, and the Summ price filler |
| `summ-csv/settings.json` | `SUMM_CSV_SETTINGS_SCHEMA` in `summ-csv/index.js` | The Summ CSV writer, and the Summ price filler |

Each kind of `config.json` ships with a `config-example.json`, at the
path in the repo that the `config.json` has in the folder of the user's
own files, which git keeps and never ignores: the file's settings, each
with its default value, so the owner sees every setting a file may hold.
No `config.json` is committed: each holds the owner's own settings, and
git ignores one at its example's side, where a clone of an earlier
version kept it. No setting's default is written in a tool's code, a command
line's options among them: a program reads its example as its shipped
defaults, which must hold every setting it reads, but an optional one,
and lays its
`config.json` over it, so that file needs only the settings that differ
(`readLaidConfig` in `apps-script-runner/config-file.js`, `loadConfig` in
crypto-price-filler's `config.js`, `loadSummPriceFillerConfig` in the Summ
price filler's `config.js`, `readNeededKeys` in the key store).
crypto-price-filler lays its settings under the options a run does not
type (`takeOptionSettings` in its `commander.js`), and the Summ price
filler its `priceTarget` under `--mode`. The runner keeps its own
shipped defaults, the time limit on a script's request and how long its
cache keeps a value a script puts there without a time of its own, in
`apps-script-runner/config-example.json`. A Sheets script runs in a
spreadsheet and reads no file, so its values, and its defaults for an
argument a cell leaves out, are written in it; the Node versions' command
lines leave such an argument to the script. The build sets the Node
version's settings at the end of the built file, and
`test/config-schemas.test.js` holds each Node version's example to its
schemas and to the values written in its script. `configExampleProblems`
(`lib/repo-checks.js`) finds three things: a `config.json` git keeps; a
`config.json` git keeps or the top `.gitignore` names that has no
`config-example.json` git keeps beside it; and a `config-example.json`
that git's ignore rules match.

Commander refuses two conflicting options only when both are typed, so
`checkConflicts` (`lib/option-conflicts.js`) refuses a typed option that
conflicts with one a settings file sets.

### Files Left in a Clone

A clone of a version before 2.4.0 kept the user's files, the five
`config.json` files and `api-keys.json`, in its own folders, where no
program reads them now; `CLONE_FILES`, in `util/migration/clone-files.js`,
lists them. While the clone holds one, each program that reads the
user's files, the six in `bin/end-user/` and the build, stops with exit
code 1 and names each file and the program that moves them; a run that
asks for a help, with `-h` or `--help`, goes on, since a help reads none
of them (`leftInCloneStop`). That program,
`node bin/migrate-to-config-under-home-dir.js`, which the package does
not ship, moves each to the same path in the folder of the user's own
files: it copies the file, which keeps its mode, then deletes it from the
clone. When any is there already, it moves none and names each, so the
user keeps the one wanted (`moveFilesLeftInClone`, `runMigration`).

The code is in `util/migration/files-left-in-clone.js`, which the
package exports, with its list of files, folders and command as
arguments, for the projects that install this one, each with its own list of files
and folder ([Run Programmatically](run-programmatically.md)). The tests
run every program with each file of the list hidden, so a test passes in
a clone that still holds one: `cloneFilesHidden`, in
`util/migration/clone-files-hidden.js`, names the files, and its preload,
`util/migration/clone-files-hidden-preload.js`, loaded through
`NODE_OPTIONS`, answers that none of them exists
([Tests](engineering.md#tests)).

---

## Addresses

Every part that reads an EVM or SVM address, from a cell, a command line,
a csv file, a settings file, a caller or a service's answer, takes it in
any letter case and puts it in its canonical form the moment it reads it.
From then on it holds, compares, logs and writes only that form
(`canonicalAddress`, `lib/address-styles.js`):

- An EVM address in EIP-55's case, whatever case it came in, a mixed case
  whose checksum fails among them: hex means the same in either case, so
  the checksum is not read.
- An SVM address as written: base58 spells each address one way, its `a`
  and `A` being different characters, so it has no other form.

A request to a service names an EVM address in lower case, the form the
services keep addresses in (`requestAddress`). A transaction hash, which
has no checksum, is held in lower case on an EVM chain, and as written on
an SVM chain. Where each part does it:

- The Sheets functions of current prices, `getTokenCurrentPrice`,
  `getTokenCurrentFDV`, `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV`,
  read `canonicalAddress` and `requestAddress` from `ADDRESS_CHECKS`, which
  the build compiles into the sheet's file and the runner hands the Node
  version. A copy pasted without the build has neither, and its cells say
  so.
- The shared settings reader puts each EVM address of a settings file, a
  value or a key, in its canonical form before the file is checked
  ([Settings Files](#settings-files)).
- The Summ CSV writer writes each hash and address of a row in its
  canonical form ([The Summ CSV Writer](#the-summ-csv-writer)), and the
  Summ price filler compares a row's contract with a token's in that form.
- The price clients of `dex-prices/` hold the addresses a caller hands
  them and those a service gives in their canonical form, and give them
  so.

## Projects That Use This One

Five of the owner's projects install this repo from npm, as a dependency
their `npm install` installs:

- LP Ranger, his bot that manages his liquidity positions.
- pulsechain-analytics, his tools for questions about PulseChain.
- pulsechain-validator-analytics, for his PulseChain validators'
  withdrawal addresses and payments.
- x1-validator-analytics, for his X1 validator's rewards.
- tolkien-language-and-speech-tools, his tools for the languages J. R. R.
  Tolkien invented, which uses the helpers of `lib/` its command lines,
  its settings, its downloads and its tests need, and runs actionlint and
  zizmor through `run-actionlint` and `run-zizmor`.

LP Ranger uses the key store, the DexTools and Moralis clients of
`dex-prices/` and `fetchWithinTimeLimit` (`lib/time-limited-fetch.js`).
pulsechain-analytics, pulsechain-validator-analytics and
x1-validator-analytics use
the key store, run `no-secret-logging` in their security
lint, keep a copy of `bin/unlock-api-keys.sh` in their own `bin/`, which
their tests hold to this one, run actionlint and zizmor on their workflow
files through `run-actionlint` and `run-zizmor`, run `no-or-default` in
their lint, use helpers of `lib/` in their command lines, and run the
shared checks of `lib/` in their tests. The system test of
tolkien-language-and-speech-tools takes its steps from
`lib/lxd-system-test.js`. LP Ranger's lint runs
`run-zizmor` too. Three more of the owner's projects install this repo as
a development package, for `run-zizmor` alone:
hex-staking-pool-sea-creature-tiers, x1-validator-services, and a
private one.

### Which Version They Install

A project names this repo in its `package.json` by a range of versions,
such as `^2.1.0`: any version from 2.1.0 up to, but not including, 3.0.0,
the next version that may break what a project uses (semantic
versioning). When npm makes the project's lockfile, it installs the newest
version on npm in that range, and the lockfile keeps it, which `npm ci`
installs until the lockfile is made again. So a change here reaches a
project once a version that holds it is on npm
([Publishing to npm](engineering.md#publishing-to-npm)) and the project
takes it, with

```bash
npm install crypto-price-fetchers@latest
```

which installs the newest version, raises the range to it, and makes the
lockfile again, keeping it in the group the project's package.json names
it in, among the dependencies or the development packages.

The bin `github-project-deps` (`bin/github-project-deps.js`,
`github-project-deps/`), the versions tool, sets each dependency a project
installs from GitHub to its project's main branch or latest release, and
makes the lockfile again
([github-project-deps.js](engineering.md#github-project-depsjs)): in each
folder whose package.json names such a dependency, it deletes the lockfile
and `node_modules`, then runs `npm install`. Under npm 12, that
`npm install` fails for a dependency from GitHub,
with `EALLOWGIT`, unless the project allows git dependencies, as
`allow-git=root` in its `.npmrc` does; the tool then puts every
package.json and lockfile back, but the `npm ci` it then runs to install
`node_modules` again fails the same way, so each folder it reached is
left without `node_modules` until the project allows git dependencies. The owner's projects install nothing from
GitHub, since npm 12 installs no dependency from git
([npm 12](engineering.md#npm-12)).

### What Installing It Runs

A project installs this repo from npm as the package `npm pack` made of
it, which npm unpacks as it is, building nothing
([Publishing to npm](engineering.md#publishing-to-npm)). Of a package's
own scripts, npm runs only `preinstall`, `install` and `postinstall` as
it installs the package, and npm 12 only those the install allows
([npm 12](engineering.md#npm-12)). This repo has none of the three, so installing it runs none of its code, and no project that
installs it names it in `allowScripts`. It has no `prepare` script
either: npm runs `prepare` each time it packs the repo, as the publish
workflow does, and each time `npm ci` installs the repo's packages, so
husky's hooks are installed by `prelint` instead, which npm runs only
before `npm run lint`: packing the repo, or installing its packages,
runs none of its scripts.

In a working copy, `npm ci` also installs the repo's development
packages, and the lockfile marks two of them as having an install script;
a project that installs this repo installs neither, and no package it does
install has one.
esbuild's finds its program for the computer's system among its optional
packages, installs or downloads it from the npm registry when it is
missing, and checks its version: `allowScripts` allows it, by name alone,
so every version of it runs its script. fsevents, which vite, a package of
vitest's, installs on macOS alone, holds no install script in its package,
and no `binding.gyp`, the file for which npm runs `node-gyp rebuild`, so
npm runs nothing for it. The lockfile marks it from the npm registry's
record of its version, which names `node-gyp rebuild`, so npm 12 on macOS
would list it as a package whose script waits on its review: `allowScripts`
refuses it, by name alone, so `npm ci` names no package whose script it
skipped.

---

## Technology Choices

- **Node 24 or later**, ES modules, Node's own test runner for every part
  but crypto-price-filler; vitest for crypto-price-filler, whose tests are written for it.
- **npm 12**, which installs the packages and runs the gate: its defaults
  fetch no dependency from git and run no install script the repo has not
  allowed ([npm 12](engineering.md#npm-12)).
- **commander**, for every command line but `bin/unlock-api-keys.sh`, a shell
  script whose help is written in it.
- **Ajv**, for every settings file: draft 2020-12, strict. It is
  a dependency, since the projects that install this repo check their
  settings with `lib/settings-schema.js`.
- **acorn**, a JavaScript parser and a development package, for the build
  step's search of the compiled packages for their BigInt literals, each of
  which it writes as a call of BigInt (`script-libraries.js`): a parser,
  not a pattern, so no text in a string is touched.
- **esbuild**, a development package, for the build step's compiles of
  DEX Screener's TypeScript, when asked for, and of the address checks of
  `lib/address-styles.js`, in every build. zod and lodash, the two
  packages DEX Screener's code imports, and the modules of ethers 5 and
  `@solana/addresses`, which the address checks import, are
  dependencies: the built file holds their code.
- **actionlint's and zizmor's official releases**, through
  `run-actionlint` and `run-zizmor`, for the checks of the workflow
  files, rather than a package that wraps either: each program comes from
  its author's GitHub release, and the run refuses an archive, or a
  program in it, whose SHA-256 differs from the one
  `actionlint/release.js` or `zizmor/release.js` pins, so no package
  between the release and the run decides what runs.
  Node's zlib opens the archive, and `lib/pinned-release.js` reads the
  tar file inside, so the download and unpacking add no package either.
- **The modules of ethers 5**, `@ethersproject/address` and
  `@ethersproject/bytes`, for the check of an EVM address, which takes an
  address in any letter case, for the check of a transaction hash, and
  for writing an address in EIP-55's case (`lib/address-styles.js`).
  **@solana/addresses** and **@solana/keys**, for the check that base58
  text decodes to an SVM address, 32 bytes, or to a transaction
  signature, 64 bytes. The four are dependencies, since the projects that
  install this repo use the Summ CSV writer, the settings formats and the
  check of a repo's tracked files, which call them. ethers 6 holds the
  same functions in one package, which names `ws` 8.21.0, a version with
  an advisory of high severity (GHSA-37g9-w4hg-h9qr), the level at which
  npm audit fails the gate; npm takes no installed package's overrides,
  so none could fix it for a project that installs this repo, nor for a
  global install. The modules of ethers 5 name no `ws`, and their hashing
  needs no `TextEncoder`, which Apps Script lacks: the built file runs
  there.
- **Node's `crypto`**, its built-in module of ciphers and hashes, for the
  key store: no package between the password
  and the cipher.
- **Worker threads and `Atomics.wait`**, the call that blocks a thread
  until another thread wakes it, for the runner, rather than a
  package such as synckit. synckit does the waited-for work in a worker of
  its own, and a function cannot be passed to another thread. Doing the
  request on the caller's thread lets a caller hand in its own `fetch`, as
  the tests do.
