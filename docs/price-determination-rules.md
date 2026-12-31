# How the Scripts Decide Which Price to Give

crypto-price-fetchers gives the USD price of crypto tokens in three ways,
and each decides its price by rules of its own:

- `getTokenCurrentPrice` and `getTokenCurrentFDV`, which a cell of a
  spreadsheet calls, give a token's price now, and its fully diluted
  value, from the price services in the order of priority for current
  values; the older `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV`
  give the same from DexTools, or x1.ninja on X1.
- `getCryptoPrice`, which a cell calls too, gives a coin's price at a past
  time.
- crypto-price-filler, a program run from a terminal, prices every row of
  a CSV file at the row's own time, such as each payout in a year of a
  miner's payouts. Its backfill fills the rows no service priced. Its
  Summ price filler prices a csv file for Summ whose rows hold many
  tokens, each at its own time ([section 5](#5-prices-for-a-file-for-summ-the-summ-price-filler)).

The cells are those of Google Sheets, whose functions here are scripts in
Apps Script. The build step, `npm run build apps-script`,
joins the repo's Sheets scripts into the one file pasted into a spreadsheet. The tools and terms this page names without
introducing them are in [`docs/glossary.md`](glossary.md). The Node version of each Sheets script, in
`bin/end-user/`, runs the same script on Node, and so follows the same
rules, save that what it keeps lasts
only for its run.
The build step can also add the functions of DEX Screener, such as `DEX_SCREENER_PAIR_PROP`; their code is DEX
Screener's own, which decides their prices, and this page does not cover
them.

An api key, which some services take, is saved with the key manager,
`npm run api-keys`, or `crypto-price-fetchers-api-keys` installed from
npm, which keeps it encrypted with a password you choose.
The build step writes the saved keys into the file pasted into a
spreadsheet. A Node program opens the saved keys of the services it may
ask before it asks anything, and has each service check its key; when
the password does not open the keys, or a service refuses its key, the
program stops with exit code 1, and prices nothing.

This page follows each of the three from the question it is asked to the
number it gives, and names each case in which it gives a message
instead.

## Contents

- [1. Candles, Periods and Cells](#1-candles-periods-and-cells)
  - [Candles and Periods](#candles-and-periods)
  - [When a Cell Runs](#when-a-cell-runs)
- [2. A Price Now: getTokenCurrentPrice and getTokenCurrentFDV](#2-a-price-now-gettokencurrentprice-and-gettokencurrentfdv)
  - [The Ranked Services: getTokenCurrentPrice and getTokenCurrentFDV](#the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)
  - [The Pool Priced](#the-pool-priced)
  - [What a Price-Now Cell Shows](#what-a-price-now-cell-shows)
  - [How Long a Price Now Is Kept](#how-long-a-price-now-is-kept)
  - [Taking Turns for a Price Now](#taking-turns-for-a-price-now)
  - [The Older Functions: DexTools Alone](#the-older-functions-dextools-alone)
- [3. A Past Price: getCryptoPrice](#3-a-past-price-getcryptoprice)
  - [What a Cell Asks For](#what-a-cell-asks-for)
  - [Before Any Source Is Asked](#before-any-source-is-asked)
    - [Answers the Script Keeps](#answers-the-script-keeps)
    - [Waiting for Other Cells](#waiting-for-other-cells)
    - [The Time a Cell Has](#the-time-a-cell-has)
  - [The Order of the Sheet's Sources](#the-order-of-the-sheets-sources)
  - [MEXC](#mexc)
    - [The Market](#the-market)
    - [The First Period: the Minute, or the Hour](#the-first-period-the-minute-or-the-hour)
    - [When Nothing Traded: Larger Periods](#when-nothing-traded-larger-periods)
    - [When MEXC Has No Candle](#when-mexc-has-no-candle)
    - [When MEXC's Period Is Not Over](#when-mexcs-period-is-not-over)
  - [CoinGecko](#coingecko)
    - [The 24 Hours Around the Time](#the-24-hours-around-the-time)
    - [CoinGecko's Close From the Next Day](#coingeckos-close-from-the-next-day)
    - [When CoinGecko's 24 Hours Are Not Over](#when-coingeckos-24-hours-are-not-over)
  - [CoinPaprika](#coinpaprika)
    - [With a Key and Without One](#with-a-key-and-without-one)
    - [The Day That Holds the Time](#the-day-that-holds-the-time)
    - [CoinPaprika's Close From the Next Day](#coinpaprikas-close-from-the-next-day)
  - [When a Cell Gets No Price](#when-a-cell-gets-no-price)
  - [When a Past Price Stops Changing](#when-a-past-price-stops-changing)
  - [The Any-Time Script's Settings](#the-any-time-scripts-settings)
- [4. Prices for a CSV File: crypto-price-filler](#4-prices-for-a-csv-file-crypto-price-filler)
  - [The Token and the Rows](#the-token-and-the-rows)
  - [The Order of the Filler's Sources](#the-order-of-the-fillers-sources)
    - [Moralis](#moralis)
    - [GeckoTerminal](#geckoterminal)
    - [MEXC, CoinGecko and CoinPaprika in the Filler](#mexc-coingecko-and-coinpaprika-in-the-filler)
    - [The Nearest Candles, for the Rows No Source Priced](#the-nearest-candles-for-the-rows-no-source-priced)
  - [What a Row Gets](#what-a-row-gets)
  - [Prices Far Apart on One Day](#prices-far-apart-on-one-day)
  - [Backfill: Prices for the Rows No Service Priced](#backfill-prices-for-the-rows-no-service-priced)
- [5. Prices for a File for Summ: the Summ Price Filler](#5-prices-for-a-file-for-summ-the-summ-price-filler)
  - [The Token of a Row](#the-token-of-a-row)
  - [The Price a Row Gets](#the-price-a-row-gets)

## 1. Candles, Periods and Cells

### Candles and Periods

Most of the services the scripts ask give a token's past prices as candles
([glossary](glossary.md#terms)), each of one period, such as a minute, an
hour or a day. A period's candle is final once the period is
over. Until then it holds only the trades made so far, and a later trade
can change its high, its low and its close; so the past-price tools take
a price only from a period already over. Every period on this page is one of UTC.

### When a Cell Runs

The script
adds a menu to the spreadsheet, Crypto Price Fetchers, whose items run
cells again:

- Clean up errors runs again every cell, in every tab, that calls one of
  the scripts' functions and shows `#ERROR!`, a busy message or the daily
  quota's message.
- Refresh runs again every cell, in every tab, that asks for a price now
  (section 2), or calls a DEX Screener function.
- Refresh & freeze historical prices runs again every cell of the open
  tab that asks for a past price (section 3), then puts each number it
  gave in place of its formula
  ([When a Past Price Stops Changing](#when-a-past-price-stops-changing)).

A price now is as old as its cell's last run, which can be far longer
ago than the times this page gives for keeping an answer; and a cell
that shows a message keeps it until its formula changes, a menu item runs
it again, or, for a price now, Refresh on Open or Auto-refresh does
([The Menu](../crypto-price-fetchers/README.md#the-menu)).

## 2. A Price Now: getTokenCurrentPrice and getTokenCurrentFDV

`getTokenCurrentPrice(chain, token, [pool], [seconds])` gives a token's
price now in USD, and `getTokenCurrentFDV(chain, token, [pool], [seconds])`
its fully diluted value (FDV): its price times its total supply. Their
script is `crypto-price-fetchers/src/crypto-price-fetchers-current.gs`.
The older `dexToolsGetTokenPrice` and `dexToolsGetTokenFDV` give the same
from one service
([The Older Functions: DexTools Alone](#the-older-functions-dextools-alone)).

### The Ranked Services: getTokenCurrentPrice and getTokenCurrentFDV

The two functions ask the price services in the order of priority for
current values, which the build step writes into the script
(`CURRENT_CONFIG.PRIORITY`): DexTools, DEX Screener, CoinGecko, Moralis,
then CoinPaprika, until the owner ranks them. A cell:

1. Reads its token: an EVM address, in any letter case, which it holds in
   its canonical form and asks a service for in lower case
   ([Addresses](architecture.md#addresses)), an SVM address, or the symbol of a token in the
   repo's token list, `supported-tokens.json`, which the build step writes
   into the script too. Anything else gets `Unknown token "…": …`, and no
   service is asked. The repo's `lib/address-styles.js` checks the
   addresses, with the modules of ethers 5 and `@solana/addresses`,
   compiled into the built file; a copy pasted without the build has no
   such checks, and says so in the cell. A symbol's entry
   gives the token's CoinGecko and CoinPaprika ids, and, when it has one,
   its address and its chain, so the cell's chain is then not read. An
   address takes the ids of the entry whose contract it is on the cell's
   chain, when the list has one: an address may be on two chains, as on
   Ethereum and PulseChain, each with an entry of its own.
2. Gives the number the script keeps for it
   ([How Long a Price Now Is Kept](#how-long-a-price-now-is-kept)).
3. Asks the services in turn, each request taking its turn for the
   script's lock ([Taking Turns for a Price Now](#taking-turns-for-a-price-now)),
   x1.ninja first on X1 when the cell names a pool, and gives the first
   number above 0 a service gives:
   - DexTools, on any chain but X1: the token's price, or the pool's when
     the cell names one, and the token's FDV
     ([The Pool Priced](#the-pool-priced)).
   - DEX Screener, asked without a key: of the pairs that hold the token,
     or the pool the cell names, the one with the most liquidity; its
     price of the token, worked out from the pair's price when the token
     is its quote token; and the FDV of the deepest pair the token is the
     base token of.
   - CoinGecko: by the CoinGecko id the token list gives, its markets'
     price and FDV; else, by the address, its price of the token and the
     FDV the script reads from its facts on the token.
   - Moralis: an EVM token's price, and the FDV the script reads from its
     metadata of the token; a Solana token's price, and no FDV.
   - CoinPaprika: by the CoinPaprika id the token list gives, its
     ticker's price, and, for the FDV, that price times the coin's most
     supply, or its total supply when it names no most.

   A service that cannot price what the cell names is passed over: but
   for DexTools, a service prices an address only on the chains the
   script knows (`CURRENT_CHAINS`); a symbol with no address is priced
   only by CoinGecko and CoinPaprika, by its ids; and Moralis is asked
   only with a key. An answer of 400 or 404 is no data, and so, from
   DexTools or x1.ninja, is one with a status below 500 other than 200 and
   429.
4. When no service gave a number: Apps Script's refusal for its daily
   quota stops the call with the quota's message; else the busy message
   comes when a service was kept busy by other cells, when a service
   refused the request as one too many (429), or when the call used its
   15 seconds (`CURRENT_CALL_BUDGET_MS`)
   before every service was asked, since no service is started after
   them; else `⚠️ API error – check logs` when one failed otherwise; else
   0.

### The Pool Priced

The third argument can name one pool:

- With a pool, the script asks DexTools, or x1.ninja on X1, for that
  pool's price, and sends it the pool's address alone, never the token's. The cell gets
  the price the service gives for the pool, which is the price of one of
  the pool's two tokens, as the service picks it, whatever token the
  cell names: the token's address only shows a reader of the sheet what
  the cell is meant to price.
- Without a pool, DexTools gives the token's price. On X1, x1.ninja is
  asked only for a pool the cell names, so the older functions need one
  there.
- An FDV belongs to the token, so neither FDV function sends DexTools a
  pool, whatever pool the cell names. On X1, x1.ninja gives its FDV for
  the pool named.
- For `getTokenCurrentPrice` and `getTokenCurrentFDV`, DEX Screener reads the pool too
  ([The Ranked Services](#the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv),
  step 3).

### What a Price-Now Cell Shows

| The cell shows | When |
| --- | --- |
| A number, in USD | A service gave a price or FDV. |
| 0 | No service asked has data for the token or pool. From DexTools or x1.ninja, a refusal with a status below 500 other than 429 counts as no data; from the others, a 400 or a 404. |
| `Unknown token "…": …` | The token of `getTokenCurrentPrice` or `getTokenCurrentFDV` is neither an EVM or SVM address nor the symbol of a token in the token list; the script asks nothing. |
| `⌛ Busy: Clean up errors` | Other cells kept the script busy for more than 20 seconds ([Taking Turns for a Price Now](#taking-turns-for-a-price-now)), or a service refused the request as one too many (429); for `getTokenCurrentPrice` and `getTokenCurrentFDV`, also the call's 15 seconds running out before every service was asked. |
| `⌛ Daily request quota used up: Clean up errors later` | Apps Script refused a request with its error for the daily quota of requests (`Service invoked too many times for one day`). For an hour, no cell of either script sends a request, though a cell still gives a number the script keeps for it. |
| `⚠️ API error – check logs` | A request got no answer, a service failed with a status of 500 or above, or its answer could not be read; for `getTokenCurrentPrice` and `getTokenCurrentFDV`, only when no service gave a number. |
| `Cache seconds must be a whole number from 1 to 21600, not …` | The fourth argument is another value; the script asks nothing. |
| `#ERROR!` | Google stopped the call after 30 seconds. The request has no time limit of its own, so a slow answer after a long wait for the lock can take the call past 30 seconds. |

### How Long a Price Now Is Kept

The script keeps a number above 0 for 5 minutes, as the script is
written, or for the seconds the fourth argument gives, from 1 to 21600
(6 hours). A cell that
asks the same within that time, of the same service, chain, pool (or
token, when it names no pool) and seconds, gets the kept number, and no
request is sent. The script keeps no 0 and no message, so a cell that
gave one asks again the next time it runs
([When a Cell Runs](#when-a-cell-runs)).

### Taking Turns for a Price Now

Each call of a cell's function that asks a service takes the script's lock, which one call
holds at a time; waits until 0.7 seconds have passed since the script's
last request; sends its request; and gives the lock back. A call that
gets no lock within 20 seconds shows the busy message.
`getTokenCurrentPrice` and `getTokenCurrentFDV` take it so for each
request they send, whichever service it asks, and wait for it, for all
of a call's requests together, no longer than those 20 seconds.
After the build step, this
script and the any-time script of section 3 are one Apps Script
project, and so share one lock: a price-now call waits behind a
`getCryptoPrice` call, which holds the lock for as long as it asks its
sources, up to most of the 25 seconds it allows itself
([The Time a Cell Has](#the-time-a-cell-has)), and the reverse.
`crypto-price-fetchers/config.json`, in the folder of your own files
([Configure](../README.md#configure)), which the build step reads, may set
a shorter wait for the lock, and another number of seconds to keep a
number, in place of the 5 minutes above.

### The Older Functions: DexTools Alone

`dexToolsGetTokenPrice(chain, tokenAddress, [pool], [seconds])` and
`dexToolsGetTokenFDV(chain, tokenAddress, [pool], [seconds])`, which older
spreadsheets may call, give the same values from one service. Their
script, `crypto-price-fetchers/src/crypto-price-fetchers.gs`, picks it by
the chain the first argument names:

- DexTools, for each chain, named as DexTools
  names it, such as `ether` for Ethereum or `pulse` for PulseChain.
- x1.ninja, for X1, named `x1`.

Both services price tokens from the pools of decentralized exchanges
([glossary](glossary.md#terms)). The pool, the cell's messages, the time a
number is kept and the turns for the lock are as above.

## 3. A Past Price: getCryptoPrice

`getCryptoPrice(token, dateStr, tz, mode)` gives a coin's price in USD at
a past time: a price of a short period around that time, from one of
three sources, which
[The Order of the Sheet's Sources](#the-order-of-the-sheets-sources)
describes: MEXC, CoinGecko and CoinPaprika. Its script is in
`fetch-from-any-exchange/src/`:
`getPriceOfAnyCryptoAtAnyTime.gs`, with its price sources in
`getPriceOfAnyCryptoAtAnyTime-sources.gs`. The figures in this
section are those of the script as written; its settings file can change
some of them ([The Any-Time Script's Settings](#the-any-time-scripts-settings)).

### What a Cell Asks For

- `token`: the coin's ticker symbol, such as `btc`, in any letter case.
- `dateStr`: the time, written `YYYY-MM-DD HH:MM:SS` on a 24-hour clock,
  or a cell that holds a date and time, read as the time the cell shows
  in the spreadsheet's time zone.
- `tz`: the time zone of that time, one of UTC, GMT, EST, EDT, CST, CDT,
  MST, MDT, PST and PDT; left empty, UTC. Each is one fixed offset from
  UTC, so the cell names the one in force at that time, such as CDT in
  summer and CST in winter for US Central time.
- `mode`: which price of the period to give: `average`, the average of
  its highest and lowest price, which is also what any other value, or
  none, means; `high`; `low`; or `close`, its last price.

### Before Any Source Is Asked

The script takes these steps, in order, before it asks any source:

1. A time zone it does not know, or a time not written as above or that
   the calendar does not have, gets a message that names the problem.
2. A time after now gets `No data available for future dates`.
3. An answer the script keeps for the same token, time, time zone and
   mode, kept by a build with the same order of priority and the same
   keys saved, is given again ([Answers the Script Keeps](#answers-the-script-keeps)).
4. The call waits its turn among the cells
   ([Waiting for Other Cells](#waiting-for-other-cells)).

#### Answers the Script Keeps

- A price, for 6 hours.
- "No data", for 5 minutes, shown as `No data available (cached)`.
- The message that CoinPaprika needs a key, for 5 minutes
  ([With a Key and Without One](#with-a-key-and-without-one)).
- CoinGecko's answers, apart from the cell's: its price from the 24 hours
  around a time, by coin, time and mode, and its price of a day, by coin
  and date, each for 6 hours; and the lack of either, for 5 minutes,
  unless the request for it was cut short
  ([When a Cell Gets No Price](#when-a-cell-gets-no-price)). Another call
  that asks CoinGecko the same within that time takes the kept answer,
  and CoinGecko is not asked.

The script keeps no busy message and no "too recent" message: a cell
that showed one asks again the next time it runs
([When a Cell Runs](#when-a-cell-runs)).

#### Waiting for Other Cells

The script lets one call at a time ask the sources, with the script's
lock, which the price-now functions of section 2 take too, so the cells
a call waits for include theirs. A call tries for the lock up to three
times, for 2 seconds each,
and waits 5 seconds after the first failed try and 10 seconds after the
second. With the lock, it waits 0.2 seconds, then asks. A call that gets
no lock shows a busy message, `⌛ Busy: Clean up errors`.

#### The Time a Cell Has

The script allows each call 25 seconds, its waits included:
a call does not start a wait, for the lock or for a source that refused
a request as one too many, that would take it past 25 seconds, and sends
no request once they are used.

### The Order of the Sheet's Sources

The script asks three sources, one after another, and gives the first
price one of them gives:

1. MEXC, which publishes each of its markets' candles. It takes no api
   key.
2. CoinGecko and CoinPaprika, which each take an api key, one
   after the other in the order of priority for historical values the
   owner ranked them in (`npm run api-keys -- rank`, or
   `crypto-price-fetchers-api-keys rank` installed from npm), which the build step writes into the
   script as `CONFIG.API_KEY_PRIORITY`. Until the owner ranks them, and in
   the script as committed, CoinGecko comes first.

So a time's price comes from the highest-ranked source that has one:
CoinGecko or CoinPaprika, when its period for the time is not over, makes
the cell say when to ask again rather than let a source ranked lower answer
([When CoinGecko's 24 Hours Are Not Over](#when-coingeckos-24-hours-are-not-over),
[The Day That Holds the Time](#the-day-that-holds-the-time)), while MEXC,
when its hour or a larger period is not over, lets the next source answer
([When MEXC's Period Is Not Over](#when-mexcs-period-is-not-over)). A source
that needs a key no one saved for the price asked is passed over
([With a Key and Without One](#with-a-key-and-without-one)).

None of them is asked for the current price, which would put today's
price on a past date. Each prices a period around the time, a different
period for each source (below), and gives a price only once that period
is over.

Each source knows a coin by an id of its own. The script asks MEXC by the
ticker. It asks CoinGecko and CoinPaprika by the ids its list,
`TOKEN_TO_ID`, gives Bitcoin (btc), Monero (xmr), GridCoin (grc) and Tari
(xtm), such as `bitcoin` at CoinGecko and `btc-bitcoin` at CoinPaprika,
and by the ticker itself for any other coin. CoinGecko and CoinPaprika
name most coins by ids other than their tickers, so a coin missing from
that list gets a price from them only where its ticker is an id they
use.

The script passes over GridCoin at two sources by name: MEXC and CoinPaprika.
So no message about MEXC's or CoinPaprika's periods, or about
CoinPaprika's key, ever comes for GridCoin.

### MEXC

#### The Market

MEXC prices a coin in its markets, called pairs, each of which trades
the coin for another. The script asks MEXC for its list of pairs, and
takes the coin's pair against USDT, a stablecoin: a token kept at one US
dollar, which the script takes at exactly $1. When MEXC lists no such
pair but one against Bitcoin, the script takes that one, and turns each
of its prices into USD with the candle of Bitcoin against USDT of the
same period: the pair's high times Bitcoin's high, its low times
Bitcoin's low, its close times Bitcoin's close, and its average times
Bitcoin's average; without that candle of Bitcoin, MEXC gives no price.
So a high or a low priced through Bitcoin can lie beyond any price the
coin traded at in USD. A coin with neither pair gets no price from MEXC.
The script keeps the pair it takes, or that MEXC lists neither, for 6
hours ([Notes](../crypto-price-fetchers/README.md#notes)).

#### The First Period: the Minute, or the Hour

The script asks first for the candle of the minute that holds the time.
For a time older than about 30 days the script asks MEXC for no minute
candle, and asks for the hour that holds the time
instead ([When MEXC Has No Candle](#when-mexc-has-no-candle) gives the
step between the two for a recent time). When something traded in that
minute or hour, its candle gives the mode's price: the average of its
high and low, its high, its low or its close.

#### When Nothing Traded: Larger Periods

The candle of a
period in which nothing traded has a volume of 0. Then the script goes
up one period at a time, through the hour, 2 hours, 4 hours, day, week
(from Monday 00:00), month and year that hold the time. The script makes
the 2 hours from their two
hour candles, and the year from its twelve month candles. The first of
these periods in which something traded gives the average of its high
and low, whatever the mode. When nothing traded in the year either, MEXC gives no
price.

#### When MEXC Has No Candle

A larger period that holds a
time before the pair's first trade can hold only trades made after the
time, whose prices are not the coin's price at the time. So:

- When MEXC gives no candle of the minute of a time in the last 31 days,
  or of the hour, or when the request for either fails, the script asks
  for the candle of the day before the time's day. A candle of the day
  before shows the pair traded before that day: the script goes on, from
  the minute to the hour, or from the hour up to the 2 hours. With none,
  or when that request
  fails too, MEXC gives no price.
- Higher up, the script passes over a period MEXC gives no candle of, or
  whose request fails, and goes on up, since the pair traded before the
  time. So a time MEXC gives no hour candle of gets the average
  of the first larger period MEXC gives a candle of, with a trade in it,
  such as the 4 hours or the day, whatever the mode.
- But when MEXC answers that it keeps no candle at all of the day that
  holds the time, MEXC gives no price.

#### When MEXC's Period Is Not Over

- For a time in the minute not yet over, the cell says when to ask again:
  `Too recent for a final price: ask again after …`, naming the minute's
  end in UTC. The script checks this before it asks MEXC anything, for
  any coin but GridCoin, and then asks no later source.
- When the period the script would ask for next, the hour or a larger
  one, is not over, MEXC gives no price, and the next source answers.

### CoinGecko

#### The 24 Hours Around the Time

The script asks CoinGecko for its hourly prices from 12 hours before the
time to 12 hours after it, once those 24 hours are over, and gives the
average of the highest and the lowest of them, the highest, the lowest,
or, for close, the one nearest the time. CoinGecko says it may revise a
price for up to two days after its date, as later data settles.

#### CoinGecko's Close From the Next Day

When CoinGecko gives no price from those 24 hours, the script asks it,
for close only, for its price of the next day, which is the price at the
end of the time's UTC day. The script does not ask before 00:50 UTC that
day. One price is not a range, so for an
average, a high or a low the script goes on to the next source.

#### When CoinGecko's 24 Hours Are Not Over

The script then asks CoinGecko whether it has prices of the coin from 12
hours before the time to now:

- With some, the cell says `Too recent for a final price: ask again
  after …`, naming the end of the 24 hours, and the script asks no
  source ranked after CoinGecko.
- With none, as for a ticker that is no coin's id at CoinGecko, the
  script goes on to the next source.

When a request of the call was cut short before or during that check
([When a Cell Gets No Price](#when-a-cell-gets-no-price)), the cell shows
the busy message instead, and the script asks nothing more.

### CoinPaprika

#### With a Key and Without One

CoinPaprika's free server is the one the script asks when no CoinPaprika
key is saved. Its paid server is the one the script asks with the key of
one of CoinPaprika's paid plans. Without a key, the script asks
CoinPaprika for close only, which it gets another
way ([CoinPaprika's Close From the Next Day](#coinpaprikas-close-from-the-next-day));
for an average, a high or a low, it passes CoinPaprika over and asks
the next source, and when no source gives a price, the cell says
`No data available from any source; CoinPaprika gives average, high and low only with an api key`.

#### The Day That Holds the Time

For close, or with a key, the script asks for the candle of the UTC day,
from 00:00 to 23:59:59, that holds the time, once that day is over, and
gives the average of its high and low, its high, its low or its close.
Before the day is over, the cell says
`Too recent for a final price: ask again after …`, naming the day's end,
midnight UTC, and the script asks CoinPaprika nothing, nor any source
ranked after it, so this message comes whether or not CoinPaprika has
the coin. No timer asks again later, since a person seldom wants a day's
price on that day.

#### CoinPaprika's Close From the Next Day

When the plan does not reach the day's candle,
or CoinPaprika gives no candle of the
day with that price, the script asks, for close only, for CoinPaprika's
price at 00:00 UTC of the next day, which is the price at the end of the
time's day.
Any other answer, such as one for an id CoinPaprika does not know, gives
no price.

### When a Cell Gets No Price

| The cell shows | When |
| --- | --- |
| `No data available from any source` | No source had a price for the coin at that time. `No data available (cached)` repeats it for 5 minutes. |
| `No data available from any source; CoinPaprika gives average, high and low only with an api key` | No source had an average, a high or a low, and no CoinPaprika key is saved. |
| `Too recent for a final price: ask again after …` | A period that holds the time is not over: MEXC's minute, CoinGecko's 24 hours or CoinPaprika's day (above). |
| `⌛ Busy: Clean up errors` | Other cells kept the call from its turn, or no source gave a price and a request of the call was cut short (below). |
| `⌛ Daily request quota used up: Clean up errors later` | No source gave a price, and Apps Script refused a request of the call with its error for the daily quota of requests. For an hour, no cell of either script sends a request, though a cell still gives a price the script keeps for it; nothing is kept for the cell. |
| `No data available for future dates` | The time is after now. |
| `Unknown time zone …`, or a message that starts `Invalid` | The token, the time zone or the time cannot be read: a token that is not text gets `Invalid token: …`. |
| `Error: …` | The script itself failed; the message says why. |
| `#ERROR!` | Google stopped the call after 30 seconds. |

A request a source refuses as one too many (status 429) is sent again
after 5 seconds, and again after 5 more, three tries in all, while the
call has time for the wait. A request is cut short when it is refused as
one too many on its last try, or when the call has no time left to wait;
when it is answered with a server error (a status of 500 or above) or a
request timeout (408); when it gets no answer, as on a timeout; or when the call has
no time left to send it. A request Apps Script refuses with its error for
the daily quota, or one not sent while the script keeps that refusal, is
cut short too. Such a request says nothing of whether the
source has a price. So when no source gives one, the cell shows the busy
message, or, after the quota's refusal, the quota's message, in place of `No data available from any source`, the "too
recent" messages of CoinGecko and CoinPaprika, and the message that
CoinPaprika needs a key; and the script keeps no answer for the cell, so
the next run asks again. Clean up errors, in the Crypto Price Fetchers menu, runs
again every cell that shows a busy message, the daily quota's message or
`#ERROR!` ([When a Cell Runs](#when-a-cell-runs)).

### When a Past Price Stops Changing

Refresh & freeze historical prices, in the Crypto Price Fetchers menu,
runs again every cell of the open tab that calls `getCryptoPrice`, then
replaces each formula that gave a number with that number, so the
number no longer changes. A cell that gave a message keeps its formula.
A price comes from a period already over, but a later run can still
give another in these cases, which set when to freeze:

- A close can come from CoinGecko's price of the next UTC day. A
  cell may hold a price the script asked of CoinGecko up to 12 hours
  earlier, since the script keeps a cell's price for up to 6 hours and
  the prices CoinGecko gave it for up to 6 more. So freeze a cell only
  once its time is five days old, when the fourth day after the time's UTC
  day began at least a day before.
- A coin that traded nothing on MEXC in the 4 hours that hold a time in
  the first 12 hours of its UTC day, but traded at another time that day,
  takes CoinGecko's price once CoinGecko's 24 hours are over, until the
  UTC day is over and MEXC can give the day's average. The five days above
  cover this case too.
- A coin that traded nothing on MEXC in the UTC day that holds the time
  takes the next source's price until MEXC can give the average of a
  larger period that holds the time, each in UTC: the week, from
  Monday 00:00, once it is over; or, when nothing traded in
  the week either, the month, once it and the week are over, since a week
  from Monday can end after its month or its year; or, when nothing
  traded in the month either, the year, once it and the week are over. A
  cell keeps the price it gave for up to 6 hours, so freeze such a cell
  only once that period and the week have been over 6 hours.
- Refresh & freeze runs each cell again before it freezes it, so once a
  source no longer gives a cell's data, the freeze keeps whatever that
  run gives:
  - for a price from MEXC's minute, the hour's
    ([The First Period: the Minute, or the Hour](#the-first-period-the-minute-or-the-hour));
  - for a high, low or close that MEXC gave as the hour's average because
    nothing traded in the minute
    ([When Nothing Traded: Larger Periods](#when-nothing-traded-larger-periods)),
    the hour's own high, low or close: without the minute's candle, the
    hour is the first period, which gives the mode's price
    ([The First Period: the Minute, or the Hour](#the-first-period-the-minute-or-the-hour));
  - for a price from MEXC's hour, or from its 2 hours, which the script
    makes from two hour candles, the average of the first larger period
    MEXC gives a candle of, with a trade in it
    ([When MEXC Has No Candle](#when-mexc-has-no-candle));
  - for a close from a CoinPaprika candle its plan no longer reaches,
    CoinPaprika's price at 00:00 UTC of the next day
    ([CoinPaprika's Close From the Next Day](#coinpaprikas-close-from-the-next-day));
  - for a price from CoinGecko, CoinPaprika's, when it has one;
  - and, when no source has a price, no number, so the formula stays.

  So, to keep a price MEXC gave from the candle of the time's
  minute, freeze the cell within about 30 days of its time. Refresh &
  freeze historical prices takes every `getCryptoPrice` cell of the open
  tab, with no choice among them, so keep a cell that waits for its week,
  month or year to be over in a tab apart from the cells to freeze within
  about 30 days of their times.

A request cut short during a run
([When a Cell Gets No Price](#when-a-cell-gets-no-price)) can leave a
cell with a later period's or a later source's price, such as the
hour's in place of the minute's. The script keeps that price for 6
hours, as it keeps any, so a freeze in that run, or in the 6 hours after
it, puts it in place of the formula.

### The Any-Time Script's Settings

`fetch-from-any-exchange/config.json`, a settings file in the folder of your own files ([Configure](../README.md#configure)), may change the figures this section gives. The build step writes its
values into the file pasted into a spreadsheet, and the Node version and
crypto-price-filler read it. It may set the quote currency of MEXC's
pairs, `QUOTE_CURRENCY`, to USDC in place of USDT, the stablecoin both
the coin's pair and the Bitcoin pair are then quoted in; the time zones
a cell may name; how long a price and "no data" are kept, on which the
freeze advice's 12 hours and five days rest; the waits; and the addresses
of the services. It may set no api key.

## 4. Prices for a CSV File: crypto-price-filler

crypto-price-filler, `bin/end-user/crypto-price-filler.js`, prices every
row of a CSV file for one token, each at the row's own time, and writes
the rows again with each one's price and its amount at that price. Its
code is in `fetch-from-any-exchange/crypto-price-filler/`, and its own
settings in the `config.json` at that path in the folder of your own
files, laid over the `config-example.json` in its folder.

### The Token and the Rows

- The token must be one that the filler's list,
  `fetch-from-any-exchange/crypto-price-filler/supported-tokens.json`,
  names; the run refuses any other before it asks anything. The list
  gives each token's id at each source, and, for a token that trades in a
  blockchain's pools, its contract and its chain's ids at GeckoTerminal and Moralis ([The Order of the Filler's Sources](#the-order-of-the-fillers-sources)
  says more of each). A chain's own coin, which is no contract, such as
  PLS, trades in the pools of the token that wraps it, such as WPLS: its
  entry's `pools_from` names that token, whose contract and chain's ids
  the pool sources then ask. Every live coin of an EVM or SVM chain that
  the list holds is priced so, from the token that wraps it on its own
  chain, by the owner's rule of 2026-12-30: ETH from WETH, BNB from WBNB,
  ETHW from WETHW, AVAX from WAVAX, S from wS, PLS from WPLS, POL from
  WPOL and XNT from Wrapped XNT. It keeps its own ids at MEXC, CoinGecko
  and CoinPaprika, which those three ask. A defunct coin, whose chain
  died or moved to another, names no `pools_from`, by the owner's rule of
  the same day, as its pools have too little liquidity to price it, so
  only MEXC, CoinGecko and CoinPaprika price it. The list's defunct coins
  are GLMR, whose chain, Moonbeam, died, and FTM, deprecated in favor of
  S, as its chain moved to Sonic. The list is refused, before anything is
  asked, for a `pools_from` that names no token of the list or a token
  that names no contract, or that stands beside a contract or a chain's id
  of the entry's own.
- Each row's time is in the date column: the first column whose name
  holds "date", in any letter case, and `UTC`, in capitals; or, when no
  name holds both, the first whose name holds "date". So of the columns
  `Date (local)` and `Date (UTC)`, the filler reads `Date (UTC)`. The
  time is written
  `YYYY-MM-DD HH:mm:ss`, and read in the time zone `--tz` names in full,
  such as `America/Chicago`, or in UTC, the default, with the offset the
  zone had at that time, daylight saving included.
- `--mode` names the price: `close`, the default, `high` or `low`.

### The Order of the Filler's Sources

For each row, the filler asks these sources in turn, and takes the first
price above zero one gives; an answer of 0, such as the low of a candle
with a low of 0, is no price, and the next source is asked:

- Moralis, for `--mode close`, for a token whose entry names its
  contract and Moralis's id for its chain, or names in `pools_from` a
  token whose entry does ([The Token and the Rows](#the-token-and-the-rows)),
  when a Moralis key is saved.
- GeckoTerminal, for a token whose entry names its contract and
  GeckoTerminal's id for its chain, or names in `pools_from` a token
  whose entry does.
- MEXC, CoinGecko and CoinPaprika, the sources of `getCryptoPrice`,
  each under the id the token's entry names, and passed over when the
  entry names none, as HEX on PulseChain names none at MEXC.

When none gives a price, the close of the row is asked, last, of the
[nearest candles](#the-nearest-candles-for-the-rows-no-source-priced)
before and after its time.

Moralis, CoinGecko and CoinPaprika, which each take an api key, are asked
in the order of priority for historical values the owner ranked them in
(`npm run api-keys -- rank`, or `crypto-price-fetchers-api-keys rank`
installed from npm). The two that take none go with their
family: GeckoTerminal right after Moralis, both of which read pools, and
MEXC right before the first of CoinGecko and CoinPaprika, as in
`getCryptoPrice`. With a CoinGecko key of a paid plan saved, GeckoTerminal
is asked through CoinGecko's Pro api, with that key
([GeckoTerminal](#geckoterminal)), so it is ranked as CoinGecko, right
before it, and MEXC goes right before the first source ranked as CoinGecko
or CoinPaprika: with CoinGecko ranked first, the order is
MEXC, GeckoTerminal and CoinGecko, then Moralis and CoinPaprika in their
order of priority. The rule is the Sheets script's own
(`sourcesInPriority`), which the filler runs through the script's Node
version, so a coin a sheet and the filler both price is asked of the same
sources in the same order. Until the owner ranks the keys, Moralis comes
first, so the order is the one in the list above, or, with a paid plan's
CoinGecko key, Moralis, MEXC, GeckoTerminal, CoinGecko and CoinPaprika.

A saved key is checked before any row is priced: a key its service
refuses, or a password that does not open the keys, stops the run, and
does not pass that service over.

A run keeps each price it finds for the rest of the run, and gives it
again to a row of the same token, time and mode without asking.

#### Moralis

Moralis, which takes an api key, gives a token's price at a block of its
chain. The filler asks Moralis for the block the chain had at the row's
time, then for the token's price in USD at that block. One price is not
a range, so Moralis answers close only; for a high or a low, it gives no
price, and the filler asks its other sources in their order.

#### GeckoTerminal

GeckoTerminal gives a pool's candles of each minute and
hour:

- The pools: of the first pools GeckoTerminal lists for the token, 20 by
  default (`GECKOTERMINAL_TOP_POOLS_CONSIDERED`), those that hold the
  token, the one that holds the most value in USD first. The filler asks
  them in that order for the row's candle, and takes the first it gets,
  since a token's deepest pools can stop trading while a shallower one
  goes on. What a pool traded in the last 24 hours is not read: it tells nothing of
  a past time, and a pool idle today may have the candle of the time
  asked. The filler lists the pools once a run, as they stand when it
  runs.
- The candle: from each pool in turn, that of the minute that holds the
  row's time, or, when nothing traded in that minute in that pool, so that
  GeckoTerminal made no candle of it, that of the hour that holds it; a
  pool with neither, or whose request for a candle fails, with a 401 or
  any other error, passes the row to the next. The filler asks for the
  newest candle that opened before the period's last second, and takes it
  only if it opened when the period began. The candle gives its high, low
  or close, in USD. Only when the last pool has no candle either does
  GeckoTerminal give no price, and the filler goes on to the next source.
- While the minute is not over, GeckoTerminal gives no price; while the
  hour is not over, the filler asks each pool for its minute only.
- With no CoinGecko key saved, or a Demo key, the filler asks
  GeckoTerminal's own api, back from the end of the row's minute or hour,
  and a row older than about 180 days gets no price from it. With a key of
  one of CoinGecko's paid plans, as the key store opened it for the run,
  the filler asks CoinGecko's Pro api in its place, at the same paths and
  with the key in a header, and the client sets no 180-day edge for it
  ([Prices of Tokens That Trade in Pools](architecture.md#prices-of-tokens-that-trade-in-pools)).
  At either api, a pool whose request for a candle is refused, status
  401, is passed over for the next pool, as on any other failed request.

#### MEXC, CoinGecko and CoinPaprika in the Filler

The filler runs the Sheets script's three sources, unchanged, so each
prices the same period by the same rules as in `getCryptoPrice`
([MEXC](#mexc), [CoinGecko](#coingecko), [CoinPaprika](#coinpaprika)),
with these differences:

- No source gives a message. A source whose period is not over gives no
  price, as does one whose request failed, and the filler asks the next.
  So when MEXC has no price for a time less than 12 hours ago in a UTC
  day already over, a row takes CoinPaprika's price of that day, for
  close or with a CoinPaprika key, where a cell says to ask again once
  CoinGecko's 24 hours are over.
- Without a CoinPaprika key, a run with `--mode high` or `--mode low`,
  for a token with a CoinPaprika id, says that CoinPaprika can give
  neither, and asks, before it prices anything, whether to go on without
  CoinPaprika's prices. y or yes goes on, and a row no other source
  prices gets `Error`; Enter, n or no, or an input that ends with no
  answer, stops the run with exit code 1, before any price is asked for;
  any other answer asks again.
- No lock and no 25-second limit apply: those are for cells.

#### The Nearest Candles, for the Rows No Source Priced

When no source gives a row a price, and the price asked for is the close,
by `--mode close`, or, when `--mode` is not typed, a settings file's price
target of `close`, the filler asks one more thing, last: the mean of the
closes of the nearest candles before and after the row's time. This is
the owner's rule for a trade whose own minute has no candle: the average
of the closes of the nearest candle before it and the nearest candle
after it. An average of two closes is no high and no low, so for those it
gives nothing.

- The token's entry must name its contract and GeckoTerminal's id for its
  chain. The pools are those [GeckoTerminal](#geckoterminal) reads, in its
  order, deepest first.
- Both candles come from one pool, so the two closes are prices of one
  market: of the pools in turn, the first that has both gives the price. A
  pool whose request fails, with a 401 or any other error, is passed over
  for the next.
- The candle before is the newest minute candle of the token's side of the
  pool that opened before the row's minute. The candle after is the oldest
  that opened after that minute, and whose own minute is over, since a
  candle of a minute not over can still change; a row whose pools have not
  traded since its time gets no price until a later run.
- Each candle opens no more than `GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES`
  from the row's minute, 4320 minutes, three days, as shipped, in
  crypto-price-filler's settings: the mean of two prices days apart can be
  far from the price at the row's time. A pool whose candle before opened
  longer ago gives no price, and is not asked for its candle after.
- The price is the mean of the two closes. Asked last, it never takes the
  place of a price of the row's own time, as when an order asks
  GeckoTerminal before MEXC, whose candle of the row's own minute comes
  first.
- With `--verbose`, the price names its pool, both candles' opening times
  in UTC, their closes, and how many minutes each is from the row's
  minute; each pool passed over says how far its nearest candles were.

A pool takes one request for its candle before, and, for its candle
after, one for each window of up to 1000 minutes after the row's minute:
at most five, with 4320 minutes.

### What a Row Gets

- A row with a price gets it in `$usd price`. When the row has an amount,
  in the file's column of amounts
  ([Usage of crypto-price-filler.js](../README.md#usage-of-crypto-price-fillerjs)),
  it gets that amount times the price in `$usd amount`, to eight decimal places, and the running
  total of those in `grand total ($usd)`, to six.
- A row that no source priced, nor, for the close, the
  [nearest candles](#the-nearest-candles-for-the-rows-no-source-priced),
  or whose time is after now or cannot be read, gets `Error` as its price.
- A row that holds no data, such as a "Total" row, a row with no date or
  a row after the last date the filler can read, gets a blank price, and
  stays out of the total.

### Prices Far Apart on One Day

Two prices a run gives one token on one day can lie far apart though the
token's price moved little, when they come from different sources or
pools, as when one is the close of a pool's candle at its time and
another the mean of another pool's
[nearest candles](#the-nearest-candles-for-the-rows-no-source-priced),
one of them days away. So once the file is written, the filler warns of
each UTC day on which the token's highest price is
`FAR_APART_PRICES_RATIO` times its lowest price that day, or more: 10 as
shipped, in its `config-example.json`. For each such day the warning names the lowest
and the highest price, each with its time in UTC, its row, counted from
the first below the header, and the source that gave it, and how many
times the lowest the highest is. It prints at a terminal in the colors
of a warning ([Colors](engineering.md#colors)), and changes no price and
no exit code: the prices stay as their sources gave them, for you to
check. A price backfill gives is a neighbouring row's, so the check
leaves it out. The
[Summ price filler](#5-prices-for-a-file-for-summ-the-summ-price-filler)
warns in the same way, by its own setting `farApartPricesRatio`, naming
each price by the lines of the rows it prices.

### Backfill: Prices for the Rows No Service Priced

Backfill gives each row marked `Error` a price from the rows around it,
asking no service. A run of the filler backfills at its end with
`--backfill-highest` or `--backfill-lowest`, or with `BACKFILL_HIGHEST`
or `BACKFILL_LOWEST` in the filler's `config.json` when neither flag is
typed. The backfill program, `bin/end-user/backfill.js`, does the same to
a file a run wrote. The two can never be on together.

1. Backfill finds each run of consecutive rows marked `Error`.
2. It takes the price of the nearest priced row before them and of the
   nearest after them, stepping past rows with a blank price.
3. It gives each of those rows the higher of the two prices
   (`--backfill-highest`) or the lower (`--backfill-lowest`), or, with a
   priced row on one side only, as at the start or the end of the file,
   that row's price. With a priced row on neither side, the rows keep
   `Error`.
4. It works out each row's `$usd amount` and the running total again.

A backfilled price is a neighbouring row's price, not a price at the
row's own time. The filler's help suggests the higher for tax estimates,
since it gives the higher income, and the lower for budgeting. Backfill
runs on the rows still marked `Error` after the
[nearest candles](#the-nearest-candles-for-the-rows-no-source-priced):
backfill gives a row a neighbouring row's price, while the nearest candles
read the pool's own trades near the row's time.

## 5. Prices for a File for Summ: the Summ Price Filler

The Summ price filler, `bin/end-user/summ-price-filler.js`, prices a csv
file for Summ whose rows hold many tokens, each row by its own token at its
own `Timestamp (UTC)`, and writes the file again with the reference prices
filled in USD, in the columns `Reference Price Per Unit` and
`Reference Price Currency`. Its code is in
`fetch-from-any-exchange/crypto-price-filler/summ-price-filler/`, and its
own settings in the `config.json` at that path in the folder of your own
files, laid over the `config-example.json` in its folder: `pricedTypes`, the types of rows priced,
`priceTarget`, the price taken when `--mode` is not typed, and
`farApartPricesRatio`, for the warning of
[prices far apart on one day](#prices-far-apart-on-one-day). It takes
each price from crypto-price-filler's sources, in
[their order](#the-order-of-the-fillers-sources), for the tokens
crypto-price-filler's list names. [How a run goes](architecture.md#crypto-price-filler)
is in the architecture doc. A run ends with a report, which names each row
this run gave no price by its line in the input, with why, then the
warning of the days whose prices lie far apart, when a day has them.

### The Token of a Row

The list keys each token by a symbol of its own, and two tokens may share
what a row names: `phex` and `hex`, HEX on PulseChain and on Ethereum, share
one contract, and `drkr`, `drkr-a3f3` and `drkr-d091` are three tokens
whose symbol is DRKR. So a row is matched to its token like this:

- A row that names a contract is matched by the contract and its chain,
  never by its symbol: the `geckoterminalNetwork` that
  `summ-csv/settings.json` gives the row's chain must be the token's
  `geckoterminal_network`, and the row's contract the token's `contract`, in
  any letter case on a chain of the EVM style and exactly on one of the SVM
  style.
- A row that names no contract, such as one of a chain's own coin, PLS, or
  one on no chain, is matched by its Base Currency: the token the list
  keys under that symbol in lower case, such as `pls` or `btc`.
- The currency of a reference price, such as DAI, is matched by the token
  whose contract the row's chain names for it in `referencePriceTokens`, by
  that contract and the chain, as a row that names a contract is.

A row whose token the list does not hold gets no price.

### The Price a Row Gets

Each row is planned in this order, and the first case that fits decides:

1. A reference price in a currency that the `referencePriceCurrencies` of
   `summ-csv/settings.json` do not take, USD alone as shipped, such as `25`
   `DAI`, is turned into USD, whatever the row's type. The amount is
   multiplied by the price of the token that the row's chain names for that
   currency in `referencePriceTokens`, the DAI bridged from Ethereum for
   PulseChain as shipped, at the row's time, in the price `--mode` names,
   or the settings' `priceTarget` when it is not typed, as in case 4, and
   the product is kept to 15 significant digits. When no token prices that currency on the row's
   chain, or no source gives that token's price at that time, the row's
   reference price is left out, and the report says what it was. A row
   with no amount above zero is kept, for summ-csv's check to refuse.
2. A row of a type the settings' `pricedTypes` do not name is kept as it
   is. As shipped they name income, buy, sell, outgoing-gift, airdrop,
   staking, mining and interest.
3. A row with a reference price already is kept as it is, unless the run
   is given `--overwrite`.
4. Any other row gets the price of its token at its `Timestamp (UTC)`, in
   the filler's order of sources: the high, low or close that `--mode`
   names, or, when it is not typed, the settings' `priceTarget`, `close` as
   shipped.

A row priced by the mean of the
[nearest candles](#the-nearest-candles-for-the-rows-no-source-priced),
which only the close can be, is counted apart in the report, which names
its line, since its price is one near its time rather than one at it.

A row of the fourth case that no source priced keeps its reference price:
an empty one, or, run with `--overwrite`, the USD one it had. A price is
written as a number, which summ-csv writes as plain decimal text, never in
exponent form.
