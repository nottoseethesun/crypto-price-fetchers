# The last section of the User Manual of the Crypto Price Fetchers menu

This file holds the section that ends the page the User Manual item of the
Crypto Price Fetchers menu shows. `help-page.js`, beside this file, turns
the section between the two markers below into the page's last part. A
test holds its list to `CURRENT_CHAINS`, the table of chains in
`crypto-price-fetchers/src/crypto-price-fetchers-current.gs`.

<!-- HELP START -->
## Canonical Blockchain Names

The chains the Ranked Price Services know, by the name the first argument
of `getTokenCurrentPrice` or `getTokenCurrentFDV` gives each:

- Ethereum: `ether`
- PulseChain: `pulse`
- BNB Smart Chain: `bsc`
- Base: `base`
- Polygon: `polygon`
- Arbitrum One: `arbitrum`
- Avalanche C-Chain: `avalanche`
- OP Mainnet: `optimism`
- Solana: `solana`
- X1: `x1`

On each of these chains but X1, DexTools, DEX Screener, CoinGecko and
Moralis can price an address. On X1, x1.ninja prices a pool the cell
names. On another chain DexTools names, only DexTools prices an address.
A symbol with no address is priced only by CoinGecko and CoinPaprika, by
its ids in the token list. Moralis is asked only when a Moralis key is
saved, and a service that cannot price what the cell names is skipped.
<!-- HELP END -->
