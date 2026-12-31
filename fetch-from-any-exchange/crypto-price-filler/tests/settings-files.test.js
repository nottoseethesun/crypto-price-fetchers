/**
 * Tests of the checks crypto-price-filler's settings and token list pass
 * before the tool takes them.
 * @file tests/settings-files.test.js
 *
 * `config.js` reads `config-example.json`, which must hold every setting,
 * with the owner's `config.json` laid over it, and `supported-tokens.js`
 * reads `supported-tokens.json`; each file is held to its JSON Schema
 * (`SETTINGS_SCHEMA`, `SUPPORTED_TOKENS_SCHEMA`). The tests hold the committed files to the
 * schemas, and write files of their own in a temp folder for the cases a
 * schema refuses, so the owner's `config.json` is never read.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../config.js";
import { readSupportedTokens } from "../supported-tokens.js";

/** HEX's contract on PulseChain, in EIP-55's case. */
const PHEX = "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39";

/** Wrapped PLS's contract on PulseChain, a public one, in EIP-55's case. */
const WPLS = "0xA1077a294dDE1B09bB078844df40758a5D0f9a27";

const COMMITTED = new URL("../config-example.json", import.meta.url);

/**
 * The committed list's live coins of EVM and SVM chains, each a chain's
 * own coin, which is no contract, with the token of the list that wraps it
 * on its chain, whose pools price it.
 */
const COINS_OF_EVM_AND_SVM_CHAINS = {
  eth: "weth",
  bnb: "wbnb",
  ethw: "wethw",
  avax: "wavax",
  s: "ws",
  pls: "wpls",
  pol: "wpol",
  xnt: "wxnt",
};

/**
 * The committed list's defunct coins, whose chains died or moved to
 * another, by the owner's word of 2026-12-30: GLMR, whose chain, Moonbeam,
 * died, and FTM, deprecated in favor of S, as its chain moved to Sonic.
 */
const DEFUNCT_COINS = ["glmr", "ftm"];
let folder;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "filler-settings-"));
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * Writes a file in the test's temp folder.
 *
 * @param {string} name - The file's name
 * @param {*} content - Its content, written as JSON unless a string
 * @returns {string} Its path
 */
function writeFile(name, content) {
  const file = path.join(folder, name);
  const text =
    typeof content === "string" ? content : JSON.stringify(content, null, 2);
  fs.writeFileSync(file, text);
  return file;
}

describe("config.js's settings", () => {
  it("are the committed ones when no config.json exists", () => {
    const committed = JSON.parse(fs.readFileSync(COMMITTED, "utf8"));
    expect(loadConfig({ ownFile: path.join(folder, "config.json") })).toEqual(
      committed,
    );
  });

  it("take each setting config.json holds in place of the committed one", () => {
    const ownFile = writeFile("config.json", { BACKFILL_HIGHEST: true });
    const settings = loadConfig({ ownFile });
    expect(settings.BACKFILL_HIGHEST).toBe(true);
    expect(settings.GECKOTERMINAL_TOP_POOLS_CONSIDERED).toBe(20);
  });

  it("refuse a config.json with a setting the tool does not read, or of the wrong kind, listing every problem", () => {
    const ownFile = writeFile("config.json", {
      BACKFILL_HIGEST: true,
      BACKFILL_LOWEST: "no",
      GECKOTERMINAL_TOP_POOLS_CONSIDERED: 0,
    });
    expect(() => loadConfig({ ownFile })).toThrow(
      [
        `${ownFile} → BACKFILL_HIGEST is not a setting this tool reads`,
        `${ownFile} → GECKOTERMINAL_TOP_POOLS_CONSIDERED must be a whole number above 0; it is 0`,
        `${ownFile} → BACKFILL_LOWEST must be true or false; it is "no"`,
      ].join("\n"),
    );
  });

  it("take GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES, 4320 as committed, and refuse 0, a fraction or text, in the words of the other whole numbers", () => {
    expect(
      loadConfig({ ownFile: path.join(folder, "config.json") })
        .GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES,
    ).toBe(4320);
    for (const [value, shown] of [
      [0, "0"],
      [1.5, "1.5"],
      ["three days", '"three days"'],
    ]) {
      const ownFile = writeFile("config.json", {
        GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES: value,
      });
      expect(() => loadConfig({ ownFile })).toThrow(
        `${ownFile} → GECKOTERMINAL_NEAREST_CANDLES_MAX_MINUTES must be a whole number above 0; it is ${shown}`,
      );
    }
  });

  it("take the columns a file needs from INPUT_COLUMNS, which a config.json sets whole", () => {
    expect(
      loadConfig({ ownFile: path.join(folder, "config.json") }).INPUT_COLUMNS,
    ).toEqual({
      DATES: { NAME_HOLDS: "date", PREFERRED_NAME_HOLDS: "UTC" },
      AMOUNTS: { NAME_HOLDS: "amount" },
    });
    const own = {
      DATES: { NAME_HOLDS: "when" },
      AMOUNTS: { NAME_HOLDS: "qty" },
    };
    const ownFile = writeFile("config.json", { INPUT_COLUMNS: own });
    expect(loadConfig({ ownFile }).INPUT_COLUMNS).toEqual(own);
  });

  it("refuse an INPUT_COLUMNS that lacks a column, names one the tool does not read, or gives a text of the wrong kind, listing every problem", () => {
    const ownFile = writeFile("config.json", {
      INPUT_COLUMNS: {
        DATES: { NAME_HOLDS: "" },
        PRICES: { NAME_HOLDS: "price" },
      },
    });
    expect(() => loadConfig({ ownFile })).toThrow(
      [
        `${ownFile} → INPUT_COLUMNS.AMOUNTS is missing`,
        `${ownFile} → INPUT_COLUMNS.PRICES is not a setting this tool reads`,
        `${ownFile} → INPUT_COLUMNS.DATES.NAME_HOLDS must be text that is not empty; it is ""`,
      ].join("\n"),
    );
    const notAnObject = writeFile("config.json", { INPUT_COLUMNS: "date" });
    expect(() => loadConfig({ ownFile: notAnObject })).toThrow(
      `${notAnObject} → INPUT_COLUMNS must be an object with DATES and AMOUNTS, the columns the file given to the tool needs; it is "date"`,
    );
  });

  it("refuse a PRICE_TARGET or a TIME_ZONE the tool does not take, as it refuses them typed", () => {
    const ownFile = writeFile("config.json", {
      PRICE_TARGET: "open",
      TIME_ZONE: "CDT",
    });
    expect(() => loadConfig({ ownFile })).toThrow(
      `${ownFile} → PRICE_TARGET must be one of high, low, close; it is "open"`,
    );
    expect(() => loadConfig({ ownFile })).toThrow(
      `${ownFile} → TIME_ZONE must be a time zone named in full, such as America/Chicago, or UTC; it is "CDT"`,
    );
  });

  it("refuse a config.json that is not JSON, naming the file", () => {
    const ownFile = writeFile("config.json", "{ BACKFILL_HIGHEST: true }");
    expect(() => loadConfig({ ownFile })).toThrow(
      `${ownFile} is not valid JSON: `,
    );
  });

  it("stop when the committed settings leave a setting out, naming it, so none takes its default from the code", () => {
    const { BACKFILL_LOWEST, ...committed } = JSON.parse(
      fs.readFileSync(COMMITTED, "utf8"),
    );
    expect(BACKFILL_LOWEST).toBe(false);
    const committedFile = writeFile("config-example.json", committed);
    expect(() =>
      loadConfig({ committedFile, ownFile: path.join(folder, "config.json") }),
    ).toThrow(
      "crypto-price-filler/config-example.json → BACKFILL_LOWEST is missing",
    );
  });

  it("stop when the committed settings are missing", () => {
    expect(() =>
      loadConfig({
        committedFile: path.join(folder, "config-example.json"),
        ownFile: path.join(folder, "config.json"),
      }),
    ).toThrow(/^Cannot read \S*config-example\.json: ENOENT/);
  });
});

describe("supported-tokens.json", () => {
  it("holds to its schema as committed", () => {
    expect(Object.keys(readSupportedTokens().tokens)).toContain("btc");
  });

  it("prices, as committed, each EVM or SVM chain's own coin from the pools of the token that wraps it, on the same chain, as the owner's rule of 2026-12-30 has it", () => {
    const { tokens } = readSupportedTokens();
    const wrapping = Object.fromEntries(
      Object.keys(COINS_OF_EVM_AND_SVM_CHAINS).map((coin) => [
        coin,
        tokens[coin].pools_from,
      ]),
    );
    expect(wrapping).toEqual(COINS_OF_EVM_AND_SVM_CHAINS);
    for (const [coin, wrapped] of Object.entries(wrapping)) {
      expect(tokens[wrapped].name, coin).toMatch(/^Wrapped /);
      expect(typeof tokens[wrapped].contract, coin).toBe("string");
    }
  });

  it("prices, as committed, each defunct coin by MEXC, CoinGecko and CoinPaprika alone, never by the pools, whose liquidity is too low to price it, as the owner's rule of 2026-12-30 has it", () => {
    const { tokens } = readSupportedTokens();
    for (const coin of DEFUNCT_COINS) {
      const {
        contract,
        pools_from,
        mexc_symbol,
        coingecko_id,
        coinpaprika_id,
      } = tokens[coin];
      expect({ contract, pools_from }, coin).toEqual({
        contract: undefined,
        pools_from: undefined,
      });
      expect(
        [mexc_symbol, coingecko_id, coinpaprika_id].some(
          (id) => typeof id === "string",
        ),
        coin,
      ).toBe(true);
    }
  });

  it("takes a contract in any letter case, and hands it on in EIP-55's case", () => {
    const file = writeFile("supported-tokens.json", {
      tokens: {
        phex: {
          name: "HEX on PulseChain",
          coingecko_id: null,
          coinpaprika_id: null,
          mexc_symbol: null,
          contract: PHEX.toLowerCase(),
          geckoterminal_network: "pulsechain",
          moralis_chain: null,
        },
      },
    });
    expect(readSupportedTokens(file).tokens.phex.contract).toBe(PHEX);
  });

  it("is refused with a fact no token has, a contract that is no address, or a required fact missing, listing every problem", () => {
    const file = writeFile("supported-tokens.json", {
      tokens: {
        phex: {
          name: "HEX on PulseChain",
          coingecko_id: null,
          coinpaprika_id: null,
          mexc_symbol: null,
          contract: "0x2b59",
          geckoterminal_netwerk: "pulsechain",
        },
        grc: { name: "Gridcoin", coingecko_id: "gridcoin-research" },
      },
    });
    expect(() => readSupportedTokens(file)).toThrow(
      [
        "crypto-price-filler/supported-tokens.json → tokens.phex.geckoterminal_netwerk is not a setting this tool reads",
        'crypto-price-filler/supported-tokens.json → tokens.phex.contract must be an EVM address: 0x and 40 hex digits, in any letter case, or an SVM address: base58 that decodes to 32 bytes; it is "0x2b59"',
        "crypto-price-filler/supported-tokens.json → tokens.grc.coinpaprika_id is missing",
        "crypto-price-filler/supported-tokens.json → tokens.grc.mexc_symbol is missing",
      ].join("\n"),
    );
  });

  it("takes a chain's own coin whose pools_from names the token whose pools price it, a token of the list that names a contract", () => {
    const file = writeFile("supported-tokens.json", {
      tokens: {
        wpls: {
          name: "Wrapped PLS",
          coingecko_id: null,
          coinpaprika_id: null,
          mexc_symbol: null,
          contract: WPLS,
          geckoterminal_network: "pulsechain",
          moralis_chain: null,
        },
        pls: {
          name: "PulseChain",
          coingecko_id: "pulsechain",
          coinpaprika_id: null,
          mexc_symbol: null,
          pools_from: "wpls",
        },
      },
    });
    expect(readSupportedTokens(file).tokens.pls.pools_from).toBe("wpls");
  });

  it("is refused with a pools_from that names no token of the list, or a token that names no contract, or beside pool facts of the token's own, listing every problem", () => {
    const coin = (more) => ({
      name: "A chain's own coin",
      coingecko_id: null,
      coinpaprika_id: null,
      mexc_symbol: null,
      ...more,
    });
    const file = writeFile("supported-tokens.json", {
      tokens: {
        btc: coin({}),
        one: coin({ pools_from: "wplx" }),
        two: coin({ pools_from: "btc" }),
        three: coin({
          pools_from: "wpls",
          contract: WPLS,
          geckoterminal_network: "pulsechain",
        }),
        wpls: coin({ contract: WPLS, geckoterminal_network: "pulsechain" }),
      },
    });
    expect(() => readSupportedTokens(file)).toThrow(
      [
        'crypto-price-filler/supported-tokens.json → tokens.one.pools_from is "wplx", which is no token of the list',
        'crypto-price-filler/supported-tokens.json → tokens.two.pools_from is "btc", a token that names no contract, so no pools',
        "crypto-price-filler/supported-tokens.json → tokens.three names pools_from and contract and geckoterminal_network: a token that another's pools price names no pool facts of its own",
      ].join("\n"),
    );
  });

  it("takes a token of an SVM chain, whose contract is its mint, and refuses a mint that is no SVM address", () => {
    const token = (contract) => ({
      name: "Wrapped SOL",
      coingecko_id: null,
      coinpaprika_id: null,
      mexc_symbol: null,
      contract,
      geckoterminal_network: "solana",
      moralis_chain: null,
    });
    const wrappedSol = "So11111111111111111111111111111111111111112";
    const misTyped = `${wrappedSol.slice(0, -1)}0`;

    const good = writeFile("supported-tokens.json", {
      tokens: { wsol: token(wrappedSol) },
    });
    expect(readSupportedTokens(good).tokens.wsol.contract).toBe(wrappedSol);
    const bad = writeFile("supported-tokens.json", {
      tokens: { wsol: token(misTyped) },
    });
    expect(() => readSupportedTokens(bad)).toThrow(
      `crypto-price-filler/supported-tokens.json → tokens.wsol.contract must be an EVM address: 0x and 40 hex digits, in any letter case, or an SVM address: base58 that decodes to 32 bytes; it is "${misTyped}"`,
    );
  });
});
