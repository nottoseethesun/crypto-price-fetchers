/**
 * Finds the token in crypto-price-filler's `supported-tokens.json` that a
 * row of a file for Summ is in, and the token that prices the currency a
 * row's reference price is stated in.
 * @module summ-price-filler/token-match
 *
 * What: the token list keys each token by a symbol of its own, such as
 * `phex` for HEX on PulseChain and `hex` for HEX on Ethereum, which share
 * one contract, and `drkr`, `drkr-a3f3` and `drkr-d091` for three tokens
 * whose symbol is DRKR. So a row is matched by what tells its token apart:
 *
 * 1. A row that names a contract is matched by its contract and its
 *    chain. summ-csv's settings give the chain, by Summ's name for it, its
 *    GeckoTerminal id (`geckoterminalNetwork`), which must be the token's
 *    `geckoterminal_network`, and the contract must be the token's
 *    `contract`, the two compared in their canonical form: on a chain of
 *    the EVM style, whose hex means the same in either case, in EIP-55's
 *    case, so any letter case matches; on one of the SVM style, whose
 *    base58 does not, as written (`lib/address-styles.js`). No symbol is
 *    read for such a row.
 * 2. A row that names no contract, such as one of a chain's own coin, PLS,
 *    or one on no chain, is matched by its Base Currency: the token
 *    listed under that symbol in lower case, such as `pls` or `btc`.
 * 3. A reference price's currency, such as DAI, is matched by the token
 *    whose contract the row's chain names for it in summ-csv's settings
 *    (`referencePriceTokens`), by contract and chain, as in 1.
 *
 * Each match is a token's key in the list, or the reason there is none.
 *
 * How: `tokenIndex` lists the tokens that name a contract on a network
 * one of summ-csv's chains names, each under its network and its contract
 * in the form its chain's style compares, once for the run, and lists as
 * problems a chain whose reference token the index lacks or whose style
 * does not take its contract, and two tokens under one network and
 * contract, which would make a match ambiguous: the command line stops on
 * any of them before a price is asked.
 *
 * Fit: `price-plan.js` matches each row with `tokenOfRow` and
 * `tokenOfCurrency`.
 */

import { ADDRESS_STYLES } from "../../../lib/address-styles.js";
import { isBlank } from "../../../summ-csv/values.js";

/**
 * A match: the token's key in the list, or why there is none.
 *
 * @typedef {{token: string}|{problem: string}} TokenMatch
 */

/**
 * A contract in its canonical form, in which contracts are compared and
 * named: an EVM address in EIP-55's case, an SVM address as written.
 *
 * @param {string} contract - The contract
 * @param {string} style - The chain's style, a key of `ADDRESS_STYLES`
 * @returns {string} The contract, in its canonical form
 */
function comparedContract(contract, style) {
  return ADDRESS_STYLES[style].canonicalAddress(contract);
}

/**
 * The key of a network's contract in the index.
 *
 * @param {string} network - GeckoTerminal's id for the network
 * @param {string} contract - The contract, as its style compares it
 * @returns {string} The key
 */
function indexKey(network, contract) {
  return `${network} ${contract}`;
}

/**
 * The style of each network summ-csv's chains name, by GeckoTerminal's id
 * for it.
 *
 * @param {Object<string, Object>} chains - summ-csv's chains, by Summ's name
 * @returns {Map<string, string>} Each network's style
 */
function networkStyles(chains) {
  return new Map(
    Object.values(chains)
      .filter((chain) => chain.geckoterminalNetwork !== undefined)
      .map((chain) => [chain.geckoterminalNetwork, chain.style]),
  );
}

/**
 * The problems of the chains' reference tokens: a chain that names one
 * but no GeckoTerminal id, a contract its style does not take, and a
 * contract no token of the list names on the chain's network.
 *
 * @param {Object<string, Object>} chains - summ-csv's chains, by Summ's name
 * @param {Map<string, string>} index - The tokens' keys, by network and contract
 * @returns {string[]} The problems
 */
function referenceTokenProblems(chains, index) {
  return Object.entries(chains).flatMap(([name, chain]) =>
    Object.entries(chain.referencePriceTokens ?? {}).flatMap(
      ([currency, contract]) => {
        const at = `summ-csv/settings.json → chains.${name}.referencePriceTokens.${currency}`;
        if (chain.geckoterminalNetwork === undefined)
          return [
            `${at} needs the chain's geckoterminalNetwork, by which its token is found`,
          ];
        if (!ADDRESS_STYLES[chain.style].isAddress(contract))
          return [`${at}, ${contract}, is not ${name}'s style of address`];
        const key = indexKey(
          chain.geckoterminalNetwork,
          comparedContract(contract, chain.style),
        );
        if (index.has(key)) return [];
        return [
          `${at}, ${contract}, is no token's contract on ${chain.geckoterminalNetwork} in crypto-price-filler/supported-tokens.json`,
        ];
      },
    ),
  );
}

/**
 * Lists the tokens that name a contract on a network summ-csv's chains
 * name, by network and contract, and finds the problems that would make
 * a match fail or be ambiguous.
 *
 * @param {Object<string, Object>} tokens - The token list's tokens, by key
 * @param {Object<string, Object>} chains - summ-csv's chains, by Summ's name
 * @returns {{index: Map<string, string>, problems: string[]}} The tokens' keys, by network and contract, and the problems
 */
export function tokenIndex(tokens, chains) {
  const styles = networkStyles(chains);
  const index = new Map();
  const problems = [];
  for (const [key, token] of Object.entries(tokens)) {
    const network = token.geckoterminal_network;
    if (typeof token.contract !== "string" || !styles.has(network)) continue;
    const at = indexKey(
      network,
      comparedContract(token.contract, styles.get(network)),
    );
    if (index.has(at))
      problems.push(
        `crypto-price-filler/supported-tokens.json → tokens ${index.get(at)} and ${key} both name ${token.contract} on ${network}, so a row of that contract matches neither`,
      );
    else index.set(at, key);
  }
  return {
    index,
    problems: [...problems, ...referenceTokenProblems(chains, index)],
  };
}

/**
 * Finds a row's token: by its contract and chain, or, for a row that
 * names no contract, by its Base Currency.
 *
 * @param {Object<string, string>} row - The row, by the Summ CSV writer's keys
 * @param {Object} match - What a match reads
 * @param {Object<string, Object>} match.chains - summ-csv's chains, by Summ's name
 * @param {Map<string, string>} match.index - The tokens' keys, by network and contract (`tokenIndex`)
 * @param {Object<string, Object>} match.tokens - The token list's tokens, by key
 * @returns {TokenMatch} The token, or why there is none
 */
export function tokenOfRow(row, { chains, index, tokens }) {
  if (isBlank(row.contractAddress)) {
    const symbol = row.baseCurrency.toLowerCase();
    if (Object.hasOwn(tokens, symbol)) return { token: symbol };
    return {
      problem: `the row names no contract, and crypto-price-filler/supported-tokens.json lists no token as ${symbol}`,
    };
  }
  const chain = Object.hasOwn(chains, row.blockchain)
    ? chains[row.blockchain]
    : undefined;
  if (chain === undefined)
    return {
      problem: `the row names a contract on no chain of summ-csv/settings.json, by which its token is found`,
    };
  if (chain.geckoterminalNetwork === undefined)
    return {
      problem: `summ-csv/settings.json gives ${row.blockchain} no geckoterminalNetwork, by which a contract's token is found`,
    };
  const contract = comparedContract(row.contractAddress, chain.style);
  const key = index.get(indexKey(chain.geckoterminalNetwork, contract));
  if (key !== undefined) return { token: key };
  return {
    problem: `no token in crypto-price-filler/supported-tokens.json has the contract ${contract} on ${chain.geckoterminalNetwork}`,
  };
}

/**
 * Finds the token that prices the currency a row's reference price is
 * stated in: the one the row's chain names for it in summ-csv's settings.
 *
 * @param {string} currency - The currency, such as 'DAI'
 * @param {Object<string, string>} row - The row, by the Summ CSV writer's keys
 * @param {Object} match - What a match reads
 * @param {Object<string, Object>} match.chains - summ-csv's chains, by Summ's name
 * @param {Map<string, string>} match.index - The tokens' keys, by network and contract (`tokenIndex`)
 * @returns {TokenMatch} The token, or why there is none
 */
export function tokenOfCurrency(currency, row, { chains, index }) {
  const chain = Object.hasOwn(chains, row.blockchain)
    ? chains[row.blockchain]
    : undefined;
  const named = chain?.referencePriceTokens ?? {};
  const contract = Object.hasOwn(named, currency) ? named[currency] : undefined;
  if (contract === undefined)
    return {
      problem: `summ-csv/settings.json names no token that prices ${currency} on the row's chain (referencePriceTokens)`,
    };
  const key = index.get(
    indexKey(
      chain.geckoterminalNetwork,
      comparedContract(contract, chain.style),
    ),
  );
  if (key !== undefined) return { token: key };
  return {
    problem: `no token in crypto-price-filler/supported-tokens.json has ${currency}'s contract, ${contract}, on ${chain.geckoterminalNetwork}`,
  };
}
