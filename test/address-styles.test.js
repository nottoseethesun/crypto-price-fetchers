/**
 * Tests for `lib/address-styles.js`: the checks of an EVM or an SVM
 * address and transaction hash, each a library's, and the style each
 * names.
 * @module test/address-styles.test
 *
 * The addresses and hashes are made up, or public contracts: HEX's on
 * PulseChain, and the wrapped-SOL mint, which X1's wrapped XNT shares.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ADDRESS_STYLES,
  STYLE_NAMES,
  canonicalAddress,
  eip55,
  isEip55Address,
  requestAddress,
  isEvmAddress,
  isEvmTransactionHash,
  isSvmAddress,
  isSvmTransactionHash,
} from "../lib/address-styles.js";
import { HASH, SVM_SIGNATURE, SVM_WALLET } from "./helpers/summ-csv-rows.js";

/** HEX's contract, in EIP-55's case. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** The wrapped-SOL mint: 32 bytes in base58. */
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

describe("isEvmAddress", () => {
  it("takes 0x and 40 hex digits in any letter case, a mixed case whose EIP-55 checksum fails among them", () => {
    assert.equal(isEvmAddress(HEX), true);
    assert.equal(isEvmAddress(HEX.toLowerCase()), true);
    assert.equal(isEvmAddress(`0x${HEX.slice(2).toUpperCase()}`), true);
    assert.equal(isEvmAddress(`0x2B${HEX.slice(4)}`), true);
  });

  it("refuses a wrong length, other digits, an ICAP address and what is no text", () => {
    assert.equal(isEvmAddress(HEX.slice(0, 41)), false);
    assert.equal(isEvmAddress(`${HEX}00`), false);
    assert.equal(isEvmAddress(`0xZZ${HEX.slice(4)}`), false);
    assert.equal(isEvmAddress(`0X${HEX.slice(2)}`), false);
    assert.equal(isEvmAddress("XE65GB6LDNXYOFTX0NSV3FUWKOWIXAMJK36"), false);
    assert.equal(isEvmAddress(undefined), false);
  });
});

describe("isEvmTransactionHash", () => {
  it("takes 0x and 64 hex digits, and refuses any other length or digit", () => {
    assert.equal(isEvmTransactionHash(HASH), true);
    assert.equal(
      isEvmTransactionHash(HASH.toUpperCase().replace("0X", "0x")),
      true,
    );
    assert.equal(isEvmTransactionHash(HASH.slice(0, 65)), false);
    assert.equal(isEvmTransactionHash(`${HASH}ab`), false);
    assert.equal(isEvmTransactionHash(`0x${"zz".repeat(32)}`), false);
    assert.equal(isEvmTransactionHash(42), false);
  });
});

describe("isSvmAddress", () => {
  it("takes base58 that decodes to 32 bytes", () => {
    assert.equal(isSvmAddress(WRAPPED_SOL), true);
    assert.equal(isSvmAddress(SVM_WALLET), true);
    assert.equal(isSvmAddress("11111111111111111111111111111111"), true);
  });

  it("refuses a character base58 leaves out, a length that decodes to other than 32 bytes, an EVM address and what is no text", () => {
    assert.equal(isSvmAddress(`${WRAPPED_SOL.slice(0, -1)}0`), false);
    assert.equal(isSvmAddress(`${WRAPPED_SOL.slice(0, -1)}O`), false);
    assert.equal(isSvmAddress(WRAPPED_SOL.slice(0, 30)), false);
    assert.equal(isSvmAddress(HEX), false);
    assert.equal(isSvmAddress(null), false);
  });
});

describe("isSvmTransactionHash", () => {
  it("takes base58 that decodes to a 64-byte signature, and refuses an address, a cut signature and an EVM hash", () => {
    assert.equal(isSvmTransactionHash(SVM_SIGNATURE), true);
    assert.equal(isSvmTransactionHash(SVM_WALLET), false);
    assert.equal(isSvmTransactionHash(SVM_SIGNATURE.slice(0, 60)), false);
    assert.equal(isSvmTransactionHash(HASH), false);
  });
});

describe("canonicalAddress and requestAddress", () => {
  it("put an EVM address in EIP-55's case, whatever case it comes in, and leave an SVM address and other text as written", () => {
    assert.equal(canonicalAddress(HEX.toLowerCase()), HEX);
    assert.equal(canonicalAddress(`0x2B${HEX.slice(4)}`), HEX);
    assert.equal(canonicalAddress(WRAPPED_SOL), WRAPPED_SOL);
    assert.equal(canonicalAddress("0x1234"), "0x1234");
    assert.equal(canonicalAddress(undefined), undefined);
  });

  it("name an EVM address in a request in lower case, and an SVM address as written", () => {
    assert.equal(requestAddress(HEX), HEX.toLowerCase());
    assert.equal(requestAddress(WRAPPED_SOL), WRAPPED_SOL);
  });
});

describe("eip55 and isEip55Address", () => {
  it("write an address in EIP-55's case, whatever case it comes in", () => {
    assert.equal(eip55(HEX.toLowerCase()), HEX);
    assert.equal(eip55(`0x${HEX.slice(2).toUpperCase()}`), HEX);
    assert.equal(eip55(`0x2B${HEX.slice(4)}`), HEX);
  });

  it("refuses, with an error, what is not 0x and 40 hex digits: another length, other digits, no text, and an ICAP address", () => {
    for (const text of [
      HEX.slice(0, 41),
      `${HEX}00`,
      "0x12",
      "",
      `0xZZ${HEX.slice(4)}`,
      "XE65GB6LDNXYOFTX0NSV3FUWKOWIXAMJK36",
    ])
      assert.throws(() => eip55(text), Error, text);
  });

  it("take only an address already in EIP-55's case", () => {
    assert.equal(isEip55Address(HEX), true);
    assert.equal(isEip55Address(HEX.toLowerCase()), false);
    assert.equal(isEip55Address(`0x2B${HEX.slice(4)}`), false);
    assert.equal(isEip55Address(WRAPPED_SOL), false);
  });
});

describe("ADDRESS_STYLES", () => {
  it("names the EVM and SVM styles, whose checks are those above, and writes only the EVM style in lower case", () => {
    assert.deepEqual(STYLE_NAMES, ["evm", "svm"]);
    assert.equal(ADDRESS_STYLES.evm.isAddress, isEvmAddress);
    assert.equal(ADDRESS_STYLES.evm.isTransactionHash, isEvmTransactionHash);
    assert.equal(ADDRESS_STYLES.svm.isAddress, isSvmAddress);
    assert.equal(ADDRESS_STYLES.svm.isTransactionHash, isSvmTransactionHash);
    const hash = `0x${"AB".repeat(32)}`;
    assert.equal(ADDRESS_STYLES.evm.canonicalAddress(HEX.toLowerCase()), HEX);
    assert.equal(
      ADDRESS_STYLES.evm.canonicalTransactionHash(hash),
      hash.toLowerCase(),
    );
    assert.equal(ADDRESS_STYLES.svm.canonicalAddress(WRAPPED_SOL), WRAPPED_SOL);
    assert.equal(ADDRESS_STYLES.svm.canonicalTransactionHash("Ab"), "Ab");
  });
});
