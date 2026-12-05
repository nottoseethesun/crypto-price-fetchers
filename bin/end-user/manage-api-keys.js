/**
 * The api key manager of crypto-price-fetchers: `npm run api-keys`.
 * @module bin/end-user/manage-api-keys
 *
 * What: lists the api keys of the services this project's
 * `config-example.json`, or the `config.json` beside it, names under
 * `apiKeys` (CoinGecko, CoinPaprika, DexTools, Moralis and
 * x1.ninja), each saved or not, never showing their characters, and asks
 * for each one not saved, keeping it encrypted in `api-keys.json` at the
 * repo's top,
 * which git ignores.
 * `npm run api-keys -- set <service>` replaces one, and `check-password`
 * is what `bin/unlock-api-keys.sh` runs; `--help` gives the rest.
 *
 * How: the manager is the key store's (`api-key-store/key-manager.js`),
 * run with the repo's top folder, two above this one, as the project's
 * top folder, and with a note on CoinGecko for its question of the order
 * of priority for historical values (`RANKING_NOTES`).
 */

import { fileURLToPath } from "node:url";
import { runKeyManager } from "../../api-key-store/index.js";
import { endQuietlyWhenOutputCloses } from "../../lib/closed-output.js";

/**
 * The notes the question of an order of priority shows below the list of
 * services, by the job of the order and the service each is about: under
 * the historical order, CoinGecko's, since with a paid
 * plan's CoinGecko key crypto-price-filler asks GeckoTerminal through
 * CoinGecko's Pro api, and ranks it as CoinGecko (`fillerSources`, in its
 * `sources/price.js`).
 */
const RANKING_NOTES = Object.freeze({
  historical: Object.freeze({
    coingecko:
      "Note: with a paid plan's CoinGecko key saved, crypto-price-filler gets GeckoTerminal's prices of a token that trades in pools with that key, through CoinGecko's Pro api, and asks GeckoTerminal right before CoinGecko, so ranking CoinGecko ranks GeckoTerminal too. With no CoinGecko key, or a Demo key, it asks GeckoTerminal right after Moralis.",
  }),
});

endQuietlyWhenOutputCloses();

process.exitCode = await runKeyManager(process.argv, {
  projectTop: fileURLToPath(new URL("../..", import.meta.url)),
  rankingNotes: RANKING_NOTES,
});
