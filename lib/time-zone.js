/**
 * Reads a time zone's name, as a command line or a settings file gives
 * one, and the time zone the platform runs in.
 * @module lib/time-zone
 *
 * What: a date written as a clock shows it is read in a time zone named
 * in full, as the IANA time zone database names it, such as
 * America/Chicago, or in UTC. `validTimeZones` lists every name taken:
 * those Node's time zone database lists (`Intl.supportedValuesOf`), and
 * UTC, which that list leaves out. `canonicalTimeZone` gives a name as
 * the list spells it, matched in any letter case. The list keeps the
 * older names of zones since renamed, such as Asia/Calcutta, so a
 * region's current name, such as Asia/Kolkata, is taken as the zone
 * `Intl` resolves it to, when that zone is on the list. An abbreviation
 * such as CDT is refused: it can name several clocks (CST is US Central,
 * China and Cuba Standard Time), and a fixed offset cannot follow
 * daylight saving. `Intl` itself would let some abbreviations through,
 * the legacy EST among them, so a name is taken only when it, or, for a
 * name with a slash, the zone `Intl` resolves it to, is on the list.
 *
 * `timeZoneArgument`, given to commander as an option's parser, refuses
 * any other name with commander's `InvalidArgumentError`, so commander
 * names the option; in a settings file, the format `time-zone` of the
 * shared settings reader refuses it (`lib/settings-schema.js`).
 * `platformTimeZone` gives the zone the platform runs in, which its user
 * sets, read each time it is asked for, as the list spells it.
 *
 * Fit: crypto-price-filler reads its `--tz` and its `TIME_ZONE` setting
 * with these, and `lib/calendar-day.js` the zone of a day; the package
 * exports them as `crypto-price-fetchers/lib/time-zone` for the projects
 * that install this repo.
 */

import { InvalidArgumentError } from "commander";

/**
 * Every time zone taken, sorted: the names Node's time zone database
 * lists, each a region such as America/Chicago, and UTC.
 *
 * @returns {string[]} The zones
 */
export function validTimeZones() {
  return [...Intl.supportedValuesOf("timeZone"), "UTC"].sort();
}

/** Each time zone taken, by its name in lower case, filled when first asked for. */
const VALID_BY_LOWER_CASE = new Map();

/**
 * Each time zone taken, by its name in lower case.
 *
 * @returns {Map<string, string>} The zones
 */
function validByLowerCase() {
  if (VALID_BY_LOWER_CASE.size === 0)
    for (const zone of validTimeZones())
      VALID_BY_LOWER_CASE.set(zone.toLowerCase(), zone);
  return VALID_BY_LOWER_CASE;
}

/**
 * A time zone's name as the list spells it, matched in any letter case,
 * or the listed zone a region's current name resolves to.
 *
 * @param {*} name - The name given
 * @returns {?string} The zone, or null when it is not on the list
 */
export function canonicalTimeZone(name) {
  if (typeof name !== "string") return null;
  const given = name.trim();
  return validByLowerCase().get(given.toLowerCase()) ?? renamedZoneOf(given);
}

/**
 * The listed zone a region's current name resolves to, such as
 * Asia/Calcutta for Asia/Kolkata: a name with a slash, which no
 * abbreviation has, that `Intl` reads, resolving to a zone on the list.
 *
 * @param {string} name - The name given, trimmed
 * @returns {?string} The zone, or null
 */
function renamedZoneOf(name) {
  if (!name.includes("/")) return null;
  let resolved;
  try {
    resolved = new Intl.DateTimeFormat("en-US", {
      timeZone: name,
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
  return validByLowerCase().get(resolved.toLowerCase()) ?? null;
}

/**
 * Reads the option of a time zone, as commander parses it.
 *
 * @param {string} value - The option's text
 * @returns {string} The zone, as the list of time zones taken spells it
 * @throws {InvalidArgumentError} When it is not a zone the list takes
 */
export function timeZoneArgument(value) {
  const zone = canonicalTimeZone(value);
  if (zone !== null) return zone;
  throw new InvalidArgumentError(
    "It is not a time zone named in full, such as America/Chicago, or UTC.",
  );
}

/**
 * The time zone the platform runs in, which its user sets, as `Intl`
 * reports it when asked.
 *
 * @returns {?string} The zone, as the list of time zones taken spells
 *   it, or null when the platform names none the list takes, as when its
 *   zone is unknown or named by an abbreviation such as EST5EDT
 */
export function platformTimeZone() {
  return canonicalTimeZone(
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
}
