/**
 * Whether a run of crypto-price-filler goes on without CoinPaprika's
 * prices, when CoinPaprika can give it none.
 * @module utils/coinpaprika-key
 *
 * What: the any-time script asks CoinPaprika's free server, which a run
 * asks when no CoinPaprika key is saved, for no high or low
 * (`coinPaprikaCanGive`). A run with `--mode high` or
 * `--mode low`, for a token with a CoinPaprika id, and with no CoinPaprika
 * key saved, says so and asks whether to go on without CoinPaprika's
 * prices: y goes on, and a row no other source prices then gets `Error`
 * in crypto-price-filler's file, and no price in the Summ price filler's;
 * Enter, n, or an input that ends with no answer stops the run, so that a
 * key can be saved first. For close, which the script asks the free server
 * for (see the any-time script's `-sources.gs`), the
 * run asks nothing.
 *
 * Fit: `index.js`, and the Summ price filler's command line
 * (`summ-price-filler/command-line.js`), ask once the run's keys are open,
 * before any price is asked for, with `lib/ask-line.js`, which takes a
 * line typed or piped.
 */
import { askLine } from "../../../lib/ask-line.js";

/** What a run says before it asks. */
export const NO_COINPAPRIKA_KEY =
  "CoinPaprika gives a day's high or low only with an api key, and none is saved:\n" +
  "save one with npm run api-keys -- set coinpaprika, in the repo's top folder, then run again\n" +
  "to have CoinPaprika's prices. Without one, a row no other source prices is left without a price.";

/**
 * Whether a run goes on: at once, when CoinPaprika can give it prices;
 * else, once it has said why CoinPaprika cannot, as its question is
 * answered.
 *
 * @param {Object} run - What decides it
 * @param {string} run.mode - The price asked for: "high", "low" or "close"
 * @param {?string} run.coinpaprikaId - The token's CoinPaprika id, or null when it has none
 * @param {boolean} run.keySaved - Whether a CoinPaprika key is saved
 * @param {{input: NodeJS.ReadableStream, output: NodeJS.WritableStream}} terminal - Where it asks
 * @returns {Promise<boolean>} Whether to go on
 */
export async function goOnWithoutCoinPaprika(
  { mode, coinpaprikaId, keySaved },
  { input, output },
) {
  if (mode === "close" || coinpaprikaId === null || keySaved) return true;
  output.write(`${NO_COINPAPRIKA_KEY}\n`);
  for (;;) {
    const answer = await askLine("Go on without CoinPaprika's prices? (y/N) ", {
      input,
      output,
    });
    if (answer === null) return false;
    const typed = answer.trim();
    if (/^y(es)?$/i.test(typed)) return true;
    if (typed === "" || /^no?$/i.test(typed)) return false;
    output.write("Answer y or n, or press Enter for n.\n");
  }
}
