# summ-csv

Summ imports a csv file in its own layout, and
takes whatever the file says: a token named wrongly, an amount rounded, or
gas on two rows reaches the books as written. This utility, part of
crypto-price-fetchers, the owner's repo of code his projects share, writes
those files. It checks every row against the rules below and writes nothing while
any row breaks one, naming each problem and its row. Every csv for Summ is
made with it, by `npm run summ-csv`, by the command `summ-csv` installed from npm, or from a Node program, rather than by a script written for the occasion, so every file passes the same checks.
The tools and terms this README names without introducing them are in
the repo's [glossary](../docs/glossary.md).

## Contents

- [The file it writes](#the-file-it-writes)
- [The rules](#the-rules)
- [Run](#run)
  - [Usage of summ-csv](#usage-of-summ-csv)
    - [From Node](#from-node)
    - [From a project that installs this repo](#from-a-project-that-installs-this-repo)
- [The rows](#the-rows)
- [The settings](#the-settings)
  - [Adding a chain](#adding-a-chain)

## The file it writes

The file's header names sixteen columns: Summ's
fifteen standard ones and `Contract Address (Optional)`.
The owner keeps that header in a template,
a file of one line; the utility reads the
template's first line and writes it as it is, padding included, since two
of its names start with a space. It refuses a template whose header lacks
one of the sixteen columns, names one twice, or names one that is not
among the sixteen.

A line per row follows the header, with each line ended by a line feed, as
the template's is. Each value is written at the file's edge, from the form
a program holds it in:

- An amount as plain decimal text, such as `0.000000000000000001`, never in
  exponent form and never rounded.
- A time given in seconds since 1970 as Summ's `YYYY-MM-DD HH:MM:SS`, in
  UTC.
- On a chain of the EVM style, such as PulseChain, whose hashes and
  addresses are hex, each address in EIP-55's case and each hash in lower
  case, their canonical forms, whatever case the program gives them in. A
  chain of the SVM style, whose hashes and addresses are base58, keeps
  their case, since base58's `a` and `A` are different characters.
- A cell holding a comma, a quote or a line break in quotes, with each quote
  doubled, as csv files quote.

## The rules

Each rule refuses a row that breaks the
owner's rules for his files. A row breaks a rule when:

1. It is not an object, it holds a key that is no column's, or a column
   that holds text holds something else. Such a row gets these problems
   alone, since the other rules read its values.
2. Its type is not in the utility's own list of types, `SUMM_TYPES`
   (`summ-csv/rules.js`).
3. It leaves empty a column every row fills: Timestamp, Type, Base
   Currency, Base Amount, From or To. The
   owner's files name both sides of every movement.
4. It fills Quote Currency or Quote Amount. A row carries one token, since
   Contract Address names one: a trade is a `sell` row and a `buy` row.
5. Its time is neither whole seconds since 1970, up to the last second of
   the year 9999, nor a real time written as `YYYY-MM-DD HH:MM:SS`. A time
   in milliseconds given for seconds, such as `Date.now()`, is past that
   year, and is refused.
6. An amount is a JavaScript number, which cannot hold every amount
   exactly, or is not a plain decimal above zero, or `{raw, decimals}` with
   `raw` above zero and `decimals` from 0 to 255.
7. It fills Fee Currency without Fee Amount, or the reverse, or, on a
   blockchain, puts gas in a coin other than the chain's own, which is
   what gas is paid in.
8. It names a blockchain the settings do not hold.
9. On a blockchain, it names no transaction hash in ID, or its ID, From,
   To or Contract Address does not pass the check of the chain's style. An
   EVM chain, such as PulseChain, takes `0x` and 64 hex digits for a hash,
   and for an address `0x` and 40 hex digits, in any letter case. An SVM
   chain, such as Solana or X1, takes base58 text that decodes to 64 bytes
   for a hash, a transaction signature, and to 32 bytes for an address.
   Each check is a library's
   (`lib/address-styles.js`): those of the modules of ethers 5, for EVM,
   and those of `@solana/addresses` and `@solana/keys`, for SVM.
10. On a blockchain, its token has no Contract Address, or the chain's own
    coin, PLS on PulseChain, which has no contract, has one.
11. Its reference price is not a number or plain decimal above zero, it
    names a reference price currency without a price, or the currency is
    not one of the fiat currencies the settings list.
12. It carries a transaction's gas when an earlier row of the same
    transaction, on the same blockchain, already does, so the gas would be
    counted twice. This rule is checked among the rows that pass the others.

## Run

```sh
npm run summ-csv -- --rows summ-csv/input/rows.json --template summ-csv/input/advanced-template-reference.csv --out summ-csv/output/csv/missing-transactions.csv
```

Run from this repo's top folder, this writes the rows of `rows.json`
under the header of your copy of the template, in
`missing-transactions.csv`. It prints
`Wrote 2 rows to summ-csv/output/csv/missing-transactions.csv.`, with
exit code 0, or every problem, with exit code 1. The utility runs from the
command line, with the rows in a JSON file, as here, or from a Node
program, with the rows as objects. Either way it writes the file only when
every row passes, and leaves a file already at the path as it is unless
told to replace it.

Installed from npm with `npm install --global crypto-price-fetchers`,
the command `summ-csv`, typed in any folder, takes the same flags as
every example here, and reads each path from that folder; the same for
a `rows.json` and a copy of the template there:

```sh
summ-csv --rows rows.json --template advanced-template-reference.csv --out missing-transactions.csv
```

### Usage of summ-csv

The rows and your copy of the template go in this folder's `input/`, and
the csv is written in its `output/csv/`: the files hold your own data, and
the repo is public, so git keeps nothing in either folder but the folder. `--out` names a file in a folder that exists
and takes a new file; a folder, a file in a missing folder, a link that
leads nowhere, or a file already there that cannot be written over is
refused before the rows are read. `--help` gives the keys of a row.

The same file written again, over the one the last run wrote, after
fixing a row:

```sh
npm run summ-csv -- --rows summ-csv/input/rows.json --template summ-csv/input/advanced-template-reference.csv --out summ-csv/output/csv/missing-transactions.csv --replace
```

#### From Node

```js
import { writeSummCsv } from "crypto-price-fetchers/summ-csv";

writeSummCsv({
  rows,
  templatePath: "advanced-template-reference.csv",
  outPath: "missing-transactions.csv",
});
```

`writeSummCsv` returns `{rowCount, outPath}`. When a row breaks a rule, it
throws an error whose `problems` lists each problem with its row, counted
from 1, and whose message lists them too. `summCsvText(rows, header)` gives
the file's text without writing it, and `readTemplateHeader(path)` gives a
template's header. `decimalFromRaw(raw, decimals)` writes an amount held
as a whole number of a token's smallest units as decimal text, its
trailing zeros dropped, for decimals from 0 to 255, as a row's amounts are
written; no digit passes through a JavaScript number.

#### From a project that installs this repo

A project that installs this repo from npm imports
`crypto-price-fetchers/summ-csv`, as above, and has the bin `summ-csv`,
which a script in its `package.json` runs, such as
`"summ-csv": "summ-csv"`.

## The rows

A row is an object keyed by column. The command line reads a JSON array
of them; JSON has no BigInt, so an amount in the file is decimal text, or
`{raw, decimals}` with `raw` as digits in text.

| Key | Column | What it holds |
| --- | ------ | ------------- |
| `timestamp` | Timestamp (UTC) | Whole seconds since 1970, or Summ's `YYYY-MM-DD HH:MM:SS`, in UTC. |
| `type` | Type | One of Summ's types, such as `income`, `sell` or `remove-liquidity`. |
| `baseCurrency` | Base Currency | The row's token, by its symbol. |
| `baseAmount` | Base Amount | Decimal text, such as `"12.5"`, or `{raw, decimals}`: the amount in the token's smallest units, as a BigInt or as digits, and the token's decimals. |
| `quoteCurrency`, `quoteAmount` | Quote Currency, Quote Amount | Left empty: a row carries one token. |
| `feeCurrency`, `feeAmount` | Fee Currency, Fee Amount | The gas, on one row of a transaction, in the chain's own coin. An amount, as `baseAmount`. |
| `from`, `to` | From, To | The two sides of the movement: on a blockchain, addresses. |
| `blockchain` | Blockchain | The chain, by Summ's name for it, such as `pulsechain`. |
| `id` | ID | On a blockchain, the transaction's hash. |
| `description` | Description | Free text. |
| `referencePrice` | Reference Price Per Unit | A number, or decimal text, above zero. |
| `referencePriceCurrency` | Reference Price Currency | A fiat currency the settings list. |
| `contractAddress` | Contract Address | The token's contract; empty for the chain's own coin. |

An empty value, `null` or `""` leaves its cell empty.

## The settings

The rules for a row on a blockchain read that chain's facts from
`settings.json` beside this file, which ships with the package:

- `chains`: each chain by Summ's name for it, with `ownCoin`, the chain's
  own coin, and `style`, `evm` or `svm`, the style of its hashes and
  addresses. A chain may also name two settings that only the Summ price
  filler reads, this repo's command that fills the USD reference prices of
  a csv file for Summ whose rows hold many tokens
  ([its README](../fetch-from-any-exchange/crypto-price-filler/README.md#usage-of-summ-price-fillerjs)):
  `geckoterminalNetwork`, GeckoTerminal's id for the chain, and
  `referencePriceTokens`, one or more currencies, other than those of
  `referencePriceCurrencies`, in which a file it reads may state a
  reference price on the chain, each with the contract of the token that
  prices it, an EVM address, in any letter case, or an SVM address. The rules read neither
  of them; the Summ price filler reads both, to find a row's token and to
  turn a reference price in another currency into USD.
  As shipped, `chains` holds `pulsechain` (PLS, EVM, with the DAI bridged
  from Ethereum pricing DAI), `solana` and `solana-v2`, both names for
  Solana (SOL, SVM), and `x1`, the owner's name for X1 (XNT, SVM).
- `referencePriceCurrencies`: the fiat currencies a reference price may be
  in, each once.

`readSummCsvSettings` checks the file against `SUMM_CSV_SETTINGS_SCHEMA`,
its JSON Schema, as it reads it, with crypto-price-fetchers'
`readSettingsFile` (`lib/settings-file.js`): a setting the schema does not
name, a chain with no `style` or a style the utility does not know, or a
`referencePriceTokens` that is empty or names a contract that is neither an
EVM address nor an SVM address stops the run, with every problem
listed. `chains` takes any name of a chain as a key. A program
can pass settings of its own as `settings`.

### Adding a chain

A chain is added to `settings.json`, with no change to the code, under
Summ's name for it. It names its own coin and the style of its hashes and
addresses, `evm` or `svm`:

```json
{
  "chains": {
    "<Summ's name for the chain>": {
      "ownCoin": "<its own coin>",
      "style": "<evm or svm>"
    }
  }
}
```

For the Summ price filler to price the rows of the chain, it also names
`geckoterminalNetwork`, and, for it to turn a reference price in another
currency into USD, `referencePriceTokens`, each currency with the contract
of the token that prices it. The token list of crypto-price-filler,
`supported-tokens.json`, must list each such token, on that network.
