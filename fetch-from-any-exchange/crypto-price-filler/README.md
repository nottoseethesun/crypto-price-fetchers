# crypto-price-filler

## Overview

USE AT YOUR OWN RISK: SEE LICENSE FILE, INCLUDED TWO DIRECTORIES UP.

This tool, which runs on Node, fills in a token's prices in a CSV file
(the tools and terms this README names without introducing them are in
the repo's [glossary](../../docs/glossary.md)). It reads a CSV
whose rows each hold a timestamp, finds the token's USD price at each
time, down to the minute, and writes the file again with each row's
price, at the path its `--output` names.

It prices two kinds of token, each where it trades:

- A coin that trades on centralized exchanges rather than in pools, such
  as Bitcoin and Tezos, has no pool for a pool's price service to read.
  The tool asks MEXC, CoinGecko and CoinPaprika through the price sources of the repo's script for Google Sheets, written in Apps Script:
  `fetch-from-any-exchange/src/getPriceOfAnyCryptoAtAnyTime-sources.gs`,
  which it runs unchanged under Node (`sources/exchange.js`), so the sheet
  and the tool take a price from the same sources, and neither from a
  period before it is over: MEXC's candle of the minute that holds the
  time, or of the larger period MEXC is asked for when nothing traded in
  that minute, CoinGecko's 24 hours around the time, or CoinPaprika's UTC
  day. Where a cell then says when to ask again, the tool writes
  `Error` in the row's price, unless a later source gives a final one; a
  run once the period is over fills it, when a source then has a price,
  or this package's backfill, which fills each `Error` from the priced
  rows around it
  ([Current Roster of Utilities](#current-roster-of-utilities)).
- A token that trades in a blockchain's pools, such as HEX on PulseChain,
  is asked of Moralis, for a close (the shipped `--mode`) when a Moralis
  key is saved, and of GeckoTerminal,
  and, as every token is, of MEXC, CoinGecko and CoinPaprika, in an order
  the ranking of the keys sets (`npm run api-keys -- rank`, in the repo's
  top folder, or `crypto-price-fetchers-api-keys rank` installed from
  npm), with GeckoTerminal ranked as CoinGecko when the CoinGecko
  key is a paid plan's
  ([The Order of the Filler's Sources](../../docs/price-determination-rules.md#the-order-of-the-fillers-sources)).
  Each of the last three is asked under the id the token's entry in
  `supported-tokens.json` names, and skipped where the entry names none:
  HEX on PulseChain names none at MEXC. GeckoTerminal's candle of a minute
  or an hour gives no price before that minute or hour is over. The
  token's entry also names its contract and its chain's ids. The contract
  is an EVM address, in any letter case, or, on an SVM chain such as Solana
  or X1, the token's mint, an SVM address.

The order of the sources, and what each gives, is in
[The Order of the Filler's Sources](../../docs/price-determination-rules.md#the-order-of-the-fillers-sources).

### Current Roster of Utilities

- `index.js` - Main CLI tool for fetching prices and filling CSV files,
  started by the repo's `bin/end-user/crypto-price-filler.js`
- `backfill.js` - Fills each price the main tool marked `Error`, in a CSV
  it wrote, with the price of the nearest priced row before or after it,
  the higher of the two or the lower, asking no service; started by the
  repo's `bin/end-user/backfill.js`, which
  [the repo's README](../../README.md#backfilljs-1) covers
- `summ-price-filler/` - The Summ price filler: for a csv file for Summ
  whose rows hold many tokens, where `index.js` prices a file of one, it
  fills each row's USD reference price from the row's own token at its own
  time, from the same token list and sources, and writes the file again
  through the Summ CSV writer, `summ-csv/`; started by the repo's
  `bin/end-user/summ-price-filler.js`
  ([Usage of summ-price-filler.js](#usage-of-summ-price-fillerjs))

## Prerequisites

NodeJS 24+

## Installation

The tool uses five parts of crypto-price-fetchers, the repo this folder is
in: the runner, which runs a Sheets script under Node, the key store,
which keeps the api keys encrypted, the price clients (`dex-prices/`), the
Summ CSV writer (`summ-csv/`), which the Summ price filler writes its file
through, and the shared helpers (`lib/`). All come from the repo's top folder,
so the tool needs the packages of both folders. The top folder's
`package.json` names this folder as a workspace, so one `npm ci`, from the
repo's top folder, installs both:

```bash
npm ci
```

See [Install](../../README.md#install) in the repo's README.

## Configuration

`config-example.json` holds the tool's settings as committed, its
shipped defaults: every setting it reads, each with its default. Your own
settings go in `config.json` at
`fetch-from-any-exchange/crypto-price-filler/` in the folder of your own
files ([Configure](../../README.md#configure)): each setting there
takes the place of the same one in `config-example.json`, so it needs only
those that differ. The file header in `./index.js` describes every setting.
Both files, and `supported-tokens.json`, are checked against their JSON
Schemas (`SETTINGS_SCHEMA` in `config.js`, `SUPPORTED_TOKENS_SCHEMA` in
`supported-tokens.js`) before the tool takes them: a setting the tool does
not read, such as a misspelled one, or a value of the wrong kind stops the
run, with every problem listed. The exchange sources run on the Sheets
script's settings, its `CONFIG`, as its Node version reads them: the
shipped defaults in the folder above's `config-example.json`, with the
values of your `config.json` at `fetch-from-any-exchange/` in the folder
of your own files laid over them.
Both files are checked against the script's Node version's schemas
(`CONFIG_SCHEMAS` in the repo's `bin/end-user/getPriceOfAnyCryptoAtAnyTime.js`)
before the first row, and a problem stops the run the same way.

The Summ price filler has settings of its own, laid over in the same way:
`summ-price-filler/config-example.json` holds them as committed, and your
own `config.json`, at `fetch-from-any-exchange/crypto-price-filler/summ-price-filler/`
in the folder of your own files, needs only those that differ. `pricedTypes` lists the types of rows it prices, each a type
Summ's csv import takes, `priceTarget`, `high`, `low` or `close`, is
the price it takes when `--mode` is not typed, and `farApartPricesRatio`,
how many times its lowest price of a UTC day a token's highest that day
may be, at the least, for the run to warn of the two
([Prices Far Apart on One Day](../../docs/price-determination-rules.md#prices-far-apart-on-one-day)). Both files are checked
against a JSON Schema (`SETTINGS_SCHEMA` in `summ-price-filler/config.js`),
as the run starts, with every other settings file it reads, and a problem
in any stops the run, with every problem listed.

The api keys are no settings: the CoinGecko, CoinPaprika and Moralis keys
are kept in `api-keys.json` in the folder of your own files, encrypted with a password you
choose, by the repo's key store, whose key manager `npm run api-keys` runs.
To save them, from the repo's top folder:

```bash
npm run api-keys
```

Installed from npm, the same, in any folder:

```bash
crypto-price-fetchers-api-keys
```

Each run then opens them before it prices anything, with the password,
from the environment variable `API_KEYS_PASSWORD` when it holds one, or
else asked for, and asks each service once whether it takes its key. Without a saved
key, the tool asks CoinGecko without one, asks
CoinPaprika's free server, and does not ask Moralis. From the free server
it takes a past day's close, but no
high or low: a run with `--mode high` or `--mode low`, for a token
with a CoinPaprika id, says so and asks whether to go on without CoinPaprika's
prices. y goes on, and a row no other source prices gets `Error`; Enter or
n stops the run, with exit code 1, before any price is asked for. With the
key of one of CoinGecko's paid plans saved, the pools and their candles are
asked through CoinGecko's Pro api, for which the client sets no 180-day
edge; with no CoinGecko key, or a Demo key, GeckoTerminal's own api is
asked, without a key
([GeckoTerminal](../../docs/price-determination-rules.md#geckoterminal)).
See [The api keys](../../README.md#3-the-api-keys) in the repo's README.

## Run

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv
```

Run from the repo's top folder, this prices each row of `mining.csv`, in
this folder's `input/`, with Gridcoin's close at the row's time, read in
UTC, and writes the rows, with their prices, to `output/csv/output.csv`,
in this folder. The tool's program is the repo's
`bin/end-user/crypto-price-filler.js`, which runs `index.js`. The files
you give the tool go in this folder's `input/`, and the files it writes
in its `output/csv/`: they hold your own data, and the repo is public, so
git keeps nothing in either folder but the folder. Installed from npm,
the command `crypto-price-filler`, typed in any folder, takes the same
flags as every example below, and reads each path from that folder
([Run](../../README.md#run)); the same for a `mining.csv` there:

```bash
crypto-price-filler --token=grc --input=mining.csv --output=output.csv
```

### Usage of crypto-price-filler.js

`node bin/end-user/crypto-price-filler.js --help` lists all its options,
with examples and its exit codes, and the file header in `./index.js`
says more about each.

The same prices, written to a file you name, `filled.csv` in its
`output/csv/`:

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/filled.csv
```

The tool reads its own files, `supported-tokens.json` and
`config-example.json`, from this folder, and your `config.json` from the
folder of your own files, so it runs from any folder; the paths
`--input` and `--output` name, both required, are taken from the folder
it runs in. A file already at `--output` stops the run, before it reads
the input, unless `--replace` is typed. With no `--mode` or `--tz`, it
takes the settings' `PRICE_TARGET` and `TIME_ZONE`. Once the file is
written, it warns of each UTC day on which the token's highest price is
`FAR_APART_PRICES_RATIO` times its lowest, or more, 10 as shipped
([Prices Far Apart on One Day](../../docs/price-determination-rules.md#prices-far-apart-on-one-day)). `npm start -- <options>`, in this folder,
runs the same command line.

The dates are read in the settings' `TIME_ZONE`, UTC as shipped, unless `--tz` names another time zone in full, such
as `America/Chicago`; each row gets the offset the zone had at that time,
daylight saving included. `node bin/end-user/crypto-price-filler.js
--list-valid-timezones` prints every zone `--tz` takes, each by the name
Node's list of time zones spells; `--tz` also takes the current name of
a zone that list spells by an older one, such as `Asia/Kolkata` for
`Asia/Calcutta`. XTM's high at each row's time, the times read in US
Central time, with each step logged:

```bash
node bin/end-user/crypto-price-filler.js --token=xtm --input=fetch-from-any-exchange/crypto-price-filler/input/input.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/prices.csv --mode=high --tz=America/Chicago --verbose
```

With no CoinPaprika key saved, it first asks whether to go on without
CoinPaprika's prices (see the api keys, above): y goes on.

A row no service priced gets `Error` in its price. `--backfill-highest`
fills it with the higher of the prices of the nearest priced rows before
and after it, and `--backfill-lowest` with the lower:

```bash
node bin/end-user/crypto-price-filler.js --token=grc --input=fetch-from-any-exchange/crypto-price-filler/input/mining.csv --output=fetch-from-any-exchange/crypto-price-filler/output/csv/output.csv --backfill-highest
```

### Usage of summ-price-filler.js

A csv file for Summ whose rows hold many tokens is priced by the Summ price
filler, in one run, each row by its own token:

```bash
npm run summ-price-filler -- --input fetch-from-any-exchange/crypto-price-filler/input/wallet.csv --output fetch-from-any-exchange/crypto-price-filler/output/csv/wallet-priced.csv
```

Run from the repo's top folder, this prices the rows of `wallet.csv`, a csv
file for Summ in this folder's `input/`, each by its own token at its
`Timestamp (UTC)`, and writes the file, with the header the input has, to
`wallet-priced.csv` in this folder's `output/csv/`, then prints a report: the
rows priced and the reference prices turned into USD, by source; each row
priced by the mean of the nearest candles before and after its time, by its
line; and the rows given no price by this run, or kept as they were;
then it warns of each token whose prices on one UTC day lie
`farApartPricesRatio` times apart or more, naming their lines. It reads the csv file at
`--input`; its own settings, and the filler's and the any-time script's,
which its sources read; this folder's `supported-tokens.json`; the Summ CSV
writer's `summ-csv/settings.json`; and, when it has a price to ask, the
saved api keys. It writes one file, at `--output`, and writes over a file
already there only with `--replace`. The tool is the repo's
`bin/end-user/summ-price-filler.js`, which `npm run summ-price-filler` runs.
Installed from npm, the command `summ-price-filler`, typed in any folder,
takes the same flags, and reads each path from that folder; the same
for a `wallet.csv` there:

```bash
summ-price-filler --input wallet.csv --output wallet-priced.csv
```

`node bin/end-user/summ-price-filler.js --help` lists all its options, with
examples and its exit codes. [Prices for a File for Summ](../../docs/price-determination-rules.md#5-prices-for-a-file-for-summ-the-summ-price-filler)
says which price each row gets, and
[crypto-price-filler](../../docs/architecture.md#crypto-price-filler) in
the architecture doc how a run goes.

## Development

### Lint

The repo's lint, run from its top folder, covers this tool too:
no function above cyclomatic complexity 17, no file above
500 lines of code, the formatting of Prettier, and the rest that
[`docs/engineering.md`](../../docs/engineering.md) lists.

```bash
cd ../..
npm run lint        # Check for lint errors
npm run lint:fix    # Fix what the tools can
```

`npm run check`, also from the top folder, runs the lint, both test suites,
this one's with at least 80% of lines covered, and the security audits.

### Test

The tests run on vitest. `test:strict` first
starts the real command line with `--help`, then runs the tests, so an
`import` that keeps `index.js` from starting under Node fails the run.

From this folder, `fetch-from-any-exchange/crypto-price-filler/`,
whose `package.json` names these commands, or from the repo's top folder
as `npm run test:filler`:

```bash
npm run test        # Run tests with coverage
npm run test:strict # Validate CLI parsing + run tests
```

#### Debug Test

`npm run test:debug` runs the tests with each one named, and the tool's
log shown (`VERBOSE=1`).

#### Save Test Log to File

The log is long, so it can be written to a file:

`npm run test:debug > test.log 2>&1`

#### View Log for Quick Copy-Paste of Log

The log holds the terminal's color codes, which a text editor shows as
noise. `aha` turns them into an HTML page, which a browser shows in color,
ready to copy.

##### Install `aha`

`sudo apt install aha`

##### Run the Command

`aha --black -y 'body { font-size: 14px; }' < test.log > test.html && xdg-open test.html`

`xdg-open`, the Linux command that opens a file with its default program,
shows the page.

##### Optionally Add To Your Shell Alias File

```bash
# - - - - - - Test Log Utilities

alias svtlog='npm run test:debug > test.log 2>&1'
alias swtlog="aha --black -y 'body { font-size: 14px; }' < test.log > test.html && xdg-open test.html"
```

## Contributing

Fork the repo on GitHub. Contributions are welcome, and each is subject to the license in the repo's [LICENSE](../../LICENSE) file, two folders up.

To be accepted for pull request:

- **ESLint must pass** (`npm run lint`, from the repo's top folder, two folders up): it allows a cyclomatic complexity of at most 17
- **All tests must pass** (`npm run test:strict`)
- Any major new functionality must have a test runnable from the current approach
- Line coverage must remain at or above 80%

[![CI](https://github.com/nottoseethesun/crypto-price-fetchers/actions/workflows/ci.yml/badge.svg)](https://github.com/nottoseethesun/crypto-price-fetchers/actions/workflows/ci.yml)
