/**
 * The order of priority of a project's services, which the key manager
 * asks for and saves: where more than one service can do one job, as
 * CoinGecko and CoinPaprika can each give a past price, a program asks
 * them in this order.
 * @module api-key-store/key-ranking
 *
 * What: `askPriority` shows the services of a list in their order of
 * priority, numbered from 1, asks for a new order, typed as those numbers,
 * highest priority first, and saves it in the key file (`savePriority`):
 * the project's single list, or, for a project that ranks its price
 * services for each job, a job's list, which the messages name; Enter
 * alone keeps the order shown, and saves it. Below the list, it shows the
 * note the project gives for each service listed that has one, such as
 * what ranking that service also ranks (`rankingNotes`, `key-manager.js`).
 * `typedOrder` reads what was typed.
 *
 * How: what is typed must hold each number from 1 to the count of services
 * once, separated by spaces or commas; anything else is refused, saying
 * why, and asked again. The input ending before an order is typed saves
 * nothing. The order is no secret, so the question shows what is typed
 * (`lib/ask-line.js`).
 *
 * Fit: the key manager (`key-manager.js`) asks for an order of each list
 * the key file holds none for (`projectPriorities`, `project-keys.js`),
 * as it lists the keys or sets one, and for each list on `rank`.
 */

import { savePriority } from "./key-file.js";
import { PRICE_JOB_WORDS } from "./price-services.js";

/**
 * Reads an order of priority typed as the numbers of the services shown.
 *
 * @param {string} typed - What was typed, such as "2 1 3"
 * @param {number} count - How many services were shown
 * @returns {?Array<number>} The services' places in the order shown, from 0, highest priority first; null when what was typed is not each number from 1 to the count once
 */
export function typedOrder(typed, count) {
  const parts = typed.split(/[\s,]+/).filter((part) => part !== "");
  if (parts.length !== count || !parts.every((part) => /^\d+$/.test(part)))
    return null;
  const numbers = parts.map(Number);
  const each =
    numbers.every((number) => number >= 1 && number <= count) &&
    new Set(numbers).size === count;
  return each ? numbers.map((number) => number - 1) : null;
}

/**
 * An example of an order typed for so many services: the first two
 * swapped, then the rest in turn.
 *
 * @param {number} count - How many services there are, 2 or more
 * @returns {string} Such as "2 1 3 4 5"
 */
function exampleOrder(count) {
  const rest = Array.from({ length: count - 2 }, (_, index) => index + 3);
  return [2, 1, ...rest].join(" ");
}

/**
 * Where the order is kept and how to reach the person: what the manager,
 * or a test, gives `askPriority`.
 *
 * @typedef {Object} RankingSpec
 * @property {string} file - The key file
 * @property {{write: function(string): void}} stderr - Where the question and messages go
 * @property {function(string): Promise<?string>} askLine - Asks a question and gives the line typed, or null when the input ended first
 * @property {Object<string, string>} [notes={}] - A line to show below the list, for each service listed that has one, by the name the list gives the service: as `apiKeys` lists it, or, in a job's list, as `priceServices` does
 */

/**
 * Shows the services in their order of priority, asks for a new order,
 * and saves the one typed, or, for Enter alone, the one shown.
 *
 * @param {RankingSpec} spec - Where the order is kept, and how to reach the person
 * @param {Array<{service: string, name: string}>} services - The services, in their order of priority now, 2 or more: those whose keys the store keeps (`services.js`), or price services (`price-services.js`)
 * @param {boolean} saved - Whether that order is the one saved; else it is the order the settings list them in
 * @param {?string} [job=null] - The list's job, of `PRICE_JOBS`, or null for the project's single list
 * @returns {Promise<number>} The exit code: 0 once an order is saved, 1 when the input ended before one was typed
 * @throws {Error} When the key file cannot be read or written
 */
export async function askPriority(spec, services, saved, job = null) {
  const forJob = job === null ? "" : ` for ${PRICE_JOB_WORDS[job]}`;
  spec.stderr.write(
    saved
      ? `The services' order of priority${forJob}, saved in ${spec.file}:\n`
      : `No order of priority${forJob} is saved for these services. Where more than one can do one job, the programs ask them in this order until one is:\n`,
  );
  for (const [index, service] of services.entries())
    spec.stderr.write(`  ${index + 1}. ${service.name}\n`);
  const notes = spec.notes ?? {};
  for (const service of services) {
    if (Object.hasOwn(notes, service.service))
      spec.stderr.write(`${notes[service.service]}\n`);
  }
  for (;;) {
    const typed = await spec.askLine(
      `Order of priority, highest first, by number, such as ${exampleOrder(services.length)} (Enter alone keeps the order above): `,
    );
    if (typed === null) {
      spec.stderr.write(
        "The input ended before an order of priority was typed, so none was saved.\n",
      );
      return 1;
    }
    const order =
      typed.trim() === ""
        ? services.map((_, index) => index)
        : typedOrder(typed, services.length);
    if (order === null) {
      spec.stderr.write(
        `Type each number from 1 to ${services.length} once, highest priority first, or Enter alone to keep the order above.\n`,
      );
      continue;
    }
    const ranked = order.map((index) => services[index]);
    savePriority(
      spec.file,
      ranked.map((service) => service.service),
      job,
    );
    spec.stderr.write(
      `The order of priority${forJob} is saved in ${spec.file}: ${ranked.map((service) => service.name).join(", ")}.\n`,
    );
    return 0;
  }
}
