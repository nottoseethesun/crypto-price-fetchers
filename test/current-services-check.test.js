/**
 * Tests of `util/dev-tools/current-services-check.js`, the developer's
 * check of getTokenCurrentPrice and getTokenCurrentFDV against the real
 * price services, here against a stand-in web, so no test asks an outside
 * service: what it prints for each token and value, the marks, the
 * requests of a service that gave no number, the waits, the services and
 * tokens its options name, and the options it refuses.
 * @module test/current-services-check.test
 *
 * Each run opens the current-price script through its Node version, in
 * the runner's worker, once for each service asked, with a stand-in fetch
 * that answers DEX Screener, CoinGecko and CoinPaprika by host
 * (`helpers/stand-in-web.js`), a sleep that keeps each wait and returns at
 * once, and output kept for the test (`helpers/captured-output.js`).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runCommandLine } from "../util/dev-tools/current-services-check.js";
import { capturedOutput } from "./helpers/captured-output.js";
import { standInFetch } from "./helpers/stand-in-web.js";

/** USDC's contract on Ethereum. */
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

/** Wrapped Ether's contract on Ethereum. */
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";

/**
 * Answers each service by its host, a service the test gives no answer
 * with a 404.
 *
 * @param {Object<string, function(string): *>} answers - Each service's answer to a url, by its name: `dexscreener`, `coingecko` or `coinpaprika`
 * @returns {function({url: string}): *} The answer (`standInFetch`)
 */
function answering(answers) {
  const hosts = {
    "api.dexscreener.com": answers.dexscreener,
    "api.coingecko.com": answers.coingecko,
    "api.coinpaprika.com": answers.coinpaprika,
  };
  return ({ url }) => hosts[new URL(url).host]?.(url) ?? null;
}

/**
 * A stand-in DEX Screener, whose one pair of USDC on Ethereum, against
 * WETH, gives the price and the FDV.
 *
 * @param {number} price - USDC's price in USD
 * @param {number} fdv - USDC's FDV in USD
 * @returns {function(string): *} The answer to a url
 */
function dexScreenerOfUsdc(price, fdv) {
  return (url) =>
    new URL(url).pathname.startsWith("/tokens/v1/ethereum/")
      ? [
          {
            baseToken: { address: USDC },
            quoteToken: { address: WETH },
            priceUsd: String(price),
            priceNative: "0.0007",
            liquidity: { usd: 100000000 },
            fdv,
          },
        ]
      : null;
}

/**
 * A stand-in CoinGecko that gives a price and an FDV however it is asked:
 * by a coin's id, or by a token's address.
 *
 * @param {number} price - The price in USD
 * @param {number} fdv - The FDV in USD
 * @returns {function(string): *} The answer to a url
 */
function coinGeckoOf(price, fdv) {
  return (url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/coins/markets")) {
      return [{ current_price: price, fully_diluted_valuation: fdv }];
    }
    if (pathname.includes("/simple/token_price/")) {
      return { [USDC.toLowerCase()]: { usd: price } };
    }
    if (pathname.includes("/contract/")) {
      return { market_data: { fully_diluted_valuation: { usd: fdv } } };
    }
    return null;
  };
}

/**
 * Runs the check's command line against the stand-in web.
 *
 * @param {string[]} args - The arguments after the program
 * @param {function({url: string}): *} answer - The stand-in web's answer (`standInFetch`)
 * @returns {Promise<{exitCode: number, stdout: string, stderr: string, urls: string[], waits: number[]}>} What it did: its exit code, what it printed, the urls it asked and the waits it made
 */
async function run(args, answer) {
  const stdout = capturedOutput();
  const stderr = capturedOutput();
  const fetch = standInFetch(answer);
  const waits = [];
  const exitCode = await runCommandLine(
    ["node", "current-services-check.js", ...args],
    {
      fetch,
      sleep: async (milliseconds) => {
        waits.push(milliseconds);
      },
      stdout,
      stderr,
    },
  );
  return {
    exitCode,
    stdout: stdout.text,
    stderr: stderr.text,
    urls: fetch.requests.map((request) => request.url),
    waits,
  };
}

describe("util/dev-tools/current-services-check.js", () => {
  it("prints, for each value of each token, each service's number side by side and their spread, waits each service's pause after a call that sent a request, and exits 0 when no line is marked", async () => {
    const result = await run(
      ["--case", "usdc, ethereum", "--service", "dexscreener", "coingecko"],
      answering({
        dexscreener: dexScreenerOfUsdc(1.001, 45e9),
        coingecko: coinGeckoOf(0.9995, 68.8e9),
      }),
    );
    assert.equal(result.exitCode, 0, result.stderr);
    const lines = result.stdout.trimEnd().split("\n");
    assert.equal(lines.length, 2, result.stdout);
    assert.match(
      lines[0],
      /^USDC, Ethereum +price +dexscreener 1\.001 +coingecko 0\.9995 +spread 1\.002$/,
    );
    assert.match(
      lines[1],
      /^USDC, Ethereum +fdv +dexscreener 45\.000B +coingecko 68\.800B +spread 1\.529$/,
    );
    assert.equal(
      result.stderr,
      "Asking dexscreener for 1 tokens' price and FDV\nAsking coingecko for 1 tokens' price and FDV\n",
    );
    assert.deepEqual(result.waits, [1200, 1200, 15000, 15000]);
  });

  it("marks a price line whose prices lie more than 5% apart, or a stablecoin's more than 2% from $1, and exits 2", async () => {
    const result = await run(
      ["--case", "usdc, ethereum", "--service", "dexscreener", "coingecko"],
      answering({
        dexscreener: dexScreenerOfUsdc(1.1, 45e9),
        coingecko: coinGeckoOf(1, 45e9),
      }),
    );
    assert.equal(result.exitCode, 2, result.stderr);
    assert.match(
      result.stdout,
      /^USDC, Ethereum +price .* spread 1\.100 ⚠ prices more than 5% apart ⚠ a price more than 2% from \$1$/m,
    );
    assert.match(result.stdout, /^USDC, Ethereum +fdv .* spread 1\.000$/m);
  });

  it("prints, under a line, the requests of a service that gave no number, with their urls and statuses, and marks nothing for it", async () => {
    const result = await run(
      ["--case", "usdc, ethereum", "--service", "dexscreener", "coingecko"],
      answering({
        dexscreener: dexScreenerOfUsdc(1.001, 45e9),
        coingecko: () => ({ status: 429, text: "{}" }),
      }),
    );
    assert.equal(result.exitCode, 0, result.stderr);
    const lines = result.stdout.trimEnd().split("\n");
    assert.equal(lines.length, 4, result.stdout);
    assert.match(
      lines[0],
      /^USDC, Ethereum +price +dexscreener 1\.001 +coingecko ⌛ Busy: ask again later +spread -$/,
    );
    for (const line of [lines[1], lines[3]]) {
      assert.match(
        line,
        /^ {4}coingecko: \[CURRENT\] CoinGecko https:\/\/api\.coingecko\.com\/api\/v3\/\S+: HTTP 429$/,
      );
    }
  });

  it("asks only the services --service names, for the tokens whose name holds --case's text", async () => {
    const result = await run(
      ["--case", "BITCOIN", "--service", "coinpaprika"],
      answering({
        coinpaprika: (url) =>
          new URL(url).pathname === "/v1/tickers/btc-bitcoin"
            ? {
                quotes: { USD: { price: 45000 } },
                max_supply: 21000000,
                total_supply: 19900000,
              }
            : null,
      }),
    );
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.urls, [
      "https://api.coinpaprika.com/v1/tickers/btc-bitcoin",
      "https://api.coinpaprika.com/v1/tickers/btc-bitcoin",
    ]);
    assert.equal(
      result.stdout,
      [
        /* Columns padded as the check pads them */
        `${"Bitcoin, by symbol".padEnd(28)} price ${"coinpaprika 45000".padEnd(26)} spread -`,
        `${"Bitcoin, by symbol".padEnd(28)} fdv   ${"coinpaprika 945.000B".padEnd(26)} spread -`,
        "",
      ].join("\n"),
    );
    assert.deepEqual(result.waits, [1200, 1200]);
  });

  it("refuses, naming the option and asking nothing, with exit code 1, a service it does not ask, an empty --case, and a --case text no token's name holds", async () => {
    for (const [args, problem] of [
      [
        ["--service", "dextools"],
        "option '-s, --service <names...>' argument 'dextools' is invalid. It is not one of dexscreener, coingecko, coinpaprika.",
      ],
      [
        ["--case", " "],
        "option '-c, --case <text>' argument ' ' is invalid. It is empty.",
      ],
      [
        ["--case", "zzz"],
        "option '-c, --case <text>' argument 'zzz' is invalid. No token's name holds it:",
      ],
    ]) {
      const result = await run(args, () => null);
      assert.equal(result.exitCode, 1, args.join(" "));
      assert.ok(result.stderr.includes(problem), result.stderr);
      assert.equal(result.stdout, "");
      assert.deepEqual(result.urls, []);
    }
  });
});
