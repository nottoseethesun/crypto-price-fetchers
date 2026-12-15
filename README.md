# Crypto Price Fetchers

![A green fairy with translucent emerald wings, a leafy crown, and a flowing green dress hovers in a misty ancient forest, reaching toward a glowing parchment scroll that displays “HEX $0.042” along with a rising chart and interconnected crypto symbols. Soft golden light rays filter through the trees while a Rivendell-inspired castle and floating coins appear in the background. In Sindarin, the Grey-elven tongue of Rivendell, built from the words Tolkien left: Roe en Elleth sui heledh galen, rî lais bo i dhol dîn, ar calen i champ hiriol dîn. I Elleth roval vi wilith, vi daur iaur ar hithui, ar ortha i gam în na barf calad. Tîw HEX ($0.042), lîr eriol ar taith miriain vi rem bo i barf. Trî i ngelaidh siria glawar. Adel i Elleth ost sui Imladris ar miriain vi wilith.](./assets/images/fairy-sprite-price-fetcher_github-social-share-img_1280-640.jpeg "Crypto Price Fetchers")

*A green fairy with translucent emerald wings, a leafy crown, and a flowing
green dress hovers in a misty ancient forest, reaching toward a glowing
parchment scroll that displays “HEX $0.042” along with a rising chart and
interconnected crypto symbols. Soft golden light rays filter through the
trees while a Rivendell-inspired castle and floating coins appear in the
background.*

*In Sindarin, the Grey-elven tongue of Rivendell, built from the words
Tolkien left: Roe en Elleth sui heledh galen, rî lais bo i dhol dîn, ar
calen i champ hiriol dîn. I Elleth roval vi wilith, vi daur iaur ar hithui,
ar ortha i gam în na barf calad. Tîw HEX ($0.042), lîr eriol ar taith
miriain vi rem bo i barf. Trî i ngelaidh siria glawar. Adel i Elleth ost sui
Imladris ar miriain vi wilith.*

[Listen to the caption in Sindarin, the Grey-elven tongue of Rivendell](https://nottoseethesun.github.io/crypto-price-fetchers/)

[![Lint (JS+Apps Script+MD)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/crypto-price-fetchers/ci.yml?branch=main&label=lint)](https://github.com/nottoseethesun/crypto-price-fetchers/actions/workflows/ci.yml)
[![Tests (Node 24/26)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/crypto-price-fetchers/ci.yml?branch=main&label=tests)](https://github.com/nottoseethesun/crypto-price-fetchers/actions/workflows/ci.yml)
[![Security Audit](https://img.shields.io/github/actions/workflow/status/nottoseethesun/crypto-price-fetchers/security-audit.yml?branch=main&label=security)](https://github.com/nottoseethesun/crypto-price-fetchers/actions/workflows/security-audit.yml)

## Overview

Scripts that fetch crypto token prices in USD: the price now, and the
price at a past time (historical prices), down to the minute.

**Current prices.** In a spreadsheet, a cell gives a token's price in USD
now, or its fully diluted value (FDV):

- from the first of several price services that has one, in the order
  of priority you rank them in: These are as shipped (you can change the
  order), DexTools, DEX Screener, CoinGecko, Moralis, and CoinPaprika.
  These are called the [Ranked Price Services](docs/glossary.md#terms) or
  simply the Ranked Services. Such a cell takes a token's address, or the symbol of a token
  in the repo's token list
  ([A Price Now From the Ranked Services](#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv));
- or, in older spreadsheets, from DexTools, or from x1.ninja on X1
  ([A Price Now](#a-price-now-dextoolsgettokenprice-and-dextoolsgettokenfdv)).

The command line gives the same answers
([crypto-price-fetchers.js](#crypto-price-fetchersjs-1)).

**Historical prices.** In a spreadsheet, `getCryptoPrice` gives a coin's
price in USD at a past time, down to the minute
([A Past Price](#a-past-price-getcryptoprice)). crypto-price-filler, a
program you run from a terminal, prices a whole CSV file at once, such as
a year of a miner's payouts or of a wallet's transactions. It finds the
price in USD at each row's own time, and writes the rows again with each
one's price and its amount at that price, for the tokens its list of
supported tokens names ([crypto-price-filler.js](#crypto-price-fillerjs)).
Its Summ price filler prices a csv file for Summ whose rows hold many
tokens, each row at its own time
([summ-price-filler.js](#summ-price-fillerjs)).

There are far more crypto tokens than most price-tracking services cover,
so those services have no price for many of them. These scripts ask where
such tokens trade: MEXC, a centralized exchange that lists them, and, for
a token that trades in a blockchain's pools, the services that price
those pools.

**Where they run.** The scripts run in Google Sheets, written in Apps
Script, where a cell calls a script's function as it calls a built-in
one. Each script that gives a price also has a Node version in
`bin/end-user/`, with the same name ending in `.js`, for the command line
and for Node programs. The Node version runs the same `.gs` file,
unchanged, so the two give the same answers, and a fix to the script is a
fix to both
([Node Versions of the Sheets Scripts](#node-versions-of-the-sheets-scripts)).
The tools and terms this README names without introducing them, such as
Apps Script and Node, are in [`docs/glossary.md`](docs/glossary.md).

Each of the two price tools has a folder of its own, which holds its
Google Sheets scripts (`.gs`), in its `src/`, its README and its settings:
[`crypto-price-fetchers/`](crypto-price-fetchers/README.md), the price
now, and [`fetch-from-any-exchange/`](fetch-from-any-exchange/README.md),
the price at a past time, from centralized exchanges and, through
crypto-price-filler, from the pools of decentralized exchanges too. How
each decides which price to give, and when it gives none, is in
[`docs/price-determination-rules.md`](docs/price-determination-rules.md).

The repo also holds code that the other projects of its owner,
nottoseethesun on GitHub, install from it: the key store, which keeps api
keys encrypted; the Summ CSV writer, which writes the CSV files that Summ
imports; and the tool that sets a project's dependencies from GitHub to
a branch or a release ([Development](#development)). It also holds programs that serve
the repo's own work and those projects, which
[`docs/engineering.md`](docs/engineering.md#the-programs-in-bin) covers.

### The Scripts

Every program in `bin/end-user/` is one you run from a terminal yourself.
Two steps of [Install](#install) run a tool kept elsewhere, each through
its npm target:

- step 2, `npm run os-dependencies`, runs
  `install/install-os-dependencies.js`, which installs the clipboard tool;
- step 4, `npm run build apps-script`, runs the build step,
  `build/tools/build.js`, which makes `crypto-price-fetchers.gs`, the one
  file you paste into a spreadsheet, and puts it on the clipboard, or in
  `dist/apps-script/` when no clipboard tool is installed.

That file and each program in `bin/end-user/` have a sub-section below;
[Run](#run) shows each at work.

#### crypto-price-fetchers.gs

The one file a spreadsheet runs, in Apps Script. The build step,
`npm run build apps-script` (`build/tools/build.js`), joins into it the
Sheets scripts of both tools and the menu, in the top `src/`, for one
paste into a spreadsheet
([Install in Google Sheets](#4-install-in-google-sheets)). It also sets,
at the file's end, the saved api keys, the orders of priority and the
repo's token list, and compiles in the address checks the current-price
functions use, from `lib/address-styles.js`. The file holds:

- `crypto-price-fetchers/src/crypto-price-fetchers.gs` gives a token's
  current price, and its fully diluted value. It asks DexTools, for tokens on
  chains such as PulseChain, Ethereum and Solana. For X1,
  it asks x1.ninja instead. With it,
  `crypto-price-fetchers/src/crypto-price-fetchers-current.gs` gives the
  same from the price services in the order of priority for current
  values, for a token's address or the symbol of a token in the repo's
  token list, asking them one at a time until one gives a number.
- The any-time script,
  `fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime.gs`,
  with its requests in `-requests.gs` and its price sources in `-sources.gs`,
  gives a token's price at a past time, as recent as a
  minute ago: by default the average of the high and the low of a period
  around that time, or else its high, low or close. It asks MEXC, CoinGecko and CoinPaprika, in the
  order [The Order of the Sheet's Sources](docs/price-determination-rules.md#the-order-of-the-sheets-sources)
  gives, so it covers the tokens
  they price.
- `src/crypto-price-fetchers-menu.gs` adds the Crypto Price Fetchers menu
  to the spreadsheet. Its items run the price cells again, clear cells
  stuck on `#ERROR!`, a busy message or the daily quota's message, replace past prices' formulas
  with their numbers, and show the Settings dialog and three
  pages: the User Manual, how to use each function, made from the help
  section of each script's header; How To Get Started, what to do once
  for a spreadsheet; and Help, questions and answers.
- `src/crypto-price-fetchers-settings.gs` holds the Settings dialog, whose
  page is in `src/crypto-price-fetchers-settings-page.gs`. Its
  settings refresh the prices now by themselves, as the spreadsheet opens
  and on a timer, and keep each row's last good price for the cell
  function `useBestPrice`.
- `src/crypto-price-fetchers-tests.gs` holds `test`, the one test to run
  in Apps Script ([The Sheets Test, in Apps Script](#the-sheets-test-in-apps-script)).

Apps Script's daily quota limits the web requests one Google account
sends. As of December 2026, a personal (gmail.com) account gets 20,000 a
day. A Google Workspace account gets 100,000 a day. The count resets 24
hours after its first request. Google lists the limits on its
[quotas page](https://developers.google.com/apps-script/guides/services/quotas).
Once Apps Script refuses a request with its error for the daily quota of
requests, `Service invoked too many times for one day`, the scripts keep
the refusal for an hour, in which no cell of either price script sends a
request, and such a cell shows the quota's message.

The build can add the Google Sheets functions of DEX Screener, such as `DEX_SCREENER_PAIR_PROP`, downloaded from DEX Screener's repo; this
repo holds none of their code.

#### crypto-price-fetchers.js

The Node version of the current-price script,
`crypto-price-fetchers/src/crypto-price-fetchers.gs` and
`crypto-price-fetchers-current.gs`: it runs the script's two files,
unchanged, under Node, and prints what its cell would show, a token's
price or fully diluted value now.

#### getPriceOfAnyCryptoAtAnyTime.js

The Node version of the any-time script: it runs the script's files,
unchanged, under Node, and prints what `getCryptoPrice` would show in a
cell, a token's price at a past time.

#### crypto-price-filler.js

crypto-price-filler prices each row of a CSV file of any length, at each
row's time. It asks the any-time script's own three price sources, run
under Node, and, for a token that trades in pools, Moralis and
GeckoTerminal ([Tokens That Trade in Pools](#tokens-that-trade-in-pools)),
in the order [The Order of the Filler's Sources](docs/price-determination-rules.md#the-order-of-the-fillers-sources)
gives. Its
code is the package in `fetch-from-any-exchange/crypto-price-filler/`,
which this start file loads.

#### backfill.js

crypto-price-filler's backfill fills each price the filler marked
`Error`, in a CSV file the filler wrote, with the price of the nearest
priced row before or after it, the higher of the two or the lower,
asking no service. Its code is the package's `backfill.js`, which this
start file loads.

#### summ-price-filler.js

The Summ price filler fills the USD reference prices of a csv file for
Summ whose rows hold many tokens, each row priced by its own token at its
own time, from crypto-price-filler's token list and in its order of
sources, and writes the file again through the Summ CSV writer. Its code is
the package's `summ-price-filler/`, which this start file loads.

#### manage-api-keys.js

The key manager: it lists the api keys the top `config-example.json`
names under `apiKeys`, or the `config.json` you keep beside it, saved
or not, never showing a key's characters, and saves each key typed,
encrypted with your password, once its service takes it.

## Table of Contents

- [Overview](#overview)
  - [The Scripts](#the-scripts)
    - [crypto-price-fetchers.gs](#crypto-price-fetchersgs)
    - [crypto-price-fetchers.js](#crypto-price-fetchersjs)
    - [getPriceOfAnyCryptoAtAnyTime.js](#getpriceofanycryptoatanytimejs)
    - [crypto-price-filler.js](#crypto-price-fillerjs)
    - [backfill.js](#backfilljs)
    - [summ-price-filler.js](#summ-price-fillerjs)
    - [manage-api-keys.js](#manage-api-keysjs)
- [Disclaimer](#disclaimer)
- [Screenshot](#screenshot)
- [Prerequisites](#prerequisites)
- [Install](#install)
  - [1. Node and the Packages](#1-node-and-the-packages)
  - [2. Optional: Operating-System Programs](#2-optional-operating-system-programs)
  - [3. The Api Keys](#3-the-api-keys)
  - [4. Install in Google Sheets](#4-install-in-google-sheets)
- [Optional: Verify Download](#optional-verify-download)
- [Update](#update)
- [Uninstall](#uninstall)
- [Run](#run)
  - [crypto-price-fetchers.gs](#crypto-price-fetchersgs-1)
    - [Usage of crypto-price-fetchers.gs](#usage-of-crypto-price-fetchersgs)
  - [crypto-price-fetchers.js](#crypto-price-fetchersjs-1)
    - [Usage of crypto-price-fetchers.js](#usage-of-crypto-price-fetchersjs)
  - [getPriceOfAnyCryptoAtAnyTime.js](#getpriceofanycryptoatanytimejs-1)
    - [Usage of getPriceOfAnyCryptoAtAnyTime.js](#usage-of-getpriceofanycryptoatanytimejs)
  - [crypto-price-filler.js](#crypto-price-fillerjs-1)
    - [Usage of crypto-price-filler.js](#usage-of-crypto-price-fillerjs)
  - [backfill.js](#backfilljs-1)
    - [Usage of backfill.js](#usage-of-backfilljs)
  - [summ-price-filler.js](#summ-price-fillerjs-1)
    - [Usage of summ-price-filler.js](#usage-of-summ-price-fillerjs)
  - [manage-api-keys.js](#manage-api-keysjs-1)
    - [Usage of manage-api-keys.js](#usage-of-manage-api-keysjs)
  - [Run Programmatically](#run-programmatically)
    - [Prices From a Pool, With No Key](#prices-from-a-pool-with-no-key)
    - [Prices With an Api Key](#prices-with-an-api-key)
    - [Summ CSV Files](#summ-csv-files)
    - [A Google Apps Script in Node](#a-google-apps-script-in-node)
    - [Settings Files](#settings-files)
    - [Command Lines](#command-lines)
    - [Lint Rules](#lint-rules)
    - [Test Helpers](#test-helpers)
- [Configure](#configure)
- [Test](#test)
  - [Lint](#lint)
  - [The Tests on Node](#the-tests-on-node)
  - [The Sheets Test, in Apps Script](#the-sheets-test-in-apps-script)
  - [Optional: the Clipboard Tool, by Hand](#optional-the-clipboard-tool-by-hand)
- [Private Key Security](#private-key-security)
- [Development](#development)
  - [Node Versions of the Sheets Scripts](#node-versions-of-the-sheets-scripts)
    - [From Node](#from-node)
  - [Tokens That Trade in Pools](#tokens-that-trade-in-pools)
  - [Projects That Install This One](#projects-that-install-this-one)
  - [Architecture and Engineering References](#architecture-and-engineering-references)
- [License](#license)
- [Road Map](#road-map)
- [Donations](#donations)
- [Contributing](#contributing)
- [More: the owner's other projects](#more)

---

## Disclaimer

USE AT YOUR OWN RISK: this software is provided "as is", without warranty
of any kind, as its [license](LICENSE) says. It has not been formally audited and may contain
bugs. The prices it gives come from outside services, which can be wrong,
late or missing for a token: check a price before you rely on it, for your
taxes or for anything else.

---

## Screenshot

A sheet of payouts of XTM, the coin of the Tari network, each priced in
USD at its date and time. Its "$usd price" column holds
`=getCryptoPrice("xtm", C2, "UTC")` and the like: the price at the time in
the same row of column C, read in UTC. The picture shows the menu under
its earlier name, Fetch Historical Crypto Prices, at the end of the menu
bar; it is now Crypto Price Fetchers.

![A Google Sheet of XTM payouts, each priced in USD by =getCryptoPrice at the payout's date and time](fetch-from-any-exchange/readme-images/google-sheets-example.png)

---

## Prerequisites

- A terminal, in which the programs and npm run.
- Node 24 or later, from [nodejs.org](https://nodejs.org/), with npm,
  which comes with it. The repo is built and tested with npm 12, on
  Node 24 and 26.
- git, to clone the repo from GitHub.
- For the Sheets scripts: a Google account and a spreadsheet in Google
  Sheets. A clipboard tool, which the build puts the built file on, saves
  a step: without one, the build writes the file to disk
  ([Operating-System Programs](#2-optional-operating-system-programs) installs
  one).
- Optional: an api key for each service that takes one
  ([The Api Keys](#3-the-api-keys)).

---

## Install

Step 1 installs the packages, which every tool needs. Step 2 installs
the programs of your computer's operating system that the tools use and
npm does not install: today the clipboard tool of the build step. Step 3
saves the api keys, each of them optional: with none saved, a tool gets
from each service what the table in step 3 says. Step
4 puts the Sheets scripts into a spreadsheet, as the one file the build
step gives.

### 1. Node and the Packages

Clone the repo, then, from its top folder, install its packages. One
`npm ci` installs them all: those of the top folder and those of
crypto-price-filler, which has a package of its own, a workspace of the
top package, at the versions the top folder's `package-lock.json` keeps:

```bash
git clone https://github.com/nottoseethesun/crypto-price-fetchers.git
cd crypto-price-fetchers
npm ci
```

### 2. Optional: Operating-System Programs

One program the build step uses comes from your computer's operating
system rather than from npm: the clipboard tool, which puts the built
file on the clipboard ([step 4](#4-install-in-google-sheets)). macOS and
Windows come with theirs, pbcopy and clip. A Linux desktop needs
wl-clipboard in a Wayland session, or xclip in an X11 one, unless a tool
for the session, such as xsel, is installed. Without a clipboard tool,
the build writes the file to disk instead, as
[Install in Google Sheets](#4-install-in-google-sheets) says.
`npm run os-dependencies`
runs `install/install-os-dependencies.js`, which says what is installed
and installs what is missing. From the repo's top folder:

```bash
npm run os-dependencies
```

It installs the tool with Homebrew, when Homebrew is installed. Without Homebrew, it recommends
installing it, as [brew.sh](https://brew.sh) says, since it works on
Linux and macOS alike, then running `npm run os-dependencies` again; and, where apt is installed, it asks whether to install the tool with `sudo apt install` instead, sudo
asking for your computer's password at its own prompt. With neither, or
when the install fails, it names the package to install yourself. With
no desktop session open, as over ssh, no clipboard can be reached, and
it installs nothing. `npm run os-dependencies -- --help` lists its exit
codes.

### 3. The Api Keys

The keys the tools send are kept in `api-keys.json` at the repo's top,
which git ignores, encrypted with one password you choose, by this repo's
key store, `api-key-store/`. The top
`config-example.json` lists the services they are for, under `apiKeys`;
a list in your own `config.json` beside it takes its place:

| Service     | What it prices                                                                                                                                                   | Without a key                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Moralis     | Past prices of tokens that trade in pools, for crypto-price-filler; current prices and fully diluted values, for `getTokenCurrentPrice` and `getTokenCurrentFDV` | Not asked                                          |
| CoinGecko   | Past prices, for the any-time script and crypto-price-filler; current prices and fully diluted values, for `getTokenCurrentPrice` and `getTokenCurrentFDV`       | Asked without one, at a lower rate                 |
| CoinPaprika | The same, past and current; a key is for one of its paid plans                                                                                                   | Its free server: of past prices, close prices only |
| DexTools    | Current prices and fully diluted values, for `crypto-price-fetchers.gs`                                                                                          | No price                                           |
| x1.ninja    | The same, on X1                                                                                                                                                  | No price                                           |

`npm run api-keys` runs the key store's manager, `bin/end-user/manage-api-keys.js`. To
save the keys, from the repo's top folder:

```bash
npm run api-keys
```

It lists each key, saved or not, never showing its characters, and asks for
each one not saved; after the first key typed in a run, it asks for the
password, showing nothing of what is typed. The password is typed twice
while no key is saved, and once after that. A typed password gets three
tries, and one refused at the third ends the run. Then it asks for each order of priority not saved, below. A program that opens the keys, the key manager among them,
takes the password from the environment variable `API_KEYS_PASSWORD`
when it holds one, and asks for it only when it does not;
[`docs/engineering.md`](docs/engineering.md#the-programs-in-bin) says how
a terminal can keep it there. Each key is saved only once its service takes it; Enter
alone skips one. The manager checks a CoinGecko key at the public api, as
a Demo key, then at the Pro api, as the key of a paid plan, saves it with the
type of the one that takes it, and lists that type beside it, and the
scripts send the key to that api. With a paid plan's key, crypto-price-filler
also asks CoinGecko's Pro api for the pools and the candles of a token that
trades in pools ([Tokens That Trade in Pools](#tokens-that-trade-in-pools)).

The price services also have two orders of priority, one for each job:
where more than one service can do the job, the programs ask them in its
order. The top `config-example.json` lists each job's services under
`priceServices`, in the order the programs follow until you rank them:

- Current values, a price or an FDV now: DexTools, DEX Screener,
  CoinGecko, Moralis, then CoinPaprika. The scripts ask DEX Screener
  without a key.
- Historical values, a price at a past time: Moralis, CoinGecko, then
  CoinPaprika. The any-time script asks CoinGecko and CoinPaprika in this
  order, in the sheet and under Node, and crypto-price-filler asks
  Moralis, CoinGecko and CoinPaprika in it
  ([The Order of the Sheet's Sources](docs/price-determination-rules.md#the-order-of-the-sheets-sources),
  [The Order of the Filler's Sources](docs/price-determination-rules.md#the-order-of-the-fillers-sources)).
  With a paid plan's CoinGecko key saved, crypto-price-filler gets
  GeckoTerminal's prices of a token that trades in pools with that key,
  through CoinGecko's Pro api, and asks GeckoTerminal right before
  CoinGecko, so ranking CoinGecko ranks GeckoTerminal too; with no
  CoinGecko key, or a Demo key, it asks GeckoTerminal right after Moralis.

x1.ninja is in neither order, since the chain decides when it is asked.
The manager lists the keys numbered in the order `apiKeys` lists them in,
and, while a job's order is not saved, asks for it: type the services'
numbers, highest priority first, such as `2 1 3 4 5`, or Enter alone to
keep the order shown. As it asks for the historical order, it notes,
below the services, where crypto-price-filler asks GeckoTerminal. Both
orders are saved in `api-keys.json` beside the keys, in plain text, since
they are no secret; an order saved by an earlier version, a single list,
is read as the historical order. [manage-api-keys.js](#manage-api-keysjs-1), under
[Run](#run), shows its other uses. The store itself is a module
any Node project can use: see [its README](./api-key-store/README.md).

### 4. Install in Google Sheets

This step installs the Google Sheets version of the tools. Technically it
is a Google Apps Script script, a `.gs` file: a spreadsheet runs its
scripts from its Apps Script project, the code Google keeps with the
spreadsheet. This repo's build step,
`build/tools/build.js` with `build/tools/apps-script-build/`, joins them
into one file, `crypto-price-fetchers.gs`, with the
saved keys set at its end, which goes in with one paste. From the repo's
top folder:

```bash
npm run build apps-script
```

Before its first question, the build reads the settings each script's
Node version reads: the shipped defaults in
`crypto-price-fetchers/config-example.json` and
`fetch-from-any-exchange/config-example.json`, with the `config.json`
beside each laid over them. It checks them as that Node version does: it
stops, listing every problem, when a file sets a field the script does not
take or a value of the wrong kind, or the shipped defaults leave a field
out ([Configure](#configure)).

1. **Optional: DEX Screener's functions.** The build first asks whether to include
   DEX Screener's Google Sheets functions, such as
   `DEX_SCREENER_PAIR_PROP`. This repo holds
   none of their code. Before it uses that code, the build checks that
   each file is the one this repo pinned: it downloads the files from DEX
   Screener's repo at the commit the question names, compares each file's SHA-256 with the one written in this repo, and says the result; `npm run audit:dex-screener` runs the same
   check on its own. Then it compiles the checked files into the file.
   Enter, or y, includes them, and n leaves them out. If the build fails,
   run it again and answer n.
2. **The password.** The build opens the saved keys as the tools do, with
   the password from `API_KEYS_PASSWORD`, or, when that holds none, asks
   for it.
3. **The clipboard.** The build puts the file on the clipboard and says how
   to paste it.
4. **Open the script file.** In the spreadsheet, open Extensions > Apps
   Script. Open the script file `crypto-price-fetchers`, or make it (Files,
   +, Script, named `crypto-price-fetchers`).
5. **Wait, then paste.** Wait five seconds for the code already in the
   file to load, so that selecting it takes effect. Then click in the code,
   press Ctrl+A to select all of it, and press Ctrl+V to paste over it
   (Cmd in place of Ctrl on a Mac).
6. **Wait, then save.** Wait five more seconds, then press Ctrl+S to save
   the new code.
7. **Clear the clipboard.** Back in the terminal, press Enter.
8. **Close Apps Script, then reload the spreadsheet.** Close the browser
   tab of Apps Script. After that, reload the whole spreadsheet in its own
   tab. The Crypto Price Fetchers menu appears, and a message at the
   bottom right says to choose its How To Get Started item, or the script
   shows that page itself. Either shows at each opening until the page
   has been shown once.
9. **Approve what the script may do.** Normally Google asks you to approve
    what the script may do as the How To Get Started page first opens,
    with no other item of the menu to choose: approve it. If Google has
    not asked, choose Refresh in the menu, and it will. Refresh then says
    at the bottom right what it did; if it says nothing, choose Refresh
    again. Until you approve, the items of the menu do not work, so do
    this now. One line of what Google lists says the script may run when
    you are not present. Refresh on Open and Auto-refresh need that, to
    run by themselves ([The Menu](#the-menu)), and it cannot be left out
    while the script has them.
10. **Optional: Switch the cells to the current-price functions.** If you were
    running an older version of `crypto-price-fetchers`, you may have
    `dexTools...` functions listed in your Google Sheet cells. To have the
    cells that call `dexToolsGetTokenPrice` or `dexToolsGetTokenFDV` call
    `getTokenCurrentPrice` or `getTokenCurrentFDV` instead, which take the
    same arguments and ask the price services in your order of priority
    ([A Price Now From the Ranked Services](#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)),
    run the repo's migration script,
    `util/migration/migrate-to-current-price-functions.gs`:
    1. In Apps Script, make a script file named
       `migrate-to-current-price-functions` (Files, +, Script). Copy all the text
       of `util/migration/migrate-to-current-price-functions.gs`, in your clone
       of the repo, paste it over the code the new file holds, and press
       Ctrl+S.
    2. In the list of functions at the top, choose
       `previewCurrentPriceMigration`, and click Run. The log, and a
       message at the bottom right of the sheet, say how many formulas of
       each tab it would change; it writes nothing.
    3. Choose `migrateToCurrentPriceFunctions`, and click Run. It renames each
       call in every tab's formulas, keeping the arguments, and says how
       many formulas of each tab it changed.
    4. About a minute later, run `previewCurrentPriceMigration` again.
       When it still counts a formula, run `migrateToCurrentPriceFunctions` once
       more: a first run in Sheets has missed a cell, for a reason not
       found in the script, and a second run renames only what is left.
    5. Optional: In the Files list at the left of Apps Script, delete
       `migrate-to-current-price-functions`, which nothing else uses.

    Each renamed cell runs again, so for a while some may show a busy
    message, which Clean up errors runs again ([The Menu](#the-menu)).
    [Migration to the Current-Price Functions](util/migration/README.md) says
    what it renames and what it leaves, and how to go back.

The menu's User Manual item says how to use each function, and its Help
item answers common questions.

The build copies the finished file to your clipboard, ready to paste.
It uses your desktop's own clipboard tool. On Linux, that is wl-copy,
xclip or xsel. On macOS, it is pbcopy, and on Windows, clip. A Linux
desktop may have none of these tools installed. If it has Homebrew or
apt, the build offers to install one. That is the install
`npm run os-dependencies` runs ([step 2](#2-optional-operating-system-programs)).
Answer yes, and the build installs the tool.

Without a clipboard tool, the build writes the file to disk instead.
This happens if you say no, or the install fails. It also happens when
no install can be offered. If the file holds a key, the build first warns
you. The warning says your api keys will be written to disk unencrypted.
The file goes to `dist/apps-script/crypto-price-fetchers.gs`. Only you
can read it, and git ignores it. The build prints the file's path and how
to paste it. It never prints the file's text. Delete the file once you
have pasted it.

A copy with keys in it is for pasting into Apps Script only: never commit
or share it. A clipboard manager that keeps a history of what was copied
keeps the script too.

---

## Optional: Verify Download

Shows that your clone is at the commit GitHub has.

git names each commit by a hash of its files and its history, so a
commit's name changes when any of its files does, and two clones at
commits of the same name hold the same files. From the repo's top folder,
these print the commit you have and the commit GitHub has for `main`; the
same 40 characters in both mean you hold the code GitHub holds:

```bash
git rev-parse HEAD
git ls-remote https://github.com/nottoseethesun/crypto-price-fetchers.git main
```

A release is a version tag, such as `1.3.0`: `git rev-list -n 1 1.3.0`
prints the commit it names.

Three downloads are checked against SHA-256 hashes this repo
pins: the files of DEX Screener's functions, by the build and by
`npm run audit:dex-screener`, and actionlint and zizmor, by
`run-actionlint` and `run-zizmor`, the repo's bins that run them in the
lint.

---

## Update

From the repo's top folder, take the newest commit of `main`, then install
the packages its lockfile names:

```bash
git pull
npm ci
```

The api keys, in `api-keys.json`, and your settings in the config.json
files, which git ignores, stay as they are. No commit holds a
`config.json`. A spreadsheet keeps the scripts as
they were pasted: to update them, run the build again and paste the new
file over the old one, as in
[Install in Google Sheets](#4-install-in-google-sheets). A project that
installs this repo takes its newest version from npm with
`npm install crypto-price-fetchers@latest`
([Which version they install](docs/architecture.md#which-version-they-install)).

---

## Uninstall

1. In each spreadsheet that has the scripts, open Extensions > Apps
   Script, delete the script file `crypto-price-fetchers`, which holds your
   api keys, and reload the spreadsheet: the Crypto Price Fetchers menu is
   gone. The menu's items made triggers for each person who chose one,
   Refresh on Open's and, while Auto-refresh is on, its timer's
   ([The Menu](#the-menu)): delete them in Apps Script's Triggers page. The
   script also kept, as script properties, its settings, where its
   refreshes stand and the time of its last request to a price service,
   `lastDexToolsCall`, which Project Settings > Script Properties lists and
   can delete.
2. In each terminal where `API_KEYS_PASSWORD` holds the password, run
   `unset API_KEYS_PASSWORD`, or close the terminal.
3. From the folder that holds it, delete the repo's folder, which holds
   `api-keys.json`:

   ```bash
   rm -rf crypto-price-fetchers
   ```

4. A clipboard manager that keeps a history of what was copied keeps the
   built file, with its keys: delete it from that history. To retire the
   keys themselves, revoke them at each service.
5. A clipboard tool that `npm run os-dependencies` installed stays: other
   programs may use it too. `brew uninstall xclip` or
   `sudo apt remove xclip`, with `wl-clipboard` in place of `xclip` for
   a Wayland session, removes it.

---

## Run

Run each program from the repo's top folder, with `node` or its npm
target. Each answers `--help` with its options, examples and exit codes;
[`docs/project-commands.md`](docs/project-commands.md) lists every command.

```bash
node bin/end-user/crypto-price-fetchers.js --help
```

### crypto-price-fetchers.gs

In a spreadsheet cell, this gives HEX's price on Ethereum in USD now,
from the first price service that has it:

```text
=getTokenCurrentPrice("ether", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

This gives HEX's fully diluted value (FDV) on PulseChain in USD now: its
price times its total supply.

```text
=getTokenCurrentFDV("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

This gives the sea creature size of a holding of 0.05% of a token's
total supply: 🐬 Dabbing Dolphin.

```text
=getSeaCreatureSize(0.0005)
```

#### Usage of crypto-price-fetchers.gs

Crypto Price Fetchers > User Manual, in the spreadsheet's menu bar, shows
each function's full help. A cell calls a function by name, as it calls a
built-in one.

##### A Price Now From the Ranked Services: getTokenCurrentPrice and getTokenCurrentFDV

`getTokenCurrentPrice(chain, token, [pool], [seconds])` gives a token's
price in USD now, and `getTokenCurrentFDV(chain, token, [pool], [seconds])`
its fully diluted value (FDV): its price times its total supply. They ask
the price services in the order of priority for current values
([The Api Keys](#3-the-api-keys)), and give the first number above 0 a
service gives. They ask the services one at a time, and each request
waits its turn behind the other cells' requests.

- `chain` names the chain as DexTools names it, in lower case: one of
  the [Canonical Blockchain Names](#canonical-blockchain-names) below, or
  another that DexTools gives a chain.
- `token` is an EVM address, in any letter case; an SVM address; or the
  symbol of a token in the repo's token list, such as `btc`, for a coin
  with no address. Anything else gets a message, and no service is
  asked. An address takes the CoinGecko and
  CoinPaprika ids of the token list's entry for it on the cell's chain,
  when the list has one, since one address can be on two chains, as on
  Ethereum and PulseChain. A symbol's entry gives its ids, and its address
  and chain when it has an address, so the cell's chain is then not read.
- `pool` names one pool: its address, in quotes or in a cell, or written
  with a 0 in double braces, `{{"<pool-address>", 0}}`, as earlier sheets
  write it. DEX Screener reads it, and DexTools for a price; on X1,
  x1.ninja is asked first, for that pool.
- `seconds`, a whole number from 1 to 21600, is how long a number above 0
  is kept, so a cell that runs again within that time gives the same
  number; without it, `CACHE_SECONDS`, 300 seconds as the script is
  written ([Configure](#configure)).

###### Canonical Blockchain Names

The chains the script knows, by the name a cell gives each:

| Name | Chain |
| --- | --- |
| `ether` | Ethereum |
| `pulse` | PulseChain |
| `bsc` | BNB Smart Chain |
| `base` | Base |
| `polygon` | Polygon |
| `arbitrum` | Arbitrum One |
| `avalanche` | Avalanche C-Chain |
| `optimism` | OP Mainnet |
| `solana` | Solana |
| `x1` | X1 |

On each of these chains but `x1`, DexTools, DEX Screener, CoinGecko and
Moralis can price an address. On `x1`, x1.ninja prices a pool the cell
names. On another chain DexTools names, only DexTools prices an address.
A symbol with no address is priced only by CoinGecko and CoinPaprika, by
its ids in the token list. Moralis is asked only with a key, and a service
that cannot price what the cell names is skipped.

HEX's price on PulseChain:

```text
=getTokenCurrentPrice("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

HEX's price, naming its PulseX pool with WPLS, which DexTools and DEX
Screener read:

```text
=getTokenCurrentPrice("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", "0x19BB45a7270177e303DEe6eAA6F5Ad700812bA98")
```

Wrapped XNT's price on X1, in its pool with USDC.X, kept for 10 minutes.
On X1, x1.ninja is asked first, for that pool:

```text
=getTokenCurrentPrice("x1", "So11111111111111111111111111111111111111112", "CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 600)
```

Bitcoin's price, by its symbol in the token list:

```text
=getTokenCurrentPrice("bitcoin", "btc")
```

HEX's FDV on Ethereum:

```text
=getTokenCurrentFDV("ether", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

HEX's FDV, naming its PulseX pool with WPLS, which DEX Screener reads:

```text
=getTokenCurrentFDV("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", "0x19BB45a7270177e303DEe6eAA6F5Ad700812bA98")
```

A cell shows 0 when no service asked had data. When no service gave a
number, it can also show the daily quota's message, a busy message or
`⚠️ API error – check logs`;
[What a Price-Now Cell Shows](docs/price-determination-rules.md#what-a-price-now-cell-shows)
says when each comes.

To switch a sheet's cells from the older DexTools functions
([Other](#other)) to these,
[`util/migration/`](util/migration/README.md) holds a script that renames
the calls in every formula, keeping their arguments; step 10 of
[Install in Google Sheets](#4-install-in-google-sheets) says how to run
it.

##### A Past Price: getCryptoPrice

`getCryptoPrice(token, dateStr, tz, mode)` gives a coin's price in USD at
a past time (aka, a historical price), from MEXC, CoinGecko and CoinPaprika, in the order
[The Order of the Sheet's Sources](docs/price-determination-rules.md#the-order-of-the-sheets-sources)
gives. Each source prices a period that holds the time, and only once the
period is over:

- MEXC: the minute, for a time in about the last 30 days, else the hour.
  When nothing traded in it, the script widens the period a step at a
  time, up to the year, while each wider period is over; when the next
  one is not over, the next source answers. For a time in the minute not
  yet over, the cell says when to ask again. A wider period may hold only
  trades from after the time, when the time comes before the coin's first
  trade on MEXC. So when MEXC gives no candle of the minute or the hour,
  or the request fails, the script first asks for the day before, whose
  candle shows the coin traded before that day; with none, or when that
  request fails too, the next source answers.
- CoinGecko: the 24 hours from 12 hours before the time to 12 hours
  after.
- CoinPaprika: the day, in UTC, that holds the time.

- `token` is the coin's ticker symbol, such as `"btc"` or `"xmr"`.
- `dateStr` is the time, written `"YYYY-MM-DD HH:MM:SS"` on a 24-hour
  clock, or a cell that holds a date and time.
- `tz` is the time zone of that time, by its abbreviation: UTC, GMT, EST,
  EDT, CST, CDT, MST, MDT, PST or PDT, as the script is written; left
  empty, UTC.
- `mode` is the price to give: `"average"`, the average of the period's
  highest and lowest price, the default; `"high"`, its highest; `"low"`,
  its lowest; or `"close"`, the price at the period's end, or, from
  CoinGecko, its hourly price nearest the time, or, when its hourly prices
  are empty, its price at 00:00 UTC the next day, which ends the time's
  UTC day. When MEXC has to widen its period to find a trade, every mode
  gets that period's average.

XTM's average price at the time in cell C2, read in UTC, as in the
[Screenshot](#screenshot):

```text
=getCryptoPrice("xtm", C2, "UTC")
```

Monero's lowest price at the time in cell A1:

```text
=getCryptoPrice("xmr", A1, "UTC", "low")
```

Bitcoin's highest price in the period around 14:30, US Central time, on
15 January 2026:

```text
=getCryptoPrice("btc", "2026-01-15 14:30:00", "CST", "high")
```

A cell shows a message in place of a price:

- when no source has a price for that coin at that time;
- when the time is in the future;
- when the time is in the minute not yet over;
- when MEXC has no price and a later source's period that holds the time
  is not over: CoinGecko's 24 hours around a time less than 12 hours ago,
  while CoinGecko prices the coin, or CoinPaprika's UTC day, for a time
  today;
- when no source has a price for an average, a high or a low, and no
  CoinPaprika key is set;
- when other cells kept the script busy;
- when no source gave a price and a request got no answer: refused as too
  many on its last try, or past the 25 seconds the script allows a call;
  answered with a server error or a request timeout; or given no
  response;
- when Apps Script refused a request with its error for the daily quota
  of requests;
- when it cannot read `tz` or `dateStr`.

The User Manual lists each message.

###### Notes

- The script keeps a coin's pair, which it finds in MEXC's list of pairs,
  or that MEXC lists none for the coin, for 6 hours, and asks for the list
  once in that time for each coin. So a pair MEXC lists for a coin within
  those hours is used only once they are over.

##### The Menu

The Crypto Price Fetchers menu, in the spreadsheet's menu bar, runs the
price cells again:

- Clean up errors runs again every cell that calls one of the functions
  above, or a DEX Screener function, and shows `#ERROR!`, a busy message
  or the daily quota's message.
- Refresh runs again every cell that asks for a price now, or a DEX
  Screener function. A run cut short by Google's time for one run is
  continued, from the first cell it left to the last, by the next Refresh,
  Refresh on Open or Auto-refresh. The refresh after that starts at the
  first cell.
- Refresh & freeze historical prices (this tab) runs again every cell of
  the tab you are on that calls `getCryptoPrice`, then replaces each
  formula that gave a number with that number, since a past price does
  not change. It takes every `getCryptoPrice` cell of the tab, so freeze
  a tab only when all its cells are ready:
  - A price for a time can come from CoinGecko's prices of the next UTC
    day, and a cell may keep a price asked of CoinGecko up to 12 hours
    earlier: the script keeps a cell's price for up to 6 hours, and
    CoinGecko's prices for up to 6 more. So freeze a tab only once its
    times are 5 days old, when the fourth day after each time's UTC day
    began at least a day before.
  - A coin that traded nothing on MEXC in the UTC day that holds a time
    takes the next source's price until MEXC can average a larger period
    that holds the time, in UTC: the week, from Monday 00:00, once it is
    over; when nothing traded in the week either, the month, once it and
    the week are over, since a week can end after its month or its year;
    when nothing traded in the month either, the year, once it and the
    week are over. A cell keeps its price for up to 6 hours, so freeze a
    tab that holds such a cell only once that period and the week have
    been over 6 hours.
  - A price MEXC gave from the minute's candle, or as the hour's average
    because nothing traded in the minute, can change once its time is
    more than about 30 days old, so freeze a tab that holds such a cell
    within about 30 days of its times.

  So keep a cell that waits for its week, month or year to be over in a
  tab apart from the cells to freeze within about 30 days of their times.
- ⚙️ Settings shows the Settings dialog, with its three settings as they
  are now; Save keeps them. Refresh on Open and Auto-refresh refresh the
  prices now by themselves, as Refresh does; neither runs a past price's
  cell.
  - Refresh on Open: as the spreadsheet opens, it refreshes the prices
    now when they are as old as the age you chose, or older: 5 minutes,
    10 minutes, 1 hour, 6 hours or 12 hours. It is on as shipped, at 12
    hours. It starts once you have approved the script and chosen any
    item.
  - Last Good Price: it keeps each row's last good price in a column of
    a tab you choose, J as shipped, for `useBestPrice`
    ([Best Price](#best-price)). It is off as shipped.
  - Auto-refresh: it refreshes the prices now on a timer, even while the
    spreadsheet is closed: every 5 minutes, 10 minutes, 1 hour or 12
    hours. It is off as shipped. It runs no cell while the prices are
    younger than its interval less a minute, as after a Refresh.

  While Refresh on Open or Auto-refresh runs, the other runs no cell.

  Apps Script's daily quota is small for refreshing many coins often:
  more than fifty coins every five minutes uses it up. In the hour after
  Apps Script refuses a request for its daily quota, neither refresh runs
  a cell.
- How To Get Started shows what to do once for a spreadsheet. Until it has
  been shown once, each opening of the spreadsheet shows it, or a message
  that names it.
- User Manual shows how to use each function.
- Help shows questions and their answers.

##### Best Price

`useBestPrice` gives the price to use. The point of `useBestPrice` is to
be able to have a column of prices that are either the latest price or,
failing that (e.g., an error aka `#ERROR!`, or some status message), a
price from the last point in time that the Sheet had a good price for
that row. Its arguments are a current price, such as a cell that calls
`getTokenCurrentPrice`, and its last good price, such as its row's cell
in the Last Good Price column ([The Menu](#the-menu)):

```text
=useBestPrice(H2, J2)
```

| When | It gives |
| --- | --- |
| the current price is a number above 0 | the current price |
| else, the last good price is a number above 0 | the last good price |
| else | the current price, as it is, such as a busy message |

A current price that shows `#ERROR!` gives the last good price too when
it is wrapped in `IFERROR`: `=useBestPrice(IFERROR(H2, ""), J2)`.

Last Good Price, in ⚙️ Settings, keeps each row's last good price in its
column, J as shipped. After each refresh or Clean up errors, it copies
each row's current price there: the number, not the formula. Only
numbers above 0 are copied. A row's current price is its cell that calls
`getTokenCurrentPrice`, or the older `dexToolsGetTokenPrice`; a row with
two such cells copies neither. A number already in that column is
replaced; a formula or text is never touched.

##### Sea Creature Size

`getSeaCreatureSize` gives the sea creature size of a holding. Its
argument is the holding as a fraction of the token's fully diluted total,
such as 0.0005 for 0.05%:

```text
=getSeaCreatureSize(Y2)
```

| The fraction is | The size |
| --- | --- |
| below 0.00000001 | 🐚 Silent Shell |
| below 0.0000001 | 🦐 Shy Shrimp |
| below 0.000001 | 🦀 Cool Crab |
| below 0.00001 | 🐢 Tinkering Turtle |
| below 0.0001 | 🦑 Swifty Squid |
| below 0.001 | 🐬 Dabbing Dolphin |
| below 0.01 | 🦈 Super Shark |
| below 0.1 | 🐋 Winning Whale |
| below 1 | 🔱 Prosperous Poseidon |
| 1 or more | 🌊 Wide Ocean |

An empty cell counts as 0. A cell that holds text gives a message.

##### DEX Screener's Functions

When the build included them, DEX Screener's own functions are in the
sheet too, and the User Manual describes them. A pair's price in USD, from DEX
Screener's listing of a pair on PulseChain:

```text
=DEX_SCREENER_PAIR_PROP("pulsechain", "<pair-address>", "priceUsd")
```

##### Building the File Again

The build sets the saved keys and orders of priority, and the repo's
token list, in the file, so a key or an order saved or changed, or a
token added to the list, reaches the spreadsheet once the file is built
and pasted again ([The Api Keys](#3-the-api-keys)). The file, built with the key store's password, from `API_KEYS_PASSWORD` or
typed when the build asks for it:

```bash
npm run build apps-script
```

With `--file`, the build writes the file to
`dist/apps-script/crypto-price-fetchers.gs`, which only you can read, in
place of the clipboard, and prints its path: for a paste that failed
once the clipboard was cleared, or to read the file. It says first that
the api keys in it are written to disk in the clear; delete the file
once it is pasted.

```bash
npm run build apps-script -- --file
```

##### Other

Older spreadsheets may call the two DexTools functions below. `getTokenCurrentPrice` and
`getTokenCurrentFDV` above replace them. Step 10 of
[Install in Google Sheets](#4-install-in-google-sheets) switches a
sheet's cells to them.

###### A Price Now: dexToolsGetTokenPrice and dexToolsGetTokenFDV

`dexToolsGetTokenPrice(chain, tokenAddress, [pool], [seconds])` gives a
token's price in USD now, and
`dexToolsGetTokenFDV(chain, tokenAddress, [pool], [seconds])` its fully
diluted value (FDV). Both ask DexTools, or x1.ninja for X1.

- `chain`, `pool` and `seconds`: as for `getTokenCurrentPrice` above. X1
  needs a pool. With a pool, the price function gives that pool's price,
  whatever token the cell names; off X1, the FDV function does not read
  it, since DexTools' FDV belongs to the token.

HEX's FDV on PulseChain:

```text
=dexToolsGetTokenFDV("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

Wrapped XNT's price on X1, in its pool with USDC.X, kept for 10 minutes:

```text
=dexToolsGetTokenPrice("x1", "So11111111111111111111111111111111111111112", {{"CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 0}}, 600)
```

Besides a number, a cell may show:

- 0, when the service has no data for the token or pool, or refused the
  request with a status below 500 other than 429; a 0 keeps the sheet's
  sums working;
- `⌛ Busy: Clean up errors`, when other cells kept the script busy for
  longer than it waits for them, or the service refused the request as
  one too many (429);
- `⌛ Daily request quota used up: Clean up errors later`, when Apps
  Script refused a request with its error for the daily quota of
  requests; the script then keeps the refusal for an hour, in which no
  cell sends a request;
- `⚠️ API error – check logs`, when the request got no answer, as when
  the network fails, the service failed, with a status of 500 or above,
  or its answer cannot be read; the cell asks again the next time it
  runs;
- a message naming the rule, when `seconds` is another value; the script
  then asks nothing.

### crypto-price-fetchers.js

This prints HEX's price on PulseChain in USD now, from the first price
service that has it:

```bash
node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

This prints HEX's fully diluted value (FDV) on Ethereum in USD now: its
price times its total supply.

```bash
node bin/end-user/crypto-price-fetchers.js current-fdv ether 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

This prints the sea creature size of a holding of 0.05% of a token's
total supply: 🐬 Dabbing Dolphin.

```bash
node bin/end-user/crypto-price-fetchers.js sea-creature-size 0.0005
```

#### Usage of crypto-price-fetchers.js

`bin/end-user/crypto-price-fetchers.js` prints what a cell of the
current-price script would show:

- `current-price`, a token's price in USD now, and `current-fdv`, its
  fully diluted value, from the first service, in the order of priority
  for current values, that has it;
- `sea-creature-size`, a holding's sea creature size;
- `price` and `fdv`, the same as the older DexTools functions give, from
  DexTools, or x1.ninja for X1.

It sends DexTools' key, or x1.ninja's for X1, opened with the password,
from `API_KEYS_PASSWORD` or asked for; `current-price` and `current-fdv`
send CoinGecko's, Moralis's and CoinPaprika's too. `--pool` names a pool:
`price` then gives that pool's price, whatever token is named, and X1
needs one for `price` and `fdv`; `current-price` and `current-fdv` hand it
to DEX Screener, `current-price` to DexTools too, and both to x1.ninja,
asked first on X1.

Bitcoin's price, by its symbol in the repo's token list, from the first
service, in the order of priority for current values, that has one:

```bash
node bin/end-user/crypto-price-fetchers.js current-price bitcoin btc
```

HEX's fully diluted value on PulseChain, from the first service, in the
order of priority for current values, that has one:

```bash
node bin/end-user/crypto-price-fetchers.js current-fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

Wrapped XNT's price on X1, in its pool with USDC.X:

```bash
node bin/end-user/crypto-price-fetchers.js price x1 So11111111111111111111111111111111111111112 --pool CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR
```

HEX's fully diluted value on PulseChain, with the script's log, which
shows what DexTools answered, on stderr:

```bash
node bin/end-user/crypto-price-fetchers.js fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39 --verbose
```

A holding's sea creature size, from the holding as a fraction of the
token's fully diluted total, here 0.05%; it prints the size, such as
`🐬 Dabbing Dolphin`, with exit code 0:

```bash
node bin/end-user/crypto-price-fetchers.js sea-creature-size 0.0005
```

It prints the number, with exit code 0, or the script's message on stderr,
with exit code 1. A 0 is the script's answer when the service has no data
for the token or refused the request with a status below 500 other than
429, or, for `current-price` and `current-fdv`, when no service asked had
data, as it gives a cell; a refusal as one too many (429), a request that
got no answer, a service that failed, or an answer that cannot be read
gives the script's message, for `current-price` and `current-fdv` only
when no service gave a number, since each such service passes the call to
the next. A `price` or `fdv` run on X1
with no `--pool` is refused, with exit code 1, before anything is asked.

### getPriceOfAnyCryptoAtAnyTime.js

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js btc "2026-01-15 14:30:00"
```

This prints Bitcoin's average price in the period around 14:30 UTC on 15
January 2026: `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`
prints what `getCryptoPrice` would show in a cell.

#### Usage of getPriceOfAnyCryptoAtAnyTime.js

`--tz` names the time zone of the time, and `--mode` the price:
`average`, `high`, `low` or `close`. Left out, each is left to the script,
as a cell with no zone or mode leaves it: the script reads the time in
UTC, and gives the average. A time zone the
script does not know, or a time the calendar does not have, is refused,
naming `--tz` or the date, before a key is opened or anything is asked.
It sends the CoinGecko and CoinPaprika keys when they are saved.

Gridcoin's close at a time given in US Central time:

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js grc "2026-01-15 08:30:00" --tz CST --mode close
```

Monero's low, with the script's log on stderr, which shows the service
that answered:

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js xmr "2026-01-15 14:30:00" --mode low --verbose
```

It prints the number, with exit code 0, or the script's message on stderr,
with exit code 1.

### crypto-price-filler.js

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv
```

This writes Gridcoin's close at each row's time, read in UTC, to
`fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv`.

#### Usage of crypto-price-filler.js

`bin/end-user/crypto-price-filler.js` prices each row of a CSV file at the
time in its column of dates, written `yyyy-MM-dd HH:mm:ss` and read in
the time zone `--tz` names; without it, the settings' `TIME_ZONE`, UTC as
shipped. It writes the file again with three columns added:

- `$usd price`: the row's price, the close by default, as the settings'
  `PRICE_TARGET` is shipped. That is the close of the period that holds
  the row's time; from CoinGecko, its hourly price nearest the time, or,
  when its hourly prices are empty, its price at 00:00 UTC the next day,
  which ends the time's UTC day; for a token that trades in pools,
  Moralis's price at the block the chain had at the row's time; and, when
  MEXC must widen the period to find a trade, that period's average.
- `$usd amount`: the amount in the row's column of amounts, at that
  price.
- `grand total ($usd)`: the running total of `$usd amount`, down to the
  row.

Your files go in its folder's `input/`,
`fetch-from-any-exchange/crypto-price-filler/input/`, and it writes its
results in its folder's `output/`, by default `output.csv` in
`output/csv/`. The files hold your own data and the repo is public, so
git keeps nothing in those folders but the folders. The examples below
keep your files there.

The file `--input` names needs two columns, which its first line names:

- A column of dates: the first column whose name holds "date", in any
  letter case, and "UTC", in capitals, or else the first whose name holds
  "date".
- A column of amounts, the number of tokens in each row: the first column
  whose name holds "amount", in any letter case. The tool's own
  `$usd amount` is never taken for it.

A file that lacks either stops the run before a key is opened or a price
asked for, with a message that names each column it lacks and the columns
the file has. Every other column is kept as it is. The tool's settings
name the two columns, as `INPUT_COLUMNS` in its `config-example.json`; to
have it take columns of other names, set `INPUT_COLUMNS`, whole, in its
`config.json`.

`--token` must be one of the tokens its
[Canonical Token Names](#canonical-token-names) lists. A
row no service priced gets `Error` in `$usd price`: `--backfill-highest`
or `--backfill-lowest` fills it in the same run, or, afterwards,
`bin/end-user/backfill.js`, which fills it in the file the filler wrote, asking no
service ([backfill.js](#backfilljs-1)). With api keys
saved, a run opens them with the key store's password, from
`API_KEYS_PASSWORD` or asked for. It reads its own files from its
package's folder, and writes its default output there, so it runs from
any folder, and takes the paths `--input` and `--output` name from the
folder it runs in.
[Its README](fetch-from-any-exchange/crypto-price-filler/README.md)
covers its settings and the tokens it knows.

XTM's high at each row's time, the times read in US Central time, written
to `prices.csv` in its `output/csv/`, with each step logged:

```bash
node bin/end-user/crypto-price-filler.js --token=xtm --input=fetch-from-any-exchange/crypto-price-filler/input/input.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/prices.csv --mode=high --tz=America/Chicago --verbose
```

With no CoinPaprika key saved, it first asks whether to go on without
CoinPaprika's prices: y goes
on.

Gridcoin's close at each row's time, then, for each row no service
priced, the higher of the prices of the nearest priced rows before and
after it:

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --backfill-highest
```

`npm start -- <options>`, in `fetch-from-any-exchange/crypto-price-filler/`,
runs the same command line.

##### Canonical Token Names

The names `--token` takes are the keys of `tokens` in
[`supported-tokens.json`](fetch-from-any-exchange/crypto-price-filler/supported-tokens.json).
Each entry gives the token's name, its contract and chain when it has
one, and the ids its sources use.

### backfill.js

```bash
node bin/end-user/backfill.js --input=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest
```

This fills each price marked `Error` in the filler's `output.csv`, in
place, with the higher of the nearest priced rows' prices before and
after it.

#### Usage of backfill.js

`bin/end-user/backfill.js` fills the prices crypto-price-filler could not
give, in a file it wrote, asking no service: `--backfill-highest` takes
the higher of the two prices, and `--backfill-lowest` the lower.

The file `--input` names is one crypto-price-filler wrote, so it needs
that file's column of amounts
([Usage of crypto-price-filler.js](#usage-of-crypto-price-fillerjs)) and
the three columns the filler adds: `$usd price`, `$usd amount` and
`grand total ($usd)`. A file that lacks one stops the run, with a message
that names each column it lacks and the columns the file has, and is left
as it was.

The rows that hold no data, a "Total" row, a row with no date and the
rows after the last date, have a blank price, which backfill leaves as it
is, so they stay out of the grand total.

`budget.csv` written beside it with the lower price:

```bash
node bin/end-user/backfill.js --input=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/budget.csv --backfill-lowest
```

The same fill in place with the higher price, printing the files, the mode, the columns it reads and the rows it filled:

```bash
node bin/end-user/backfill.js --input=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest --verbose
```

### summ-price-filler.js

```bash
npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv
```

This prices the rows of `wallet.csv`, a csv file for Summ, writes them to
`wallet-priced.csv`, and prints a report.

#### Usage of summ-price-filler.js

`wallet.csv` is in crypto-price-filler's `input/`, and the run writes
`wallet-priced.csv`, with the header the file has, in its `output/csv/`.
`bin/end-user/summ-price-filler.js`, which `npm run summ-price-filler`
runs, prices each row of a type its settings name by its own token at the
row's `Timestamp (UTC)`, in USD.

- `--input` and `--output` are both required. The input is a csv file in
  Summ's import layout, under the header of the owner's template
  ([summ-csv's README](summ-csv/README.md#the-file-it-writes)); a header
  that is not Summ's stops the run with exit code 1.
- `--mode` names the price, `high`, `low` or `close`; left out, the
  settings' `priceTarget` decides, `close` as shipped.
- A row with a reference price in USD already is kept; `--overwrite`
  prices it again. A reference price in another currency, such as DAI, is
  turned into USD at the price `--mode` names, whatever the row's type.
- A file already at `--output` is written over only with `--replace`.
- A file that summ-csv would refuse stops the run before any price is
  asked, each problem named by its line in the input.

[The filler's README](fetch-from-any-exchange/crypto-price-filler/README.md#usage-of-summ-price-fillerjs)
covers its settings, and
[Prices for a File for Summ](docs/price-determination-rules.md#5-prices-for-a-file-for-summ-the-summ-price-filler)
says which price each row gets.

Each row's high, replacing a reference price already given in USD, and
the file the last run wrote:

```bash
npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv --mode high --overwrite --replace
```

### manage-api-keys.js

```bash
npm run api-keys
```

This lists each api key the settings name, saved or not, never showing
its characters, and asks for each one not saved.

#### Usage of manage-api-keys.js

`npm run api-keys` runs `bin/end-user/manage-api-keys.js`, the key
manager. The keys it lists are those the top `config-example.json`, or
the `config.json` beside it, names under `apiKeys`.

DexTools' saved key replaced, as after DexTools issues a new one:

```bash
npm run api-keys -- set dextools
```

A CoinGecko key saved in place of the one saved, a Demo key or a paid
plan's, which the manager tells apart by asking CoinGecko, and saves with
its type:

```bash
npm run api-keys -- set coingecko
```

Each order of priority, current values', then historical values', shown
numbered, and a new one saved, typed as those numbers, highest priority
first, or Enter alone to keep it:

```bash
npm run api-keys -- rank
```

Whether the password in `API_KEYS_PASSWORD` opens every saved key, by its
exit code, 0 when it does; run with no `API_KEYS_PASSWORD` set, it says so
and ends with exit code 1:

```bash
npm run api-keys -- check-password
```

### Run Programmatically

```bash
npm install crypto-price-fetchers
```

Each example below is a program of its own: save it in a file whose name
ends in `.mjs`, and run it with `node`.

#### Prices From a Pool, With No Key

```js
import {
  fetchCandles,
  geckoTerminalSettings,
  poolsByLiquidity,
  priceAt,
  tokenPools,
} from "crypto-price-fetchers/dex-prices/geckoterminal";

const network = "pulsechain";
const token = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39"; // HEX
const settings = geckoTerminalSettings();
const [pool] = poolsByLiquidity(
  await tokenPools({ network, token }, settings),
  5,
);
const day = 24 * 60 * 60;
const weekAgo = Math.floor(Date.now() / 1000) - 7 * day;
const { candles } = await fetchCandles(
  { network, pool: pool.address, timeframe: "hour", token },
  weekAgo - day,
  weekAgo,
  settings,
);
console.log(
  `HEX a week ago, in ${pool.name}: ${priceAt(candles, weekAgo, day)} USD`,
);
```

#### Prices With an Api Key

The program is in the project's top folder, whose `config-example.json`
names the services under `apiKeys`; the key manager saves the keys
([`api-key-store/README.md`](api-key-store/README.md)).

```js
import { fileURLToPath } from "node:url";
import { unlockProjectKeys } from "crypto-price-fetchers/api-key-store";
import {
  currentUsdPrice,
  dexToolsSettings,
} from "crypto-price-fetchers/dex-prices/dextools";
import {
  blockAt,
  moralisSettings,
  priceAtBlock,
} from "crypto-price-fetchers/dex-prices/moralis";

const keys = await unlockProjectKeys({
  projectTop: fileURLToPath(new URL(".", import.meta.url)),
  services: ["dextools", "moralis"],
});
const token = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39"; // HEX
const now = await currentUsdPrice(
  { chain: "pulse", token },
  keys.dextools,
  dexToolsSettings(),
);
const moralis = moralisSettings();
const dayAgo = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
const block = await blockAt(
  { chain: "0x171", seconds: dayAgo },
  keys.moralis,
  moralis,
);
const then = await priceAtBlock(
  { chain: "0x171", token, block },
  keys.moralis,
  moralis,
);
console.log(`HEX now: ${now} USD; a day ago: ${then} USD`);
```

#### Summ CSV Files

`advanced-template-reference.csv` is your copy of Summ's template
([`summ-csv/README.md`](summ-csv/README.md)).

```js
import { decimalFromRaw, writeSummCsv } from "crypto-price-fetchers/summ-csv";

const { rowCount, outPath } = writeSummCsv({
  rows: [
    {
      timestamp: 1773574685,
      type: "income",
      baseCurrency: "HEX",
      baseAmount: { raw: 8355037234293n, decimals: 8 },
      from: "0x2222222222222222222222222222222222222222",
      to: "0xabCDeF0123456789AbcdEf0123456789aBCDEF01",
      blockchain: "pulsechain",
      id: `0x${"ab".repeat(32)}`,
      description: "Fees collected from a 9mm V3 position",
      contractAddress: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
    },
  ],
  templatePath: "advanced-template-reference.csv",
  outPath: "fees.csv",
});
console.log(`${rowCount} row in ${outPath}`);
console.log(decimalFromRaw(8355037234293n, 8)); // 83550.37234293
```

#### A Google Apps Script in Node

`Code.gs` is a Sheets script of your own, run unchanged.

```js
import { openAppsScript } from "crypto-price-fetchers/apps-script-runner";

const script = await openAppsScript("Code.gs");
console.log(await script.call("myFunction", "an argument"));
await script.close();
```

#### Settings Files

`config.json`, when it is there, is laid over `config-example.json`.

```js
import { readLaidSettings } from "crypto-price-fetchers/lib/settings-file";
import { KINDS } from "crypto-price-fetchers/lib/settings-schema";

const settings = readLaidSettings({
  shippedFile: "config-example.json",
  ownFile: "config.json",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: { rpc_url: KINDS.url, concurrency: KINDS.wholeAbove0 },
  },
});
console.log(settings);
```

#### Command Lines

It also takes commander, which `npm install commander` installs.

```js
import fs from "node:fs";
import { Command } from "commander";
import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";
import { fileToReadArgument } from "crypto-price-fetchers/lib/file-to-read";
import { fileToWriteArgument } from "crypto-price-fetchers/lib/file-to-write";
import { messageOf } from "crypto-price-fetchers/lib/message-of";

endQuietlyWhenOutputCloses();
await new Command("count-lines")
  .requiredOption("--text <file>", "the file to read", fileToReadArgument)
  .requiredOption(
    "--out <file>",
    "the file to write its line count to",
    fileToWriteArgument,
  )
  .action(({ text, out }) => {
    try {
      const lines = fs.readFileSync(text, "utf8").split("\n").length;
      fs.writeFileSync(out, `${lines}\n`);
    } catch (error) {
      console.error(`Error: ${messageOf(error)}`);
      process.exitCode = 1;
    }
  })
  .parseAsync(process.argv);
```

#### Lint Rules

In `eslint.config.js`:

```js
import noOrDefault from "crypto-price-fetchers/eslint-rules/no-or-default";
import noSecretLogging from "crypto-price-fetchers/eslint-rules/no-secret-logging";

export default [
  {
    files: ["**/*.js", "**/*.mjs"],
    plugins: {
      local: {
        rules: {
          "no-or-default": noOrDefault,
          "no-secret-logging": noSecretLogging,
        },
      },
    },
    rules: {
      "local/no-or-default": "error",
      "local/no-secret-logging": "error",
    },
  },
];
```

#### Test Helpers

A test file in the project's `test/` folder, which `node --test` runs:

```js
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  helpOf,
  helpProblems,
} from "crypto-price-fetchers/lib/command-line-help";
import {
  configExampleProblems,
  localReferencesMissing,
} from "crypto-price-fetchers/lib/repo-checks";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "crypto-price-fetchers/lib/stand-in-settings";

const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

describe("the repo", () => {
  it("answers --help with its options, examples and exit codes", () => {
    const tool = {
      file: "bin/my-tool.js",
      command: [],
      env: {
        NODE_OPTIONS: `--import=${STAND_IN_SETTINGS_PRELOAD}`,
        ...standInSettings({ [path.join(REPO_TOP, "config.json")]: "{}" }),
      },
    };
    assert.deepEqual(helpProblems(helpOf(REPO_TOP, tool, "--help")), []);
  });

  it("links only to files and headings it keeps, and commits no config.json", () => {
    assert.deepEqual(localReferencesMissing(REPO_TOP), []);
    assert.deepEqual(configExampleProblems(REPO_TOP), []);
  });
});
```

---

## Configure

The tools run as they come; a settings file changes how one runs. Each
file is JSON, checked against its JSON Schema before the tool takes
any setting: a key the tool does not read, or a value of the wrong kind,
stops the run, with every problem listed, one line each; the top
settings files alone may hold other keys, which the key store passes
over. No commit holds a `config.json`: each is yours, and git ignores it.

| File | Read by | Holds |
| ---- | ------- | ----- |
| `config.json`, at the repo's top, which git ignores | the key store and the build | `apiKeys`, the services whose keys the project keeps, and `priceServices`, each job's price services, for current and historical values, in the order the programs follow until you rank them, each in place of the one in the top `config-example.json` |
| `crypto-price-fetchers/config.json`, which git ignores | `bin/end-user/crypto-price-fetchers.js` and the build | `DEXTOOLS_CONFIG`, with `CACHE_SECONDS`, how long a price above 0 is kept, from 1 to 21600 seconds, and `LOCK_WAIT_MS`, how long a call waits for the script's lock, from 0 to 20000 milliseconds |
| `fetch-from-any-exchange/config.json`, which git ignores | `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js` and the build | fields of the any-time script's `CONFIG`, such as `QUOTE_CURRENCY`, `USDT` or `USDC`, the stablecoin of the MEXC pairs it asks |
| `fetch-from-any-exchange/crypto-price-filler/config.json`, which git ignores | crypto-price-filler | the settings that differ from its committed `config-example.json`, the defaults of `--output`, `--mode` and `--tz` among them: `OUTPUT_FILE`, a path read from the filler's folder, `PRICE_TARGET` and `TIME_ZONE` |
| `fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config.json`, which git ignores | the Summ price filler | the settings that differ from its committed `config-example.json`: `pricedTypes`, the types of rows it prices, and `priceTarget`, the `--mode` when none is typed |
| `fetch-from-any-exchange/crypto-price-filler/supported-tokens.json` | crypto-price-filler, the Summ price filler, `bin/end-user/crypto-price-fetchers.js` and the build | the tokens crypto-price-filler's `--token` takes, the Summ price filler prices, and `getTokenCurrentPrice` and `getTokenCurrentFDV` take by symbol, each with its ids at CoinGecko and CoinPaprika and its symbol at MEXC and, for a token that trades in pools, its contract and its chain's ids at GeckoTerminal and Moralis |
| `summ-csv/settings.json` | the Summ CSV writer and the Summ price filler | each chain's facts: its own coin, the style of its hashes and addresses, and, for the Summ price filler, its id at GeckoTerminal and the tokens that price a reference price's currencies |

Beside each `config.json` is a `config-example.json`, which git keeps,
holding the same settings with their default values. Each program reads
its example as its shipped defaults, and each setting in its
`config.json` takes the place of the same one there, so that file needs
only the settings you change. Without one, the program runs on its
example's defaults. To change a setting, copy the example to
`config.json` in the same folder and edit the copy. The runner, which runs the Sheets scripts
under Node, keeps its own shipped defaults in
`apps-script-runner/config-example.json`: the time a script's request
may take, and how long its cache keeps a value a script puts in it with
no time of its own. The build writes the two
Node versions' settings, the shipped defaults with `config.json` laid over
them, into the Sheets file, with the token list, so a spreadsheet runs on the settings the Node
versions run on. The header of
each script describes its settings, and
[Settings Files](docs/architecture.md#settings-files) explains the
schemas.

---

## Test

### Lint

The lint runs ESLint, markdownlint, Prettier's check, actionlint, zizmor and knip
([Lint](docs/engineering.md#lint)). From the repo's top folder, after
install step 1:

```bash
npm run lint
```

### The Tests on Node

From the repo's top folder:

```bash
npm test              # the top folder's tests, on Node's test runner
npm run test:filler   # crypto-price-filler's tests
npm run check         # the whole gate, as CI runs it
```

The gate runs the lint, these tests and the security audits, and must
pass before every commit and push. These tests ask no outside service,
but one: the scripts' web requests go to stand-ins on the computer. The
one, where LXD can run a container on Linux, installs the package in a
fresh Ubuntu and runs the gate there
([Tests](docs/engineering.md#tests)). The file the
build gives also holds a test that runs only in Apps Script, by hand,
and asks the real services, the next one;
[How the Sheets scripts are tested](docs/engineering.md#how-the-sheets-scripts-gs-are-tested)
sets the two kinds apart, and says what the Apps Script test checks.

### The Sheets Test, in Apps Script

The file the build gives holds `test`, the one test to run in Apps
Script. It touches each of the repo's own parts of the file once, against the real services
and the spreadsheet, and changes neither: a price now and an FDV, from
the ranked services and from DexTools; a price on X1; a past price, and
its messages for a coin no source knows and for a time to come;
`getSeaCreatureSize`; `useBestPrice`; the saved settings; the Settings
dialog's page; the triggers; and the menu's search for price cells. In a
spreadsheet whose project holds that file:

1. Open Extensions > Apps Script, and open the script file
   `crypto-price-fetchers`.
2. In the list of functions at the top, choose `test`, and click Run.
3. Read the execution log below the code. It gives each check's verdict,
   PASS, FAIL or NOT CHECKED, and what its call gave; then a summary,
   such as `Summary: 14 passed, 0 failed, 0 not checked, of 14`; and last
   `Overall: ALL PASSED`, `SOME FAILED`, or `NONE FAILED, SOME NOT
   CHECKED: run test again later`.

A check is not checked when its call gets the busy message or the daily
quota's, as when Apps Script refuses its requests: the services gave it
no answer. Run `test` again later to check it. The check of the triggers
fails until a menu item has made them, once the script is approved.

### Optional: the Clipboard Tool, by Hand

The tests never run a real clipboard tool: the build's tests hand its
copy to a stand-in, and the tests of the copy itself hand it a stand-in
for Node's spawn or, in one, Node itself as the tool. Whether the build
reaches your desktop's clipboard is checked by hand, on a desktop with
the tool installed ([step 2](#2-optional-operating-system-programs)):

1. Run `npm run build apps-script` and answer its questions. It says
   "The script, N lines, is on your clipboard."
2. Paste into a text editor: the script's text appears. Back in the
   terminal, press Enter: it says "The clipboard is cleared."
3. On Linux with xclip or xsel installed, run it again with a display
   that does not exist: `DISPLAY=:99 WAYLAND_DISPLAY= npm run build
   apps-script`. With `WAYLAND_DISPLAY` empty, the build uses xclip or
   xsel; the tool cannot open the display, and the build stops with
   "xclip exited with code N", or the same words with xsel's name and
   exit code, with exit code 1 and no stack trace. Skip this step where
   wl-copy is the only tool, as on a Wayland desktop with only
   wl-clipboard installed: the build would find no tool, and offer to
   install xclip.

---

## Private Key Security

No tool here holds a wallet's private key or seed phrase: the tools read
prices and write files.

The api keys are kept in `api-keys.json`, which git ignores, each
encrypted by AES-256-GCM with a key made from your password by
PBKDF2-SHA512 at 600,000 rounds. The password
is kept nowhere on disk, and each tool holds the keys only in memory, for
one run. No tool prints a key's characters.

The one copy of the keys outside that file is the one the build sets in
the Sheets file, in the clear.
It goes to the clipboard, which the build clears once you press Enter,
or, with no clipboard tool, to `dist/apps-script/`, readable by you
alone. Never commit or share that file, and delete it once it is pasted.

**A lost password cannot be recovered**, and the keys saved with it cannot
be opened: delete `api-keys.json` and save each key again with
`npm run api-keys`, under a new password.

---

## Development

### Node Versions of the Sheets Scripts

A Node version lets a Node program or the command line call a Sheets
function, and get what its cell would show. It runs the Sheets script
itself. The runner in `apps-script-runner/` loads the `.gs` file under
Node, and supplies the Apps Script services the script calls: web
requests, cache, lock, script properties, sleep, date formatting and logs;
it also hands the script the libraries the build compiles into the sheet's
file, such as the current-price script's address checks,
`lib/address-styles.js`. It runs the script in a worker thread, a second thread of JavaScript that
Node runs beside the main one, so the script can wait for each web
request as it does in Apps Script ([why](docs/architecture.md#the-runner)).

What differs from the sheet:

- It runs on your computer.
  `getCryptoPrice` keeps to the 25 seconds its script allows a call, as
  in a cell, and shows the busy message when no source gave a price and a
  request got no answer, as in a cell.
- The api keys come from the repo's encrypted key file
  ([The Api Keys](#3-the-api-keys)), not from the script; so, for the
  current-price script, does the order of priority for current values,
  and the token list comes from `supported-tokens.json`. Each Node
  version sets them in the script's config as it opens the script, as the
  build step sets them in the file it gives for the sheet.
- The cache lasts while the script is open: for the command line, one run.
- The sheet's menu is not there.

Each Node version reads its shipped defaults, the `config-example.json`
in its tool's folder, with the `config.json` beside it laid over them when
it is there: `crypto-price-fetchers/` for
`bin/end-user/crypto-price-fetchers.js` and `fetch-from-any-exchange/` for
`bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`. It sets those values in
the script's config objects, as the build sets them for the sheet
([Configure](#configure)). The files may set only the fields its Node
version's `CONFIG_SCHEMAS` names: those the script reads each time it is
called, each of its kind of value, which leaves out the api keys. The
shipped defaults must set every one of them.

#### From Node

A Node program imports a Node version, opens it once, and calls its
functions:

```js
import { openCentralizedExchangePrices } from './bin/end-user/getPriceOfAnyCryptoAtAnyTime.js';

const prices = await openCentralizedExchangePrices();
const high = await prices.getCryptoPrice('xtm', '2026-01-15 14:30:00', 'CST', 'high');
await prices.close();
```

The functions take the Sheets arguments and return what the cell would show.
`openCentralizedExchangePrices({ apiKeys: { coingecko, coingeckoKeyType, coinpaprika } })`
sends the keys given, the CoinGecko key to the api its type, `"demo"` or
`"paid"`, takes, such as those `unlockProjectKeys` (`api-key-store/`)
opens. `openCentralizedExchangeSources` opens the script's three price
sources instead, each taking an id, a time in UTC milliseconds and a
target, as crypto-price-filler asks them.
`openCryptoPriceFetchers({ apiKeys })`, of
`bin/end-user/crypto-price-fetchers.js`, opens the current-price script
the same way, with its functions `dexToolsGetTokenPrice`,
`dexToolsGetTokenFDV`, `getTokenCurrentPrice`, `getTokenCurrentFDV` and
`getSeaCreatureSize`; `apiKeys` holds the keys, `dextools`, `x1ninja`,
`coingecko` with `coingeckoKeyType`, `moralis` and `coinpaprika`, and
`currentPriority`, the order of priority for current values, as
`unlockProjectKeys` opens them.

### Tokens That Trade in Pools

A token that trades in a blockchain's pools, such as HEX on PulseChain, is
priced by the services that read those pools:
Moralis, which gives the price at the block the chain had at the
time, when a Moralis key is saved; and GeckoTerminal, from the candles of
the token's pools: of the first pools GeckoTerminal lists for the token,
each that holds it, deepest first, until one has the candle of the time. With no CoinGecko key saved, or a Demo
key, GeckoTerminal's own api is asked for the last 180 days; with the key
of one of CoinGecko's paid plans saved, the candles come through
CoinGecko's Pro api, for which the client sets no 180-day edge. Their clients are in `dex-prices/`, with the
one loop that sends a request again when a service refuses it as one too
many, which every client shares.

crypto-price-filler prices such a token with these, and with the any-time script's three sources, MEXC, CoinGecko and
CoinPaprika, in the order
[The Order of the Filler's Sources](docs/price-determination-rules.md#the-order-of-the-fillers-sources)
gives.
Other repos install this one to use the clients, as
`crypto-price-fetchers/dex-prices/geckoterminal`,
`crypto-price-fetchers/dex-prices/moralis`,
`crypto-price-fetchers/dex-prices/dextools` and
`crypto-price-fetchers/dex-prices/web-request`, alongside the runner, as
`crypto-price-fetchers/apps-script-runner`, and the key store, as
`crypto-price-fetchers/api-key-store`.

### Projects That Install This One

The owner's projects install this repo from npm, and
[Projects That Use This One](docs/architecture.md#projects-that-use-this-one)
names each, with what it uses. Each project's lockfile keeps the version
npm installed when the lockfile was made, which `npm ci` installs, and
`npm install crypto-price-fetchers@latest` moves it to the newest;
[Which version they install](docs/architecture.md#which-version-they-install)
explains how.

### Architecture and Engineering References

The `docs/` folder holds seven references:

- [`docs/architecture.md`](docs/architecture.md): how the parts fit.
- [`docs/price-determination-rules.md`](docs/price-determination-rules.md):
  how each tool decides which price to give, and when it gives none.
- [`docs/claude/CLAUDE-DOC-AUDIT.md`](docs/claude/CLAUDE-DOC-AUDIT.md):
  the documentation audit every doc and JSDoc block passes, in full.
- [`docs/engineering.md`](docs/engineering.md): the files, the gates, the
  tests and CI: the checks GitHub runs, through its GitHub Actions
  service, on each pull request and each push to `main`.
- [`docs/project-commands.md`](docs/project-commands.md): every command,
  with its flags and an example.
- [`docs/dev-tools.md`](docs/dev-tools.md): how to run the developer's
  tools in `util/dev-tools/`, and read what they print.
- [`docs/glossary.md`](docs/glossary.md): the tools and terms the docs
  name without introducing them.

---

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) for
the full text.

---

## Road Map

The repo lists no planned work yet;
[`CLAUDE.md`](CLAUDE.md#known-bugs) lists the bugs known.

---

## Donations

The owner takes donations for his projects at the address in
[LP Ranger's Donations](https://github.com/nottoseethesun/lp-ranger#donations).

---

## Contributing

Bug reports and ideas for new features and improvements are welcome, in
the [Issues](https://github.com/nottoseethesun/crypto-price-fetchers/issues)
tab. A bug report is most useful with the command or the cell's formula
you ran, and what it gave. A change must pass `npm run check`
([The Tests on Node](#the-tests-on-node)).

---

## More

The owner's other projects:

- GitHub: <https://github.com/nottoseethesun?tab=repositories>
- GitLab: <https://gitlab.com/users/nottotouchtheearth/projects>
