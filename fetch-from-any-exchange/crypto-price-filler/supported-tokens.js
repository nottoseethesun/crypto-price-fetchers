/**
 * The tokens crypto-price-filler prices, read from `supported-tokens.json`
 * in the tool's own folder, whichever folder the command runs in.
 * @module supported-tokens
 *
 * `index.js`, the command line's options in `commander.js`, and the price
 * lookup in `sources/price.js` each read the list here, so a run started
 * from the repo's top folder, or any other, finds it. The list is read with
 * `readSettingsFile` (`lib/settings-file.js`) and held to
 * `SUPPORTED_TOKENS_SCHEMA`, which names each fact a token may have, so a
 * misspelled fact or a value of the wrong kind stops the run, with every
 * problem listed; then each `pools_from` is held to the token it names
 * (`poolsFromProblems`), with every problem listed too.
 */

import path from "path";
import { fileURLToPath } from "url";
import { readSettingsFile } from "../../lib/settings-file.js";
import { KINDS } from "../../lib/settings-schema.js";

/** The path of `supported-tokens.json`, beside this file. */
export const SUPPORTED_TOKENS_PATH = fileURLToPath(
  new URL("./supported-tokens.json", import.meta.url),
);

/**
 * The symbol of the token whose pools price another, as `pools_from`
 * names it: a key of the list, in lower case.
 */
const POOLS_FROM = Object.freeze({
  type: "string",
  pattern: "^[^A-Z]+$",
  description:
    "the symbol, in lower case, of the token of the list whose pools price this one",
});

/**
 * A token's facts: its name, its ids at CoinGecko and CoinPaprika and its
 * symbol at MEXC, null where a source does not list it, a note, and, for a
 * token that trades in a chain's pools, its contract, GeckoTerminal's id
 * for its network and Moralis's id for its chain, each null where that
 * service does not list the chain. The contract is an EVM address, in any
 * letter case, which the shared reader hands on in EIP-55's case, or, on an
 * SVM chain such as Solana or X1, the token's mint, an SVM address
 * (`lib/address-styles.js`). A chain's own coin, which is no contract,
 * trades in the pools of the token that wraps it, as PLS does in WPLS's:
 * its `pools_from` names that token, whose contract and chain's ids the
 * pool sources then ask, in place of pool facts of its own.
 */
const TOKEN_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["name", "coingecko_id", "coinpaprika_id", "mexc_symbol"],
  properties: {
    name: KINDS.text,
    coingecko_id: KINDS.textOrNone,
    coinpaprika_id: KINDS.textOrNone,
    mexc_symbol: KINDS.textOrNone,
    note: KINDS.text,
    contract: KINDS.contractAddress,
    geckoterminal_network: KINDS.textOrNone,
    moralis_chain: KINDS.textOrNone,
    pools_from: POOLS_FROM,
  },
  description: "a token's facts",
});

/** The facts of a token's own pools, which a token that names `pools_from` leaves to the token it names. */
const POOL_FACTS = Object.freeze([
  "contract",
  "geckoterminal_network",
  "moralis_chain",
]);

/**
 * The problems of the tokens whose `pools_from` names the token whose
 * pools price them: it must name a token of the list that names a
 * contract, and the token that names it names none of its own pool facts,
 * so the pool sources ask one token's pools.
 *
 * @param {Object<string, Object>} tokens - The tokens, by symbol, as the schema let them through
 * @param {string} name - The list's name in a problem, such as 'crypto-price-filler/supported-tokens.json'
 * @returns {string[]} The problems
 */
export function poolsFromProblems(tokens, name) {
  const problems = [];
  for (const [symbol, token] of Object.entries(tokens)) {
    const from = token.pools_from;
    if (typeof from !== "string") continue;
    const at = `${name} → tokens.${symbol}.pools_from is ${JSON.stringify(from)}`;
    if (!Object.hasOwn(tokens, from))
      problems.push(`${at}, which is no token of the list`);
    else if (typeof tokens[from].contract !== "string")
      problems.push(`${at}, a token that names no contract, so no pools`);
    const own = POOL_FACTS.filter((fact) => Object.hasOwn(token, fact));
    if (own.length > 0)
      problems.push(
        `${name} → tokens.${symbol} names pools_from and ${own.join(" and ")}: a token that another's pools price names no pool facts of its own`,
      );
  }
  return problems;
}

/**
 * The JSON Schema of `supported-tokens.json`: the tokens, by symbol, each
 * symbol in lower case, since the command line and the price lookup look a
 * token up by its symbol in lower case, whatever case it is typed in.
 */
export const SUPPORTED_TOKENS_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["tokens"],
  properties: {
    tokens: {
      type: "object",
      propertyNames: {
        type: "string",
        pattern: "^[^A-Z]+$",
        description: "a symbol in lower case",
      },
      additionalProperties: TOKEN_SCHEMA,
      description: "the tokens, by their symbols in lower case",
    },
  },
});

/**
 * Reads `supported-tokens.json`, checked against `SUPPORTED_TOKENS_SCHEMA`.
 *
 * @param {string} [file=SUPPORTED_TOKENS_PATH] - The file to read, which a test names
 * @returns {{tokens: Object<string, Object>}} Its contents: each token's settings, by its lowercase symbol
 * @throws {Error} When the file is missing, cannot be read, is not JSON, the schema finds a problem in it, or a `pools_from` names no token whose pools can price it (`poolsFromProblems`), every problem listed; then `problems` lists each
 */
export function readSupportedTokens(file = SUPPORTED_TOKENS_PATH) {
  const name = `crypto-price-filler/${path.basename(file)}`;
  const list = readSettingsFile(file, {
    required: true,
    schema: SUPPORTED_TOKENS_SCHEMA,
    name,
  });
  const problems = poolsFromProblems(list.tokens, name);
  if (problems.length > 0)
    throw Object.assign(new Error(problems.join("\n")), { problems });
  return list;
}
