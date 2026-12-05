/**
 * The price services a project may rank, and the jobs the programs ask each
 * to do: give a
 * token's value now (`current`: its price or its fully diluted value) or
 * at a past time (`historical`).
 * @module api-key-store/price-services
 *
 * What: `PRICE_JOBS` names the two jobs, in the order the manager asks for
 * their orders of priority, with their words in messages
 * (`PRICE_JOB_WORDS`). `PRICE_SERVICES` holds each service a project's
 * settings may list under `priceServices`, by the name it is listed under:
 * its name in messages and the jobs the programs ask it to do. The programs
 * may ask a service without a key, as they ask DEX Screener, so the list
 * stands apart from the services whose keys the store keeps
 * (`services.js`).
 *
 * Fit: `project-keys.js` holds a project's `priceServices` to these, and
 * the manager names them as it asks for each job's order of priority
 * (`key-manager.js`, `key-ranking.js`).
 */

/** The jobs a project may rank its price services for, in the order the manager asks. */
export const PRICE_JOBS = Object.freeze(["current", "historical"]);

/** Each job's words in the manager's messages. */
export const PRICE_JOB_WORDS = Object.freeze({
  current: "current values (a price or an FDV now)",
  historical: "historical values (a price at a past time)",
});

/**
 * A price service a project may rank.
 *
 * @typedef {Object} PriceService
 * @property {string} service - Its name in `priceServices` and the key file, such as 'dexscreener'
 * @property {string} name - Its name in messages, such as 'DEX Screener'
 * @property {ReadonlyArray<string>} jobs - The jobs of `PRICE_JOBS` the programs ask it to do
 */

/** The price services, by the name `priceServices` lists them under. */
export const PRICE_SERVICES = Object.freeze({
  coingecko: Object.freeze({
    service: "coingecko",
    name: "CoinGecko",
    jobs: PRICE_JOBS,
  }),
  coinpaprika: Object.freeze({
    service: "coinpaprika",
    name: "CoinPaprika",
    jobs: PRICE_JOBS,
  }),
  dexscreener: Object.freeze({
    service: "dexscreener",
    name: "DEX Screener",
    jobs: Object.freeze(["current"]),
  }),
  dextools: Object.freeze({
    service: "dextools",
    name: "DexTools",
    jobs: Object.freeze(["current"]),
  }),
  moralis: Object.freeze({
    service: "moralis",
    name: "Moralis",
    jobs: PRICE_JOBS,
  }),
});

/**
 * The names of the price services the programs ask to do a job.
 *
 * @param {string} job - A job of `PRICE_JOBS`
 * @returns {Array<string>} Their names, as `priceServices` lists them
 */
export function priceServicesFor(job) {
  return Object.values(PRICE_SERVICES)
    .filter((service) => service.jobs.includes(job))
    .map((service) => service.service);
}
