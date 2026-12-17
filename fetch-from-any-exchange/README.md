# Fetch Crypto Price from Any Exchange

## Overview

**USE AT YOUR OWN RISK: SEE LICENSE FILE IN PARENT DIRECTORY.**

This directory contains utilities for fetching historical
cryptocurrency prices in USD. They are built for tokens that trade
on centralized exchanges (CEXs), such as Bitcoin (BTC), Monero (XMR)
and Tari (XTM), and crypto-price-filler, the tool here that fills a CSV's price columns on Node, prices tokens that trade in a blockchain's pools as well.

**Historical prices for a whole file.** crypto-price-filler prices every
row of a CSV file at the row's own time, such as a year of a miner's
payouts or of a wallet's transactions, and writes the rows again with
each one's price in USD and its amount at that price, for the tokens its
list of supported tokens names ([crypto-price-filler.js](#crypto-price-fillerjs)).

A token that trades only on centralized exchanges has no pool, so its
price has to come from an exchange's API, or from a service that gathers the exchanges' prices: those of MEXC,
CoinGecko and CoinPaprika. A token that trades in pools, such as HEX on
PulseChain, is priced from the pools: crypto-price-filler asks Moralis
and GeckoTerminal for it too. Each tool's order of sources is in
[The Order of the Sheet's Sources](../docs/price-determination-rules.md#the-order-of-the-sheets-sources)
and [The Order of the Filler's Sources](../docs/price-determination-rules.md#the-order-of-the-fillers-sources).

## Tools

This directory contains two tools for different uses; the first has a
Node version, in `bin/end-user/` at the repo's top. The first runs in Google Sheets, as Apps Script (the repo's
[glossary](../docs/glossary.md) introduces both):

| Tool | Use |
| ---- | --- |
| **The Sheets script**, `src/getPriceOfAnyCryptoAtAnyTime.gs`, in this folder | A price in a spreadsheet's cell |
| **crypto-price-filler**, `crypto-price-filler/`, started by `bin/end-user/crypto-price-filler.js` at the repo's top | Every row of a CSV file, in one run |
| **The Sheets script's Node version**, `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`, at the repo's top | One price, from the command line or a Node program; a call keeps to the 25 seconds the script allows a cell |

---

### 1. Google Apps Script (`getPriceOfAnyCryptoAtAnyTime.gs`)

A custom `=getCryptoPrice()` function for Google Sheets, which gives
the average of the high and the low, by default, or the high, the low or
the close, of the period around a time. It asks MEXC, CoinGecko and CoinPaprika for the price, in the order
[The Order of the Sheet's Sources](../docs/price-determination-rules.md#the-order-of-the-sheets-sources)
gives. It caches
each price, and a lack of one for a shorter time, and its lock makes the calls of many cells take turns.

The script is in three files, in this folder's `src/`, which work as
one:

- [`getPriceOfAnyCryptoAtAnyTime.gs`](src/getPriceOfAnyCryptoAtAnyTime.gs):
  `=getCryptoPrice()`, its settings and the cache.
- [`getPriceOfAnyCryptoAtAnyTime-requests.gs`](src/getPriceOfAnyCryptoAtAnyTime-requests.gs):
  the requests the price sources send, each sent again after a refusal as
  one too many, within the time a call may use, and what a cell shows
  when a request is cut short, or refused with Apps Script's error for its
  daily quota of requests.
- [`getPriceOfAnyCryptoAtAnyTime-sources.gs`](src/getPriceOfAnyCryptoAtAnyTime-sources.gs):
  the price sources.

The repo's build step, `npm run build apps-script`, puts the three files, with the repo's other Sheets scripts and the Crypto Price
Fetchers menu, which runs a spreadsheet's price cells again, in one file
to paste into a spreadsheet, with the CoinGecko and
CoinPaprika keys saved in the repo set at its end: see
[Install in Google Sheets](../crypto-price-fetchers/README.md#install-in-google-sheets) in the
README of `crypto-price-fetchers/`. Without saved keys, the script asks both services without
a key. The menu's Refresh & freeze historical prices item runs a tab's
`getCryptoPrice` cells again and keeps each price as a number.

The help section of the header of
[`getPriceOfAnyCryptoAtAnyTime.gs`](src/getPriceOfAnyCryptoAtAnyTime.gs),
which the spreadsheet shows under Crypto Price Fetchers > User Manual, says how
to call the function; the rest of the header covers its settings and
data sources.

---

### 2. Node.js CLI (`crypto-price-filler/`)

A command-line tool for batch processing CSV files with thousands of
timestamps. For a token that trades in pools, it asks Moralis and
GeckoTerminal; for every token, it asks those of MEXC, CoinGecko and CoinPaprika that its list of supported tokens names an id for, in the order
[The Order of the Filler's Sources](../docs/price-determination-rules.md#the-order-of-the-fillers-sources)
gives, the last three through the Apps Script's own price sources, run unchanged
under Node, so the sheet and the tool take a price from the same sources,
and neither from a period before it is over: MEXC's candle of the minute
that holds the time, or of the larger period MEXC is asked for when
nothing traded in that minute, CoinGecko's 24 hours around the time, or
CoinPaprika's UTC day. GeckoTerminal's candle of a minute or an hour gives
the tool no price before it is over either. Where a cell then says when
to ask again, the tool writes `Error` in the row's price, unless a later
source gives a final one.

The repo's `bin/end-user/crypto-price-filler.js` starts it. For detailed
documentation, see the file header in
[`crypto-price-filler/index.js`](./crypto-price-filler/index.js)
and
[`crypto-price-filler/README.md`](./crypto-price-filler/README.md).
It sends the CoinGecko, CoinPaprika and Moralis keys saved, encrypted, in
your key file: see [The api keys](../README.md#3-the-api-keys) in
the repo's README.

---

### 3. Node version of the Apps Script (`bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`)

The repo's `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js` runs
`src/getPriceOfAnyCryptoAtAnyTime.gs`, in this folder, itself,
unchanged, under Node, so it answers as `=getCryptoPrice()` does, from a Node program or the
command line, run from the repo's top folder ([Run](#run)). It sends the CoinGecko and CoinPaprika keys saved, encrypted, in your
key file ([The api keys](../README.md#3-the-api-keys)), opened with
its password, from `API_KEYS_PASSWORD` or asked for. Its settings are
fields of the script's `CONFIG`. Their shipped defaults are in
`config-example.json`, in this folder, which git keeps. Your `config.json`,
at `fetch-from-any-exchange/` in the folder of your own files
([Configure](../README.md#configure)), may set any of them in place of its default;
without it, the Node version runs on the shipped defaults. The rest is in the
[repo's README](../README.md#node-versions-of-the-sheets-scripts), and the
file header in
[`getPriceOfAnyCryptoAtAnyTime.js`](../bin/end-user/getPriceOfAnyCryptoAtAnyTime.js)
says what differs from the sheet.

---

## Run

The Sheets script runs in a cell, once the build's file is pasted into a
spreadsheet ([Install in Google Sheets](../crypto-price-fetchers/README.md#install-in-google-sheets));
crypto-price-filler and the Node version run from the repo's top folder.
Each sub-section below covers one: first an example of how to run it,
then what it does, and, under its Usage, more examples.

### getPriceOfAnyCryptoAtAnyTime.gs

```text
=getCryptoPrice("xtm", C2, "UTC")
```

In a cell, this gives XTM's average price at the time in cell C2, read in
UTC, as in the sheet under [Sample Output](#sample-output).

#### Usage of getPriceOfAnyCryptoAtAnyTime.gs

Monero's lowest price at the time in cell A1:

```text
=getCryptoPrice("xmr", A1, "UTC", "low")
```

Bitcoin's highest price in the period around 14:30, US Central time, on
15 January 2026:

```text
=getCryptoPrice("btc", "2026-01-15 14:30:00", "CST", "high")
```

The README of `crypto-price-fetchers/`, under
[A Past Price](../crypto-price-fetchers/README.md#a-past-price-getcryptoprice), describes every
argument, and when a cell shows a message in place of a price; the User
Manual lists each message.

### crypto-price-filler.js

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv
```

This writes Gridcoin's close at each row's time, read in UTC, to
`crypto-price-filler/output/csv/output.csv`, in this folder. Installed
from npm, the command `crypto-price-filler`, typed in any folder, takes
the same flags as every example below, and reads each path from that
folder
([Run](../README.md#run)); the same for a `mining.csv` there:

```bash
crypto-price-filler --token=grc --input=mining.csv --output=output.csv
```

#### Usage of crypto-price-filler.js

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
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest
```

[Its README](crypto-price-filler/README.md) covers its settings and the
tokens it knows.

### getPriceOfAnyCryptoAtAnyTime.js

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js xtm "2026-01-15 14:30:00" --tz CST --mode low
```

This prints XTM's low in the period around 14:30, US Central time, on 15
January 2026. Installed from npm, the command
`getPriceOfAnyCryptoAtAnyTime`, typed in any folder, does the same and
takes the same flags as every example below ([Run](../README.md#run)):

```bash
getPriceOfAnyCryptoAtAnyTime xtm "2026-01-15 14:30:00" --tz CST --mode low
```

#### Usage of getPriceOfAnyCryptoAtAnyTime.js

Bitcoin's average price in the period around 14:30 UTC on 15 January
2026:

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js btc "2026-01-15 14:30:00"
```

Monero's low, with the script's log on stderr, which shows the service
that answered:

```bash
node bin/end-user/getPriceOfAnyCryptoAtAnyTime.js xmr "2026-01-15 14:30:00" --mode low --verbose
```

---

## Sample Output

A sheet of XTM payouts. Its "$usd price" column holds
`=getCryptoPrice("xtm", C2, "UTC")` and the like, which price each payout
at its date and time:

![A Google Sheet of XTM payouts, each priced in USD by =getCryptoPrice at the payout's date and time](./readme-images/google-sheets-example.png)

## Supported Tokens

Each tool keeps its own list of the ids each service knows a token by:

- **The Apps Script:** the `TOKEN_TO_ID` constant in
  `src/getPriceOfAnyCryptoAtAnyTime.gs`
- **crypto-price-filler:** `supported-tokens.json`, which also names a
  pool token's contract and chains

Current tokens: BTC, XMR, GRC, XTM and any other coin MEXC lists, by its
ticker, in the Apps Script; every token its `supported-tokens.json` lists,
in crypto-price-filler.

## Contributing

Contributions are welcome: fork the repo on GitHub and open a pull request.

**Requirements:**

- All tests must pass
- Each function's cyclomatic complexity is at most 17, as the lint checks
- New features should include tests

## Authors

Christopher M. Balz, with Grok and Claude
