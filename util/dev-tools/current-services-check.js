#!/usr/bin/env node
/**
 * A developer's check of getTokenCurrentPrice and getTokenCurrentFDV
 * against the real price services: the current-price script's two
 * functions, run unchanged through its Node version, for a few well-known
 * tokens, asking one service at a time, with each service's numbers
 * printed side by side.
 * @module util/dev-tools/current-services-check
 *
 * What: the repo's tests stand in for every service, so they show what the
 * script does with the answers the tests give, and not whether a service
 * still answers that way. This check asks the services themselves, run by
 * hand: DEX Screener, CoinGecko's public api and CoinPaprika's free server,
 * which the script asks without a key, so it opens no key and reads no key
 * file. It runs on the repo's shipped settings,
 * `crypto-price-fetchers/config-example.json`, so it reads no file of the
 * owner's. DexTools, Moralis and x1.ninja, which the script asks with a
 * key, are not asked.
 *
 * How:
 *
 * - For each service, it opens the script with the order of priority for
 *   current values set to that service alone (`openCryptoPriceFetchers`),
 *   so each number is that service's, and asks each token's price and FDV
 *   in turn (`CASES`). A service that cannot price a token is passed over
 *   by the script, which then gives 0 and asks nothing.
 * - After a call that sent a request, it waits the service's pause
 *   (`PAUSE_MS`) before the next call: 15 seconds for CoinGecko, so a run
 *   sends its public api four requests a minute, and 1.2 seconds for the
 *   others.
 * - It prints a line for each token and value: each service's answer, a
 *   number, 0 for no data, or the message a cell would show; the spread,
 *   the largest number over the smallest; and a mark when the prices lie
 *   more than `PRICE_SPREAD_LIMIT` apart, or a stablecoin's price more than
 *   `STABLECOIN_TOLERANCE` from $1. The check compares prices alone: an
 *   FDV line gets no mark. Under a line, it prints the log lines of the
 *   requests of each service that gave no number, with their urls and
 *   statuses.
 *
 * Fit: run from the repo's top folder as
 * `node util/dev-tools/current-services-check.js`, whose `--help` gives
 * the rest; `docs/dev-tools.md` says when to run it and how to read what
 * it prints, and `test/current-services-check.test.js` runs it against a
 * stand-in web.
 */

import { fileURLToPath } from "node:url";
import { Command, CommanderError, InvalidArgumentError } from "commander";
import { isEntryPoint } from "../../apps-script-runner/command-line.js";
import { openCryptoPriceFetchers } from "../../bin/end-user/crypto-price-fetchers.js";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";
import { messageOf } from "../../lib/message-of.js";

/** The services the check asks, by their names in the order of priority for current values: those the script asks without a key. */
const CHECKED_SERVICES = Object.freeze([
  "dexscreener",
  "coingecko",
  "coinpaprika",
]);

/** The wait after a call that sent a request, by service, in milliseconds. Not a setting. */
const PAUSE_MS = Object.freeze({
  dexscreener: 1200,
  coingecko: 15000,
  coinpaprika: 1200,
});

/** The values the check asks of each token, by the script's function that gives each. */
const KINDS = Object.freeze({
  price: "getTokenCurrentPrice",
  fdv: "getTokenCurrentFDV",
});

/** The most the largest price may be over the smallest, across the services, before the line is marked. Not a setting. */
const PRICE_SPREAD_LIMIT = 1.05;

/** How far from $1 a stablecoin's price may lie before the line is marked. Not a setting. */
const STABLECOIN_TOLERANCE = 0.02;

/** The widths of a line's columns: the token's name, the kind and each service's answer. */
const WIDTHS = Object.freeze({ name: 28, kind: 5, answer: 26 });

/**
 * A token the check asks for.
 *
 * @typedef {Object} CheckCase
 * @property {string} name - Its name in the output, which `--case` matches
 * @property {string} chain - The chain, as a cell names it
 * @property {string} token - The token, as a cell names it: an address, or a symbol of the repo's token list
 * @property {boolean} stablecoin - Whether it is kept at $1
 */

/**
 * The tokens the check asks for: EVM and SVM addresses, the same address
 * on two chains, and symbols of the repo's token list, with and without an
 * address.
 *
 * @type {ReadonlyArray<CheckCase>}
 */
export const CASES = Object.freeze(
  [
    {
      name: "USDC, Ethereum",
      chain: "ether",
      token: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      stablecoin: true,
    },
    {
      name: "WETH, Ethereum",
      chain: "ether",
      token: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
      stablecoin: false,
    },
    {
      name: "HEX, Ethereum",
      chain: "ether",
      token: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
      stablecoin: false,
    },
    {
      name: "HEX, PulseChain",
      chain: "pulse",
      token: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
      stablecoin: false,
    },
    {
      name: "HEX, PulseChain, by symbol",
      chain: "",
      token: "phex",
      stablecoin: false,
    },
    {
      name: "USDC, Solana",
      chain: "solana",
      token: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      stablecoin: true,
    },
    {
      name: "Wrapped SOL, Solana",
      chain: "solana",
      token: "So11111111111111111111111111111111111111112",
      stablecoin: false,
    },
    { name: "Bitcoin, by symbol", chain: "", token: "btc", stablecoin: false },
    { name: "Monero, by symbol", chain: "", token: "xmr", stablecoin: false },
    { name: "PLS, by symbol", chain: "", token: "pls", stablecoin: false },
  ].map((one) => Object.freeze(one)),
);

/** The current-price script's shipped settings, which the check runs on. */
const SHIPPED_SETTINGS = new URL(
  "../../crypto-price-fetchers/config-example.json",
  import.meta.url,
);

/** What the help says after the options: the tokens, examples and exit codes. */
const MORE_HELP = `
Tokens (--case matches their names):
${CASES.map((one) => `  ${one.name}`).join("\n")}

Examples:
  Ask every service for every token, which takes more than five minutes:
    $ node util/dev-tools/current-services-check.js
  Ask CoinGecko alone:
    $ node util/dev-tools/current-services-check.js --service coingecko
  Ask DEX Screener and CoinPaprika for the USDC tokens alone:
    $ node util/dev-tools/current-services-check.js --case usdc --service dexscreener coinpaprika

Exit codes:
  0  every line printed, and none marked
  1  an option was refused, or the script could not be opened or run
  2  every line printed, and one marked at least: prices more than ${percentOf(PRICE_SPREAD_LIMIT - 1)} apart, or a stablecoin's price more than ${percentOf(STABLECOIN_TOLERANCE)} from $1
`;

/**
 * A fraction as a whole percent, for the help and the marks.
 *
 * @param {number} fraction - The fraction, such as 0.05
 * @returns {string} The percent, such as "5%"
 */
function percentOf(fraction) {
  return `${Math.round(fraction * 100)}%`;
}

/**
 * Takes a service `--service` names, as commander parses it, refusing one
 * the check does not ask, and adds it to those named before.
 *
 * @param {string} value - The service
 * @param {string[]|undefined} previous - The services named before it, if any
 * @returns {string[]} The services named so far
 * @throws {InvalidArgumentError} When it is not one of `CHECKED_SERVICES`
 */
function serviceArgument(value, previous) {
  if (!CHECKED_SERVICES.includes(value)) {
    throw new InvalidArgumentError(
      `It is not one of ${CHECKED_SERVICES.join(", ")}.`,
    );
  }
  const named = previous ?? [];
  return named.includes(value) ? named : [...named, value];
}

/**
 * Takes `--case`'s text, as commander parses it: the tokens whose name
 * holds it, in any letter case.
 *
 * @param {string} value - The text
 * @returns {CheckCase[]} The tokens
 * @throws {InvalidArgumentError} When it is empty, or no token's name holds it
 */
function caseArgument(value) {
  const text = value.trim().toLowerCase();
  if (text === "") throw new InvalidArgumentError("It is empty.");
  const cases = CASES.filter((one) => one.name.toLowerCase().includes(text));
  if (cases.length === 0) {
    throw new InvalidArgumentError(
      `No token's name holds it: ${CASES.map((one) => one.name).join("; ")}.`,
    );
  }
  return cases;
}

/**
 * The command line, its options and its help, writing where `io` says.
 *
 * @param {{stdout: {write: function(string): *}, stderr: {write: function(string): *}}} io - Where output and messages go
 * @returns {Command} The command line, which throws a CommanderError in place of exiting
 */
function programOf(io) {
  return new Command()
    .name("current-services-check")
    .description(
      "Asks DEX Screener, CoinGecko's public api and CoinPaprika's free server, which the script asks without a key, one at a time, for a few tokens' price and FDV, through the current-price script's getTokenCurrentPrice and getTokenCurrentFDV, and prints each service's numbers side by side.",
    )
    .exitOverride()
    .configureOutput({
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    })
    .option(
      "-c, --case <text>",
      "ask only for the tokens whose name holds the text, in any letter case; every token when absent",
      caseArgument,
    )
    .option(
      "-s, --service <names...>",
      `ask only these services, of ${CHECKED_SERVICES.join(", ")}; all three when absent`,
      serviceArgument,
    )
    .allowExcessArguments(false)
    .addHelpText("after", MORE_HELP);
}

/**
 * Waits the milliseconds given.
 *
 * @param {number} milliseconds - The wait
 * @returns {Promise<void>} Settles once it is over
 */
function sleepFor(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Whether a line of the script's log tells of a request a call sent: its
 * url and status, or the error it ended in.
 *
 * @param {{level: string, text: string}} line - The line
 * @returns {boolean} Whether it does
 */
function tellsOfRequest({ level, text }) {
  return text.includes(": HTTP ") || level === "error";
}

/**
 * Asks one service for each token's price and FDV, through the script
 * opened with that service alone in the order of priority for current
 * values.
 *
 * @param {string} service - The service
 * @param {CheckCase[]} cases - The tokens
 * @param {{fetch: (function|undefined), sleep: function(number): Promise<void>}} deps - The script's fetch, Node's when absent, and the wait between calls
 * @returns {Promise<Map<string, {answer: (number|string), requests: Array<{level: string, text: string}>}>>} Each answer, by the token's name and the kind, with the log lines of the requests its call sent
 */
async function askService(service, cases, deps) {
  let lines = [];
  const functions = await openCryptoPriceFetchers({
    apiKeys: { currentPriority: [service] },
    configFile: fileURLToPath(SHIPPED_SETTINGS),
    onLog: (line) => lines.push(line),
    ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }),
  });
  const answers = new Map();
  try {
    for (const one of cases) {
      for (const [kind, name] of Object.entries(KINDS)) {
        lines = [];
        const answer = await functions[name](one.chain, one.token);
        const requests = lines.filter(tellsOfRequest);
        answers.set(`${one.name}|${kind}`, { answer, requests });
        if (requests.length > 0) await deps.sleep(PAUSE_MS[service]);
      }
    }
  } finally {
    await functions.close();
  }
  return answers;
}

/**
 * An answer as a line shows it: 0, a number in billions or millions from a
 * million up, else to six significant digits; or the message.
 *
 * @param {number|string} answer - The answer
 * @returns {string} The text
 */
function shown(answer) {
  if (typeof answer !== "number") return String(answer);
  if (answer >= 1e9) return `${(answer / 1e9).toFixed(3)}B`;
  if (answer >= 1e6) return `${(answer / 1e6).toFixed(3)}M`;
  return String(Number(answer.toPrecision(6)));
}

/**
 * The marks of a price line: prices that lie too far apart, and a
 * stablecoin's price too far from $1.
 *
 * @param {CheckCase} one - The token
 * @param {number[]} numbers - The prices above 0 the services gave
 * @param {?number} spread - The largest over the smallest, or null with fewer than two
 * @returns {string[]} The marks, none when the prices pass
 */
function priceMarks(one, numbers, spread) {
  const marks = [];
  if (spread !== null && spread > PRICE_SPREAD_LIMIT) {
    marks.push(`prices more than ${percentOf(PRICE_SPREAD_LIMIT - 1)} apart`);
  }
  if (
    one.stablecoin &&
    numbers.some((price) => Math.abs(price - 1) > STABLECOIN_TOLERANCE)
  ) {
    marks.push(`a price more than ${percentOf(STABLECOIN_TOLERANCE)} from $1`);
  }
  return marks;
}

/**
 * The lines the check prints for a token's value: each service's answer,
 * the spread and the marks; then the requests of each service that gave
 * no number.
 *
 * @param {CheckCase} one - The token
 * @param {string} kind - "price" or "fdv"
 * @param {string[]} services - The services asked
 * @param {Array<{answer: (number|string), requests: Array<{text: string}>}>} results - Each service's answer, in the order of `services`
 * @returns {{lines: string[], marked: boolean}} The lines, and whether the first is marked
 */
function linesOf(one, kind, services, results) {
  const gave = (result) =>
    typeof result.answer === "number" && result.answer > 0;
  const numbers = results.filter(gave).map((result) => result.answer);
  const spread =
    numbers.length > 1 ? Math.max(...numbers) / Math.min(...numbers) : null;
  const marks = kind === "price" ? priceMarks(one, numbers, spread) : [];
  const answers = services.map((service, at) =>
    `${service} ${shown(results[at].answer)}`.padEnd(WIDTHS.answer),
  );
  const first = [
    one.name.padEnd(WIDTHS.name),
    kind.padEnd(WIDTHS.kind),
    ...answers,
    `spread ${spread === null ? "-" : spread.toFixed(3)}`,
    ...marks.map((mark) => `⚠ ${mark}`),
  ].join(" ");
  const requests = results.flatMap((result, at) =>
    gave(result)
      ? []
      : result.requests.map((line) => `    ${services[at]}: ${line.text}`),
  );
  return { lines: [first, ...requests], marked: marks.length > 0 };
}

/**
 * Asks each service for each token, then prints the lines.
 *
 * @param {{services: string[], cases: CheckCase[]}} asked - The services and the tokens
 * @param {{fetch: (function|undefined), sleep: function(number): Promise<void>, stdout: {write: function(string): *}, stderr: {write: function(string): *}}} deps - The script's fetch, the wait, and where lines and progress go
 * @returns {Promise<number>} The exit code: 0, or 2 when a line is marked
 */
async function runCheck({ services, cases }, deps) {
  const answers = new Map();
  for (const service of services) {
    deps.stderr.write(
      `Asking ${service} for ${cases.length} tokens' price and FDV\n`,
    );
    answers.set(service, await askService(service, cases, deps));
  }
  let marked = false;
  for (const one of cases) {
    for (const kind of Object.keys(KINDS)) {
      const results = services.map((service) =>
        answers.get(service).get(`${one.name}|${kind}`),
      );
      const printed = linesOf(one, kind, services, results);
      deps.stdout.write(printed.lines.map((line) => `${line}\n`).join(""));
      if (printed.marked) marked = true;
    }
  }
  return marked ? 2 : 0;
}

/**
 * Runs the check's command line.
 *
 * @param {string[]} argv - The command line, as `process.argv` gives it
 * @param {Object} [deps={}] - What a test replaces
 * @param {function(string, Object): Promise<Response>} [deps.fetch] - Does the script's requests, in place of Node's fetch
 * @param {function(number): Promise<void>} [deps.sleep] - Waits the milliseconds given, in place of a timer
 * @param {{write: function(string): *}} [deps.stdout=process.stdout] - Where the help and the lines go
 * @param {{write: function(string): *}} [deps.stderr=process.stderr] - Where progress and messages go
 * @returns {Promise<number>} The exit code, as the help gives them
 */
export async function runCommandLine(argv, deps = {}) {
  const io = {
    stdout: deps.stdout ?? process.stdout,
    stderr: deps.stderr ?? process.stderr,
  };
  const program = programOf(io);
  try {
    program.parse(argv);
  } catch (thrown) {
    if (thrown instanceof CommanderError) return thrown.exitCode;
    throw thrown;
  }
  const options = program.opts();
  try {
    return await runCheck(
      {
        services: options.service ?? [...CHECKED_SERVICES],
        cases: options.case ?? [...CASES],
      },
      { fetch: deps.fetch, sleep: deps.sleep ?? sleepFor, ...io },
    );
  } catch (thrown) {
    io.stderr.write(`${messageOf(thrown)}\n`);
    return 1;
  }
}

if (isEntryPoint(import.meta.url)) {
  endQuietlyWhenOutputCloses();
  process.exitCode = await runCommandLine(process.argv);
}
