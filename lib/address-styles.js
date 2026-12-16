/**
 * The styles of a blockchain's addresses and transaction hashes, EVM and
 * SVM, and the checks that tell a valid one, each made by a library.
 * @module lib/address-styles
 *
 * What: a blockchain writes its addresses and transaction hashes in the
 * style of its virtual machine, the program that runs its contracts.
 *
 * - EVM, Ethereum's virtual machine, as on Ethereum and PulseChain: an
 *   address is 0x and 40 hex digits, which name 20 bytes, and a
 *   transaction hash is 0x and 64 hex digits, 32 bytes. An address may be
 *   written in mixed case, the case EIP-55's checksum gives its letters,
 *   or in one case; the check here takes it in any case, the checksum
 *   unread.
 * - SVM, Solana's virtual machine, as on Solana and X1: both are base58
 *   text. An address is a public key of 32 bytes, and a transaction is
 *   named by its first signature, of 64 bytes.
 *
 * An address has one canonical form, the only one a tool holds, compares,
 * logs or writes, into which it puts an address the moment it reads one,
 * from a cell, a command line, a file, a settings file, a caller or a
 * service's answer (`canonicalAddress`): an EVM address in EIP-55's case;
 * an SVM address as written, since base58 spells each address one way, its
 * `a` and `A` being different characters. A request to a service names an
 * EVM address in lower case, the form the services keep it in
 * (`requestAddress`). A transaction hash's canonical form is in lower case
 * for EVM, and as written for SVM.
 *
 * `ADDRESS_STYLES` holds each style by its name, `evm` or `svm`: its check
 * of an address and of a transaction hash, the words a refusal names each
 * by, and the canonical form of each. `STYLE_NAMES` lists the names.
 * `eip55` writes an EVM address in the case EIP-55 gives it, and
 * `isEip55Address` says whether a text is an EVM address in that case.
 *
 * How: each check is a library's. The modules of ethers 5,
 * `@ethersproject/address` and `@ethersproject/bytes`, check an EVM
 * address (`isAddress`), once the text is 0x and 40 hex digits, since
 * `isAddress` would also take an address in ICAP's form, handed it in
 * lower case, so that its case is not read as a checksum; check a hash's
 * 32 bytes (`isHexString`); and write EIP-55's case (`getAddress`).
 * `@solana/addresses` and `@solana/keys` check that base58 text decodes
 * to a 32-byte address (`isAddress`) or to a 64-byte signature
 * (`isSignature`).
 *
 * Fit: the Summ CSV writer holds the hashes and addresses of a row to its
 * chain's style, and writes each in its canonical form
 * (`summ-csv/rules.js`, `summ-csv/index.js`); the shared settings reader
 * puts each EVM address of a settings file in EIP-55's case before the
 * file is checked, so the formats `eip55-address` and `svm-address` check
 * canonical text (`lib/settings-file.js`, `lib/settings-schema.js`); the
 * Summ price filler compares a row's contract with a token's in their
 * canonical form (crypto-price-filler's `summ-price-filler/token-match.js`);
 * the price clients of `dex-prices/` hold every address in its canonical
 * form and ask in the request's form; the Sheets functions of current
 * prices read `isEvmAddress`, `isSvmAddress`, `canonicalAddress` and
 * `requestAddress` as the global `ADDRESS_CHECKS`, which the build compiles into the sheet's file and the
 * runner hands the Node version
 * (`build/tools/apps-script-build/script-libraries.js`); and the check of
 * the repo's tracked files for EVM addresses writes each in EIP-55's case
 * with `eip55` (`lib/repo-checks.js`).
 */

import {
  getAddress,
  isAddress as isEthersAddress,
} from "@ethersproject/address";
import { isHexString } from "@ethersproject/bytes";
import { isAddress as isSolanaAddress } from "@solana/addresses";
import { isSignature as isSolanaSignature } from "@solana/keys";

/** An EVM address's shape: 0x and 40 hex digits, in any case. */
const EVM_ADDRESS_SHAPE = /^0x[0-9a-fA-F]{40}$/;

/** The bytes of an EVM transaction hash. */
const EVM_HASH_BYTES = 32;

/**
 * Whether a text is a valid EVM address: 0x and 40 hex digits, in any
 * letter case. Its case is not read as EIP-55's checksum, so a mixed case
 * whose checksum fails is taken too; a tool that takes it writes it in one
 * case.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is one
 */
export function isEvmAddress(text) {
  return (
    typeof text === "string" &&
    EVM_ADDRESS_SHAPE.test(text) &&
    isEthersAddress(text.toLowerCase())
  );
}

/**
 * Whether a text is a valid EVM transaction hash: 0x and 64 hex digits.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is one
 */
export function isEvmTransactionHash(text) {
  return typeof text === "string" && isHexString(text, EVM_HASH_BYTES);
}

/**
 * Whether a text is a valid SVM address: base58 that decodes to 32 bytes.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is one
 */
export function isSvmAddress(text) {
  return typeof text === "string" && isSolanaAddress(text);
}

/**
 * Whether a text is a valid SVM transaction signature: base58 that
 * decodes to 64 bytes.
 *
 * `isSignature` throws for text of a signature's length that holds a
 * character base58 leaves out, such as an EVM hash's 0x, where
 * `@solana/addresses`' `isAddress` answers false, so that throw is read
 * as no signature.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is one
 */
export function isSvmTransactionHash(text) {
  if (typeof text !== "string") return false;
  try {
    return isSolanaSignature(text);
  } catch {
    return false;
  }
}

/**
 * Writes an EVM address as EIP-55 says: each letter of its hex digits in
 * the case its checksum gives.
 *
 * @param {string} address - An EVM address, 0x and 40 hex digits, in any case
 * @returns {string} The address in EIP-55's case
 * @throws {Error} When it is not 0x and 40 hex digits
 */
export function eip55(address) {
  return getAddress(address.toLowerCase());
}

/**
 * Whether a text is an EVM address written in EIP-55's case.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is one
 */
export function isEip55Address(text) {
  return isEvmAddress(text) && eip55(text) === text;
}

/**
 * An address in its canonical form: an EVM address in EIP-55's case; any
 * other text as given, an SVM address among them, since base58 spells each
 * address one way.
 *
 * @param {*} text - The address, in any case
 * @returns {*} The address in its canonical form, or the text as given when it is no EVM address
 */
export function canonicalAddress(text) {
  return isEvmAddress(text) ? eip55(text) : text;
}

/**
 * An address as a request to a service names it: an EVM address in lower
 * case, the form the services keep it in; any other text as given.
 *
 * @param {*} text - The address, in its canonical form
 * @returns {*} The address as the request names it
 */
export function requestAddress(text) {
  return isEvmAddress(text) ? text.toLowerCase() : text;
}

/**
 * An EVM transaction hash in its canonical form: in lower case.
 *
 * @param {*} text - The hash, in any case
 * @returns {*} The hash in lower case, or the text as given when it is no EVM transaction hash
 */
function canonicalEvmTransactionHash(text) {
  return isEvmTransactionHash(text) ? text.toLowerCase() : text;
}

/**
 * Text as written: the canonical form of an SVM address or signature.
 *
 * @param {*} text - The text
 * @returns {*} The same text
 */
function asWritten(text) {
  return text;
}

/**
 * The styles of addresses and transaction hashes, by name: each one's
 * checks, its words for each in a refusal, and the canonical form of each.
 */
export const ADDRESS_STYLES = Object.freeze({
  evm: Object.freeze({
    isAddress: isEvmAddress,
    isTransactionHash: isEvmTransactionHash,
    addressWords: "an EVM address: 0x and 40 hex digits, in any letter case",
    transactionHashWords: "an EVM transaction hash: 0x and 64 hex digits",
    canonicalAddress,
    canonicalTransactionHash: canonicalEvmTransactionHash,
  }),
  svm: Object.freeze({
    isAddress: isSvmAddress,
    isTransactionHash: isSvmTransactionHash,
    addressWords: "an SVM address: base58 that decodes to 32 bytes",
    transactionHashWords:
      "an SVM transaction signature: base58 that decodes to 64 bytes",
    canonicalAddress: asWritten,
    canonicalTransactionHash: asWritten,
  }),
});

/** The names of the styles: `evm` and `svm`. */
export const STYLE_NAMES = Object.freeze(Object.keys(ADDRESS_STYLES));
