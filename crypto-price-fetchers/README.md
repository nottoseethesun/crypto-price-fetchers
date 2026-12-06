# Fetch a Crypto Token's Price Now

## Overview

**USE AT YOUR OWN RISK: SEE LICENSE FILE IN PARENT DIRECTORY.**

This folder holds the tool that gives a crypto token's price in USD now,
and its fully diluted value (FDV): its price times its total supply. Two
of its functions ask DexTools, for chains such as PulseChain, Ethereum
and Solana, and x1.ninja for X1. Two more ask the price services in the
order of priority for current values, which `npm run api-keys -- rank`
saves: DexTools, DEX Screener, CoinGecko, Moralis and CoinPaprika, as
shipped, and x1.ninja first for X1, when the cell names a pool. They take a token's address, or the
symbol of a token in the repo's token list,
[`supported-tokens.json`](../fetch-from-any-exchange/crypto-price-filler/supported-tokens.json),
such as `btc` for a coin with no address.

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
`lib/address-styles.js`, which use ethers and `@solana/addresses`,
compiled in: see
[Install in Google Sheets](../README.md#4-install-in-google-sheets) in the
repo's README.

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
keeps. `config.json`, beside it, which git ignores, may set any of them in
place of its default; without it, the Node version runs on the shipped
defaults. The rest is in the repo's README, under
[crypto-price-fetchers.js](../README.md#crypto-price-fetchersjs-1).

## Run

The Sheets script runs in a cell, once the build's file is pasted into a
spreadsheet ([Install in Google Sheets](../README.md#4-install-in-google-sheets));
its Node version runs from the repo's top folder. Each sub-section below
covers one: first an example of how to run it, then what it does, and,
under its Usage, more examples.

### crypto-price-fetchers.gs

```text
=getTokenCurrentPrice("ether", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

In a cell, this gives HEX's price on Ethereum, from the first price
service that has it.

#### Usage of crypto-price-fetchers.gs

HEX's fully diluted value on PulseChain, from the first price service
that has it:

```text
=getTokenCurrentFDV("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

Wrapped XNT's price on X1, in its pool with USDC.X, kept for 10 minutes:

```text
=dexToolsGetTokenPrice("x1", "So11111111111111111111111111111111111111112", {{"CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR", 0}}, 600)
```

HEX's price on PulseChain, from the first service, in the order of
priority for current values, that has one:

```text
=getTokenCurrentPrice("pulse", "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39")
```

Bitcoin's fully diluted value, by its symbol in the token list:

```text
=getTokenCurrentFDV("bitcoin", "btc")
```

The repo's README, under
[A Price Now](../README.md#a-price-now-dextoolsgettokenprice-and-dextoolsgettokenfdv)
and
[A Price Now From the Ranked Services](../README.md#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv),
describes every argument, and what a cell shows when it gives no price.

### crypto-price-fetchers.js

```bash
node bin/end-user/crypto-price-fetchers.js current-price pulse 0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39
```

This prints HEX's price on PulseChain, from the first price service that
has it.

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
