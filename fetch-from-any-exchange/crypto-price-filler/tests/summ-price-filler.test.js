/**
 * Tests of the Summ price filler's parts, each on its own: its settings
 * (`summ-price-filler/config.js`), the reading of a file for Summ
 * (`summ-file.js`), the match of a row to its token (`token-match.js`),
 * each row's plan and the rows once priced (`price-plan.js`), and the
 * report (`report.js`). `summ-price-filler-command-line.test.js` runs the
 * whole command line.
 * @module tests/summ-price-filler.test
 *
 * The tokens' contracts are public ones, or made up; every file a test
 * writes is in a temp folder of its own, removed after.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { summCsvText, readSummCsvSettings } from "../../../summ-csv/index.js";
import { loadSummPriceFillerConfig } from "../summ-price-filler/config.js";
import { readSummFile } from "../summ-price-filler/summ-file.js";
import {
  tokenIndex,
  tokenOfCurrency,
  tokenOfRow,
} from "../summ-price-filler/token-match.js";
import {
  applyPrices,
  lookupKey,
  lookupsOf,
  planRow,
  rowsForCheck,
} from "../summ-price-filler/price-plan.js";
import { reportLines } from "../summ-price-filler/report.js";
import { SUMM_TEMPLATE } from "./helpers/regression-runs.js";

/** HEX's contract, on Ethereum and on PulseChain alike. */
const HEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** HEX bridged from Ethereum to PulseChain. */
const BRIDGED_HEX = "0x57fde0a71132198BBeC939B98976993d8D89D225";

/** The DAI bridged from Ethereum to PulseChain. */
const BRIDGED_DAI = "0xefD766cCb38EaF1dfd701853BFCe31359239F305";

/** The wrapped-SOL mint. */
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

/** The time of the rows. */
const AT = "2026-11-20 12:00:30";

/**
 * A token of a list.
 *
 * @param {Object} more - Its contract and network
 * @returns {Object} The token
 */
function token(more = {}) {
  return {
    name: "a token",
    coingecko_id: null,
    coinpaprika_id: null,
    mexc_symbol: null,
    ...more,
  };
}

/** A token list with HEX on two chains under one contract, and a token of Solana. */
const TOKENS = Object.freeze({
  phex: token({ contract: HEX, geckoterminal_network: "pulsechain" }),
  hex: token({ contract: HEX, geckoterminal_network: "eth" }),
  ehex: token({ contract: BRIDGED_HEX, geckoterminal_network: "pulsechain" }),
  edai: token({ contract: BRIDGED_DAI, geckoterminal_network: "pulsechain" }),
  wsol: token({ contract: WRAPPED_SOL, geckoterminal_network: "solana" }),
  pls: token(),
});

/** summ-csv's chains, as shipped. */
const CHAINS = readSummCsvSettings().chains;

/** The matching's index of `TOKENS`. */
const { index: INDEX } = tokenIndex(TOKENS, CHAINS);

/** What a plan reads. */
const CONTEXT = Object.freeze({
  pricedTypes: ["income", "buy"],
  overwrite: false,
  fiat: ["USD"],
  chains: CHAINS,
  index: INDEX,
  tokens: TOKENS,
});

/**
 * A row of a file, as `readSummFile` keys it.
 *
 * @param {Object} [cells] - The cells the row holds
 * @returns {Object<string, string>} The row
 */
function row(cells = {}) {
  return {
    timestamp: AT,
    type: "income",
    baseCurrency: "HEX",
    baseAmount: "1",
    quoteCurrency: "",
    quoteAmount: "",
    feeCurrency: "",
    feeAmount: "",
    from: "0x2222222222222222222222222222222222222222",
    to: "0x1111111111111111111111111111111111111111",
    blockchain: "pulsechain",
    id: `0x${"ab".repeat(32)}`,
    description: "",
    referencePrice: "",
    referencePriceCurrency: "",
    contractAddress: HEX.toLowerCase(),
    ...cells,
  };
}

/** The temp folders the tests made. */
const folders = [];

afterEach(() => {
  for (const folder of folders.splice(0))
    fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * Writes a file in a temp folder of its own.
 *
 * @param {string} name - Its name
 * @param {string} text - Its text
 * @returns {string} Its path
 */
function writeFile(name, text) {
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "summ-price-filler-parts-"),
  );
  folders.push(folder);
  const file = path.join(folder, name);
  fs.writeFileSync(file, text);
  return file;
}

describe("loadSummPriceFillerConfig", () => {
  it("reads the committed settings: eight types priced, the close, and a warning of a token's prices 10 or more times apart on one day", () => {
    const missing = path.join(os.tmpdir(), "no-such-folder", "config.json");
    expect(loadSummPriceFillerConfig({ ownFile: missing })).toEqual({
      pricedTypes: [
        "income",
        "buy",
        "sell",
        "outgoing-gift",
        "airdrop",
        "staking",
        "mining",
        "interest",
      ],
      priceTarget: "close",
      farApartPricesRatio: 10,
    });
  });

  it("lays the owner's settings over them, and refuses a type Summ does not take, a type twice or a key it does not read", () => {
    const own = writeFile(
      "config.json",
      JSON.stringify({ priceTarget: "high" }),
    );
    expect(loadSummPriceFillerConfig({ ownFile: own }).priceTarget).toBe(
      "high",
    );
    const bad = writeFile(
      "config.json",
      JSON.stringify({
        pricedTypes: ["income", "income", "recieve"],
        mode: "x",
      }),
    );
    expect(() => loadSummPriceFillerConfig({ ownFile: bad })).toThrow(
      [
        `${bad} → mode is not a setting this tool reads`,
        `${bad} → pricedTypes[2] must be a type Summ's csv import takes; it is "recieve"`,
        `${bad} → pricedTypes must be a list of one or more of the types Summ's csv import takes, each once; it is ["income","income","recieve"]`,
      ].join("\n"),
    );
  });
});

describe("readSummFile", () => {
  const header = fs.readFileSync(SUMM_TEMPLATE, "utf8").split("\n")[0];

  it("gives the header as the file writes it, and each row keyed by summ-csv's keys with the line it ends on", () => {
    const file = writeFile(
      "in.csv",
      `\uFEFF${header}\n${AT},income,HEX,1,,,,,a,b,pulsechain,c,"fees, collected",,,d\n\n${AT},buy,PLS,2,,,,,a,b,pulsechain,e,"two\nlines",,,\n`,
    );
    const { header: read, rows } = readSummFile(file);

    expect(read).toBe(header);
    expect(rows.map(({ line }) => line)).toEqual([2, 5]);
    expect(rows[0].row).toMatchObject({
      timestamp: AT,
      type: "income",
      description: "fees, collected",
      contractAddress: "d",
      referencePrice: "",
    });
    expect(rows[1].row.description).toBe("two\nlines");
  });

  it("refuses a header that is not Summ's, a row of more or fewer cells, and a file with no row", () => {
    const notSumm = writeFile(
      "in.csv",
      "date (UTC),amount\n2026-11-20 12:00:30,1\n",
    );
    expect(() => readSummFile(notSumm)).toThrow(
      /names a column Summ's import does not have/,
    );
    const short = writeFile("in.csv", `${header}\n${AT},income,HEX\n`);
    expect(() => readSummFile(short)).toThrow(
      /cannot be read as a csv file: .*line 2/,
    );
    const empty = writeFile("in.csv", `${header}\n`);
    expect(() => readSummFile(empty)).toThrow(/holds no row below its header/);
  });
});

describe("tokenIndex", () => {
  it("finds no problem in the shipped chains with a list that holds their reference tokens", () => {
    expect(tokenIndex(TOKENS, CHAINS).problems).toEqual([]);
  });

  it("finds two tokens under one contract on a network, and a reference token missing, of the wrong style, or on a chain with no GeckoTerminal id", () => {
    const tokens = {
      phex: TOKENS.phex,
      again: token({
        contract: HEX.toLowerCase(),
        geckoterminal_network: "pulsechain",
      }),
    };
    const chains = {
      pulsechain: { ...CHAINS.pulsechain },
      solana: { ...CHAINS.solana, referencePriceTokens: { USDC: BRIDGED_DAI } },
      nowhere: {
        ownCoin: "NOW",
        style: "evm",
        referencePriceTokens: { DAI: BRIDGED_DAI },
      },
    };
    expect(tokenIndex(tokens, chains).problems).toEqual([
      `crypto-price-filler/supported-tokens.json → tokens phex and again both name ${HEX.toLowerCase()} on pulsechain, so a row of that contract matches neither`,
      `summ-csv/settings.json → chains.pulsechain.referencePriceTokens.DAI, ${BRIDGED_DAI}, is no token's contract on pulsechain in crypto-price-filler/supported-tokens.json`,
      `summ-csv/settings.json → chains.solana.referencePriceTokens.USDC, ${BRIDGED_DAI}, is not solana's style of address`,
      "summ-csv/settings.json → chains.nowhere.referencePriceTokens.DAI needs the chain's geckoterminalNetwork, by which its token is found",
    ]);
  });
});

describe("tokenOfRow", () => {
  it("matches a contract on its chain in any letter case on an EVM chain, never by the symbol", () => {
    expect(tokenOfRow(row(), CONTEXT)).toEqual({ token: "phex" });
    expect(tokenOfRow(row({ contractAddress: HEX }), CONTEXT)).toEqual({
      token: "phex",
    });
    expect(
      tokenOfRow(row({ contractAddress: BRIDGED_HEX.toLowerCase() }), CONTEXT),
    ).toEqual({ token: "ehex" });
  });

  it("matches a contract on an SVM chain exactly, as base58 tells its cases apart", () => {
    const solanaRow = row({
      blockchain: "solana",
      contractAddress: WRAPPED_SOL,
    });
    expect(tokenOfRow(solanaRow, CONTEXT)).toEqual({ token: "wsol" });
    expect(
      tokenOfRow({ ...solanaRow, blockchain: "solana-v2" }, CONTEXT),
    ).toEqual({
      token: "wsol",
    });
    expect(
      tokenOfRow(
        { ...solanaRow, contractAddress: WRAPPED_SOL.toLowerCase() },
        CONTEXT,
      ),
    ).toEqual({
      problem: `no token in crypto-price-filler/supported-tokens.json has the contract ${WRAPPED_SOL.toLowerCase()} on solana`,
    });
  });

  it("matches a row with no contract, such as the chain's own coin, by its Base Currency", () => {
    expect(
      tokenOfRow(row({ baseCurrency: "PLS", contractAddress: "" }), CONTEXT),
    ).toEqual({ token: "pls" });
    expect(
      tokenOfRow(row({ baseCurrency: "SOL", contractAddress: "" }), CONTEXT),
    ).toEqual({
      problem:
        "the row names no contract, and crypto-price-filler/supported-tokens.json lists no token as sol",
    });
  });

  it("says why a row with a contract has no token: no chain, a chain with no GeckoTerminal id, or no token of that contract", () => {
    expect(tokenOfRow(row({ blockchain: "" }), CONTEXT).problem).toMatch(
      /names a contract on no chain of summ-csv\/settings.json/,
    );
    const chains = { ...CHAINS, bare: { ownCoin: "B", style: "evm" } };
    expect(
      tokenOfRow(row({ blockchain: "bare" }), { ...CONTEXT, chains }).problem,
    ).toBe(
      "summ-csv/settings.json gives bare no geckoterminalNetwork, by which a contract's token is found",
    );
    expect(
      tokenOfRow(row({ contractAddress: `0x${"5".repeat(40)}` }), CONTEXT),
    ).toEqual({
      problem: `no token in crypto-price-filler/supported-tokens.json has the contract 0x${"5".repeat(40)} on pulsechain`,
    });
  });
});

describe("tokenOfCurrency", () => {
  it("finds the token the row's chain names for the currency, and says when there is none", () => {
    expect(tokenOfCurrency("DAI", row(), CONTEXT)).toEqual({ token: "edai" });
    for (const currency of ["USDC", "constructor"])
      expect(tokenOfCurrency(currency, row(), CONTEXT)).toEqual({
        problem: `summ-csv/settings.json names no token that prices ${currency} on the row's chain (referencePriceTokens)`,
      });
    expect(
      tokenOfCurrency("DAI", row({ blockchain: "solana" }), CONTEXT).problem,
    ).toMatch(/names no token that prices DAI/);
  });
});

describe("planRow", () => {
  it("turns a reference price in another currency into USD, whatever the row's type", () => {
    for (const type of ["buy", "send"])
      expect(
        planRow(
          row({ type, referencePrice: "25", referencePriceCurrency: "DAI" }),
          CONTEXT,
        ),
      ).toEqual({
        action: "convert",
        token: "edai",
        amount: "25",
        currency: "DAI",
      });
  });

  it("leaves out a reference price whose currency no token prices, and keeps one with no amount for summ-csv to refuse", () => {
    expect(
      planRow(
        row({ referencePrice: "3", referencePriceCurrency: "EUR" }),
        CONTEXT,
      ),
    ).toEqual({
      action: "unpriced",
      problem:
        "summ-csv/settings.json names no token that prices EUR on the row's chain (referencePriceTokens); its reference price, 3 EUR, is left out",
      clear: true,
    });
    expect(
      planRow(
        row({ referencePrice: "", referencePriceCurrency: "DAI" }),
        CONTEXT,
      ),
    ).toEqual({ action: "keep", why: "unreadable" });
  });

  it("keeps a row of a type not priced, and one priced already, unless the run replaces it", () => {
    expect(planRow(row({ type: "send" }), CONTEXT)).toEqual({
      action: "keep",
      why: "type",
    });
    const priced = row({
      referencePrice: "0.01",
      referencePriceCurrency: "USD",
    });
    expect(planRow(priced, CONTEXT)).toEqual({ action: "keep", why: "priced" });
    expect(planRow(priced, { ...CONTEXT, overwrite: true })).toEqual({
      action: "price",
      token: "phex",
    });
  });

  it("prices a row by its token, or gives the reason it has none", () => {
    expect(planRow(row(), CONTEXT)).toEqual({ action: "price", token: "phex" });
    expect(
      planRow(row({ contractAddress: `0x${"5".repeat(40)}` }), CONTEXT),
    ).toMatchObject({
      action: "unpriced",
      clear: false,
    });
  });
});

describe("rowsForCheck and lookupsOf", () => {
  const entries = [
    { line: 2, row: row() },
    {
      line: 3,
      row: row({ referencePrice: "25", referencePriceCurrency: "DAI" }),
    },
    {
      line: 4,
      row: row({ referencePrice: "3", referencePriceCurrency: "EUR" }),
    },
    { line: 5, row: row({ type: "buy" }) },
  ];
  const plans = entries.map((entry) => planRow(entry.row, CONTEXT));

  it("states a price to turn into USD in USD and leaves out one to leave out, for summ-csv's check", () => {
    const rows = rowsForCheck(entries, plans);
    expect(rows[1]).toMatchObject({
      referencePrice: "25",
      referencePriceCurrency: "USD",
    });
    expect(rows[2]).toMatchObject({
      referencePrice: "",
      referencePriceCurrency: "",
    });
    expect(rows[0]).toBe(entries[0].row);
  });

  it("asks each token's price at each time once, and keeps the lines of the rows that ask it", () => {
    expect([...lookupsOf(entries, plans).values()]).toEqual([
      { token: "phex", timestamp: AT, lines: [2, 5] },
      { token: "edai", timestamp: AT, lines: [3] },
    ]);
  });
});

describe("applyPrices", () => {
  it("writes each price in USD, a DAI price times DAI's, and leaves a row no source priced as it was", () => {
    const entries = [
      { line: 2, row: row() },
      {
        line: 3,
        row: row({ referencePrice: "25", referencePriceCurrency: "DAI" }),
      },
      { line: 4, row: row({ type: "send" }) },
      { line: 5, row: row({ contractAddress: BRIDGED_HEX }) },
      {
        line: 6,
        row: row({ referencePrice: "3", referencePriceCurrency: "EUR" }),
      },
    ];
    const plans = entries.map((entry) => planRow(entry.row, CONTEXT));
    const prices = new Map([
      [
        lookupKey("phex", AT),
        { price: 1.03414661378681e-7, source: "GeckoTerminal" },
      ],
      [lookupKey("edai", AT), { price: 0.9998, source: "CoinGecko" }],
      [lookupKey("ehex", AT), { price: null, source: null }],
    ]);
    const { rows, outcomes } = applyPrices(entries, plans, prices);

    expect(
      rows.map((one) => [one.referencePrice, one.referencePriceCurrency]),
    ).toEqual([
      [1.03414661378681e-7, "USD"],
      [24.995, "USD"],
      ["", ""],
      ["", ""],
      ["", ""],
    ]);
    expect(outcomes).toEqual([
      { line: 2, result: "priced", source: "GeckoTerminal" },
      { line: 3, result: "converted", source: "CoinGecko", currency: "DAI" },
      { line: 4, result: "kept", why: "type" },
      {
        line: 5,
        result: "unpriced",
        problem: `no source gave a price above zero for ehex at ${AT} UTC`,
      },
      {
        line: 6,
        result: "unpriced",
        problem:
          "summ-csv/settings.json names no token that prices EUR on the row's chain (referencePriceTokens); its reference price, 3 EUR, is left out",
      },
    ]);
    const header = fs.readFileSync(SUMM_TEMPLATE, "utf8").split("\n")[0];
    expect(summCsvText([rows[0]], header)).toContain(
      ",0.000000103414661378681,USD,",
    );
  });

  it("leaves out a DAI price when DAI has no price then, and keeps a USD price given when no source gives another", () => {
    const entries = [
      {
        line: 2,
        row: row({ referencePrice: "25", referencePriceCurrency: "DAI" }),
      },
      {
        line: 3,
        row: row({ referencePrice: "0.01", referencePriceCurrency: "USD" }),
      },
    ];
    const plans = entries.map((entry) =>
      planRow(entry.row, { ...CONTEXT, overwrite: true }),
    );
    const prices = new Map([
      [lookupKey("edai", AT), { price: null, source: null }],
      [lookupKey("phex", AT), { price: null, source: null }],
    ]);
    const { rows, outcomes } = applyPrices(entries, plans, prices);

    expect(
      rows.map((one) => [one.referencePrice, one.referencePriceCurrency]),
    ).toEqual([
      ["", ""],
      ["0.01", "USD"],
    ]);
    expect(outcomes[0].problem).toBe(
      `no source gave a price above zero for edai, which prices DAI, at ${AT} UTC; its reference price, 25 DAI, is left out`,
    );
  });
});

describe("reportLines", () => {
  it("counts the rows by outcome and source, names each row this run gave no price by its line, and leaves out a part with none", () => {
    expect(
      reportLines([
        { line: 2, result: "priced", source: "GeckoTerminal" },
        { line: 3, result: "priced", source: "CoinGecko" },
        { line: 4, result: "priced", source: "GeckoTerminal" },
        { line: 5, result: "kept", why: "priced" },
        { line: 6, result: "unpriced", problem: "no source had a price" },
      ]),
    ).toEqual([
      "Read 5 rows, 4 rows of them to price.",
      "Priced: 3 rows, by source:",
      "  GeckoTerminal: 2",
      "  CoinGecko: 1",
      "Given no price by this run: 1 row:",
      "  line 6: no source had a price",
      "Kept as they were: 1 row:",
      "  with a reference price already: 1",
    ]);
  });
});
