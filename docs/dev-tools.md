# The Developer's Tools

`util/dev-tools/` holds tools for the repo's developer, run by hand with
`node` from the repo's top folder: none runs through an npm target, and
the gate, `npm run check`, runs only their help and their tests, against
a stand-in web. Each answers `--help`, and
[the command list](project-commands.md#commands-run-without-npm) gives its
command, its flags and an example; this doc says when to run each, what it
does, and how to read what it prints.
[The glossary](glossary.md) introduces the services and terms it names.

## Contents

- [current-services-check.js](#current-services-checkjs)
  - [When to Run It](#when-to-run-it)
  - [What It Asks](#what-it-asks)
  - [Running It](#running-it)
  - [Reading Its Output](#reading-its-output)
  - [Exit Codes](#exit-codes)
  - [Its Tests](#its-tests)
- [Adding a Tool](#adding-a-tool)

## current-services-check.js

`util/dev-tools/current-services-check.js` asks the real price services
for the values the current-price script's `getTokenCurrentPrice` and
`getTokenCurrentFDV` give
([The Ranked Services](price-determination-rules.md#the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)),
one service at a time, and prints each service's numbers side by side.

### When to Run It

The repo's tests stand in for every service ([Tests](engineering.md#tests)),
so they show what the script does with the answers the tests give, and not
whether a service still answers that way. The check asks the services
themselves. Run it after a change to how the script asks a service or
reads its answer, or when a cell's number looks wrong.

### What It Asks

- It asks the three services the script asks without a key: DEX
  Screener, CoinGecko's public api and CoinPaprika's free server. So it
  opens no key and needs no password. It does not ask DexTools, Moralis or
  x1.ninja, which the script asks with a key, or CoinGecko's Pro api, to
  which the script sends a paid plan's key.
- For each service, it opens the script, unchanged, through its Node
  version, `bin/end-user/crypto-price-fetchers.js`, on the shipped
  settings, `crypto-price-fetchers/config-example.json`, so it reads no
  file of the owner's. The order of priority for current values holds
  that service alone, so each number is that service's.
- It asks for the price and the FDV of each of ten tokens, each of which
  checks a way a cell can name a token:

  | Token, as the check names it | The cell's chain and token | What it checks |
  | --- | --- | --- |
  | USDC, Ethereum | `ether`, USDC's contract | An EVM address of a token kept at $1, whose entry in the token list gives CoinGecko and CoinPaprika its ids. |
  | WETH, Ethereum | `ether`, Wrapped Ether's contract | An EVM address. |
  | HEX, Ethereum, and HEX, PulseChain | `ether` and `pulse`, HEX's contract | One address on two chains, each with an entry of its own in the token list, and so ids of its own. |
  | HEX, PulseChain, by symbol | no chain, `phex` | A symbol whose entry gives its address and chain. |
  | USDC, Solana | `solana`, USDC's mint | An SVM address of a token kept at $1, which the token list has no entry for. |
  | Wrapped SOL, Solana | `solana`, Wrapped SOL's mint | An SVM address. |
  | Bitcoin, Monero and PLS, by symbol | no chain, `btc`, `xmr` and `pls` | Symbols with no address, which CoinGecko and CoinPaprika price by their ids; the script passes DEX Screener over for them. |

- After a call that sent a request, it waits before the next call: 15
  seconds for CoinGecko, and 1.2 seconds for the others (`PAUSE_MS`). A
  run of every token at every service sends CoinGecko 20 requests, so it
  takes more than five minutes, plus the time the services take to
  answer; `--case` and `--service` shorten it.

### Running It

From the repo's top folder:

```bash
node util/dev-tools/current-services-check.js
```

| Option | What it does |
| --- | --- |
| `--case <text>`, or `-c` | Asks only for the tokens whose name holds the text, in any letter case, such as `usdc`. The names are those the help lists under Tokens, which the first column of the check's lines shows. |
| `--service <names...>`, or `-s` | Asks only the services named, of `dexscreener`, `coingecko` and `coinpaprika`, the names the order of priority gives them. |

CoinGecko alone, as after it refused requests:

```bash
node util/dev-tools/current-services-check.js --service coingecko
```

The USDC tokens alone, at DEX Screener and CoinPaprika:

```bash
node util/dev-tools/current-services-check.js --case usdc --service dexscreener coinpaprika
```

A mistaken option, a service the check does not ask or a text no token's
name holds, stops the check before it asks anything, with a message that
names the option.

### Reading Its Output

As it starts asking each service, the check writes a line to stderr, such
as `Asking coingecko for 10 tokens' price and FDV`. Once every service has
answered, it prints to stdout a line for each token and value, the price
and then the FDV, as these two of a run on 2026-12-05:

```text
HEX, Ethereum                price dexscreener 0.0003642      coingecko 0.00036374       coinpaprika 0.000365043    spread 1.004
HEX, Ethereum                fdv   dexscreener 21.504M        coingecko 21.480M          coinpaprika 236.974M       spread 11.032
```

- Each service's answer is a number in USD; or 0, when the service had no
  data, or cannot price the token, which the script then passes over
  without a request; or the message a cell would show, such as
  `⌛ Busy: ask again later` for a request refused as one too many
  ([What a Price-Now Cell Shows](price-determination-rules.md#what-a-price-now-cell-shows)).
  A number from a million up is in millions (`M`) or billions (`B`), to
  three decimals; a smaller one has six significant digits at most.
- `spread` is the largest number over the smallest, to three decimals, or
  `-` with fewer than two numbers.
- A price line is marked `⚠ prices more than 5% apart` when its spread is
  above 1.05, and, for USDC, `⚠ a price more than 2% from $1` when a
  price lies more than 0.02 from 1 (`PRICE_SPREAD_LIMIT` and
  `STABLECOIN_TOLERANCE`). The check compares prices alone, so no FDV line
  is marked, as the second line above, whose spread is 11, is not.
- Under a line, for each service that gave no number and sent a request,
  the check prints the log lines of its requests, each with its url and
  its [http status](glossary.md#terms), as this one of a request refused
  as one too many, which asks for the check to be run again later, for
  that service alone:

  ```text
      coingecko: [CURRENT] CoinGecko https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin: HTTP 429
  ```

### Exit Codes

| Code | When |
| --- | --- |
| 0 | Every line was printed, and none is marked. |
| 1 | An option was refused, or the script could not be opened or run; the message says which. |
| 2 | Every line was printed, and one is marked at least. |

### Its Tests

`test/current-services-check.test.js` runs the check against a stand-in
web, so it asks no outside service ([Test Files](engineering.md#test-files)).

## Adding a Tool

A developer's tool goes in `util/dev-tools/`, as the repo's `CLAUDE.md`
asks, and is held to the rules of every command line: commander, with
`--help` and `-h` giving its options, examples and exit codes
([Command-Line Help and the Command List](claude/CLAUDE-DOC-AUDIT.md#3-command-line-help-and-the-command-list)).
With it go:

- its command, its flags and an example, in
  [Commands Run Without npm](project-commands.md#commands-run-without-npm);
- a section in this doc;
- its line in `COMMAND_LINES`, in `test/command-line-help.test.js`;
- its tests, which ask no outside service, named in
  [Test Files](engineering.md#test-files);
- its row in [The Parts](architecture.md#the-parts).

knip takes every file in `util/dev-tools/` as an entry (`knip.json`), so
it finds none of them dead code.
