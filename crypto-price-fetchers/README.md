# Fetch a Crypto Token's Price Now

## Overview

**USE AT YOUR OWN RISK: SEE LICENSE FILE IN PARENT DIRECTORY.**

This folder holds the tool that gives a crypto token's price in USD now,
and its fully diluted value (FDV): its price times its total supply. Two
of its functions ask DexTools, for chains such as PulseChain, Ethereum
and Solana, and x1.ninja for X1. Two more ask the price services in the
order of priority for current values, which `npm run api-keys -- rank`,
or `crypto-price-fetchers-api-keys rank` installed from npm,
saves: DexTools, DEX Screener, CoinGecko, Moralis and CoinPaprika, as
shipped, and x1.ninja first for X1, when the cell names a pool. They take a token's address, or the
symbol of a token in the repo's token list,
[`supported-tokens.json`](../fetch-from-any-exchange/crypto-price-filler/supported-tokens.json),
such as `btc` for a coin with no address.

## Table of Contents

- [Overview](#overview)
- [Tools](#tools)
  - [1. Google Apps Script (`crypto-price-fetchers.gs`)](#1-google-apps-script-crypto-price-fetchersgs)
  - [2. Node version of the Apps Script (`bin/end-user/crypto-price-fetchers.js`)](#2-node-version-of-the-apps-script-binend-usercrypto-price-fetchersjs)
- [Install in Google Sheets](#install-in-google-sheets)
- [Run](#run)
  - [crypto-price-fetchers.gs](#crypto-price-fetchersgs)
    - [Usage of crypto-price-fetchers.gs](#usage-of-crypto-price-fetchersgs)
      - [A Price Now From the Ranked Services: getTokenCurrentPrice and getTokenCurrentFDV](#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)
      - [A Past Price: getCryptoPrice](#a-past-price-getcryptoprice)
      - [The Menu](#the-menu)
      - [Best Price](#best-price)
      - [Sea Creature Size](#sea-creature-size)
      - [DEX Screener's Functions](#dex-screeners-functions)
      - [Building the File Again](#building-the-file-again)
      - [Other](#other)
  - [crypto-price-fetchers.js](#crypto-price-fetchersjs)
    - [Usage of crypto-price-fetchers.js](#usage-of-crypto-price-fetchersjs)

## Tools

The tool runs in Google Sheets, as Apps Script, and on Node (the repo's
[glossary](../docs/glossary.md) introduces each):

| Tool | Use |
| ---- | --- |
| **The Sheets script**, `src/crypto-price-fetchers.gs` and `src/crypto-price-fetchers-current.gs`, in this folder | A price, or a fully diluted value, in a spreadsheet's cell |
| **The Sheets script's Node version**, `bin/end-user/crypto-price-fetchers.js`, at the repo's top | One price, or one fully diluted value, from the command line or a Node program |

### 1. Google Apps Script (`crypto-price-fetchers.gs`)

[`src/crypto-price-fetchers-current.gs`](src/crypto-price-fetchers-current.gs)
gives a spreadsheet `=getTokenCurrentPrice()`, a token's price, and
`=getTokenCurrentFDV()`, its fully diluted value, which ask the services
in the order of priority for current values.
[`src/crypto-price-fetchers.gs`](src/crypto-price-fetchers.gs) gives
`=getSeaCreatureSize()`, the sea creature size of a holding, and the older
`=dexToolsGetTokenPrice()` and `=dexToolsGetTokenFDV()`, which ask
DexTools, or x1.ninja on X1. The help section of `crypto-price-fetchers.gs`'s
header, which the spreadsheet shows under Crypto Price Fetchers > User
Manual, says how to call each.

The repo's build step, `npm run build apps-script`, puts the script, with the repo's other Sheets scripts and the Crypto Price Fetchers
menu, in one file to paste into a spreadsheet, with the keys saved in the
repo that the script sends, DexTools', x1.ninja's, CoinGecko's, Moralis's
and CoinPaprika's, the order of priority for current values and the token
list set at its end, and with the address checks of the repo's
`lib/address-styles.js`, which use the modules of ethers 5 and
`@solana/addresses`, compiled in: see
[Install in Google Sheets](#install-in-google-sheets), below.

### 2. Node version of the Apps Script (`bin/end-user/crypto-price-fetchers.js`)

The repo's `bin/end-user/crypto-price-fetchers.js` runs the script's two
files, in this folder, themselves, unchanged, under
Node, so it answers as the spreadsheet's functions do, from a Node program
or the command line, run from the repo's top folder ([Run](#run)). It sends DexTools' key, or x1.ninja's for X1, and, for
`current-price` and `current-fdv`, CoinGecko's, Moralis's and
CoinPaprika's too, saved, encrypted, in the
repo's key file ([The Api Keys](../README.md#3-the-api-keys)), opened with
its password, from `API_KEYS_PASSWORD` or asked for, with the order of
priority for current values and the token list. Its settings are the
fields of the script's `DEXTOOLS_CONFIG` it reads each time it is called:
`CACHE_SECONDS`, how long a price above 0 is kept, and `LOCK_WAIT_MS`, how
long a call waits for the script's lock, at most 20000 milliseconds. Their
shipped defaults are in `config-example.json`, in this folder, which git
keeps. Your `config.json`, at `crypto-price-fetchers/` in the folder of
your own files ([Configure](../README.md#configure)), may set any of them in
place of its default; without it, the Node version runs on the shipped
defaults. The rest is in the repo's README, under
[crypto-price-fetchers.js](../README.md#crypto-price-fetchersjs-1).

## Install in Google Sheets

These steps install the Google Sheets version of the tools. Technically it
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
`fetch-from-any-exchange/config-example.json`, with your `config.json` at
the same path in the folder of your own files laid over each. It checks them as that Node version does: it
stops, listing every problem, when a file sets a field the script does not
take or a value of the wrong kind, or the shipped defaults leave a field
out ([Configure](../README.md#configure)).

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
    [Migration to the Current-Price Functions](../util/migration/README.md) says
    what it renames and what it leaves, and how to go back.

The menu's User Manual item says how to use each function, and its Help
item answers common questions.

The build copies the finished file to your clipboard, ready to paste.
It uses your desktop's own clipboard tool. On Linux, that is wl-copy,
xclip or xsel. On macOS, it is pbcopy, and on Windows, clip. A Linux
desktop may have none of these tools installed. If it has Homebrew or
apt, the build offers to install one. That is the install
`npm run os-dependencies` runs ([step 2 of the repo's Install](../README.md#2-optional-operating-system-programs)).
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

## Run

The Sheets script runs in a cell, once the build's file is pasted into a
spreadsheet ([Install in Google Sheets](#install-in-google-sheets));
its Node version runs from the repo's top folder. Each sub-section below
covers one: first an example of how to run it, then what it does, and,
under its Usage, more examples.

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

Bitcoin's fully diluted value, by its symbol in the token list:

```text
=getTokenCurrentFDV("bitcoin", "btc")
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
[A Price Now From the Ranked Services](#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)
and
[A Price Now](#a-price-now-dextoolsgettokenprice-and-dextoolsgettokenfdv),
below, describe every argument, and what a cell shows when it gives no
price.

##### A Price Now From the Ranked Services: getTokenCurrentPrice and getTokenCurrentFDV

`getTokenCurrentPrice(chain, token, [pool], [seconds])` gives a token's
price in USD now, and `getTokenCurrentFDV(chain, token, [pool], [seconds])`
its fully diluted value (FDV): its price times its total supply. They ask
the price services in the order of priority for current values
([The Api Keys](../README.md#3-the-api-keys)), and give the first number above 0 a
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
  written ([Configure](../README.md#configure)).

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
[What a Price-Now Cell Shows](../docs/price-determination-rules.md#what-a-price-now-cell-shows)
says when each comes.

To switch a sheet's cells from the older DexTools functions
([Other](#other)) to these,
[`util/migration/`](../util/migration/README.md) holds a script that renames
the calls in every formula, keeping their arguments; step 10 of
[Install in Google Sheets](#install-in-google-sheets) says how to run
it.

##### A Past Price: getCryptoPrice

`getCryptoPrice(token, dateStr, tz, mode)` gives a coin's price in USD at
a past time (aka, a historical price), from MEXC, CoinGecko and CoinPaprika, in the order
[The Order of the Sheet's Sources](../docs/price-determination-rules.md#the-order-of-the-sheets-sources)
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
[Screenshot](../README.md#screenshot):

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
and pasted again ([The Api Keys](../README.md#3-the-api-keys)). The file, built with the key store's password, from `API_KEYS_PASSWORD` or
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
[Install in Google Sheets](#install-in-google-sheets) switches a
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

```bash
node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

This prints HEX's price on PulseChain, from the first price service that
has it. Installed from npm, the command `crypto-price-fetchers`, typed
in any folder, does the same and takes the same commands and flags as
every example below
([Run](../README.md#run)):

```bash
crypto-price-fetchers current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

#### Usage of crypto-price-fetchers.js

Wrapped XNT's price on X1, in its pool with USDC.X, which X1 needs:

```bash
node bin/end-user/crypto-price-fetchers.js price x1 So11111111111111111111111111111111111111112 --pool CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR
```

HEX's fully diluted value on PulseChain, with the script's log, which
shows what DexTools answered, on stderr:

```bash
node bin/end-user/crypto-price-fetchers.js fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39 --verbose
```

HEX's price on PulseChain, from the first service, in the order of
priority for current values, that has one:

```bash
node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

Bitcoin's price, by its symbol in the token list, from CoinGecko or
CoinPaprika, which price a symbol by its id:

```bash
node bin/end-user/crypto-price-fetchers.js current-price bitcoin btc
```

HEX's fully diluted value on PulseChain, from the first service that has
one:

```bash
node bin/end-user/crypto-price-fetchers.js current-fdv pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

`node bin/end-user/crypto-price-fetchers.js --help` lists its options,
with examples and its exit codes.
