/**
 * Reads a day of the calendar written YYYY-MM-DD, as a command line takes
 * the first or last day of a range: the start of that day, in UTC or in a
 * time zone, and the start of the day after it.
 * @module lib/calendar-day
 *
 * What: `dayStartSeconds` gives the seconds since 1970 at the start of the
 * day, or null for text that is no day of the calendar written that way,
 * such as 2026-02-30. With no time zone, the day is UTC's. With one,
 * named as `canonicalTimeZone` takes it (`lib/time-zone.js`), such as
 * America/New_York, the day is that zone's, and its start is the first
 * second whose date in the zone is the day. `nextDayStartSeconds` gives
 * the start of the day after it, where a range that ends with the day
 * ends. A day in a zone with summer time can be 23 or 25 hours long, so
 * the next day's start is read in the zone, never found by adding 86,400
 * seconds.
 *
 * In a few zones the clock skips midnight, or reaches it twice, once a
 * year. When summer time starts at midnight, the clock skips it: America/Havana's goes from
 * 23:59:59 on 2026-03-07 to 01:00 on 2026-03-08, so that day starts at
 * 01:00. When summer time ends just after midnight, the clock reaches
 * 00:00 twice: America/Havana's goes back from 00:59:59 to 00:00 on
 * 2026-11-01, and that day starts at the first 00:00. A day a zone skips
 * whole, as Pacific/Apia skipped 2011-12-30, starts when the next day
 * does, and so lasts no time.
 *
 * How: Temporal, the standard api of JavaScript for dates and times in a
 * time zone, which Node 26 builds in and Node 24 lacks, reads the day,
 * refusing one the calendar does not have, and gives its first instant
 * in the zone (`PlainDate`'s `toZonedDateTime`), as above. temporal-polyfill
 * gives the Temporal Node builds in where it has one, and its own
 * elsewhere.
 *
 * Fit: the package exports it as `crypto-price-fetchers/lib/calendar-day`
 * for the projects that install this repo.
 */

import { Temporal } from "temporal-polyfill";
import { canonicalTimeZone } from "./time-zone.js";

/** A day written YYYY-MM-DD, the one form taken. */
const DAY_FORM = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A day of the calendar written YYYY-MM-DD.
 *
 * @param {*} day - The text
 * @returns {?Temporal.PlainDate} The day, or null when the text is no day
 *   of the calendar written that way
 */
function calendarDay(day) {
  if (typeof day !== "string" || !DAY_FORM.test(day)) return null;
  try {
    return Temporal.PlainDate.from(day);
  } catch {
    return null;
  }
}

/**
 * A time zone's name, checked.
 *
 * @param {*} zone - The name, as `canonicalTimeZone` takes it
 * @returns {string} The zone, as the list of time zones taken spells it
 * @throws {RangeError} When it is not a zone `canonicalTimeZone` takes
 */
function checkedZone(zone) {
  const checked = canonicalTimeZone(zone);
  if (checked === null)
    throw new RangeError(
      `Not a time zone named in full, such as America/Chicago, or UTC: ${zone}`,
    );
  return checked;
}

/**
 * The start of a day, or of a day some days after it, in a time zone.
 *
 * @param {*} day - The day, written YYYY-MM-DD
 * @param {*} zone - The time zone, named as `canonicalTimeZone` takes it
 * @param {number} daysAfter - How many days after the day, 0 for the day itself
 * @returns {?number} The seconds since 1970 at the first second whose
 *   date in the zone is that day, or null when the text is no day of the
 *   calendar written that way
 * @throws {RangeError} When the zone is not one `canonicalTimeZone` takes
 */
function startSeconds(day, zone, daysAfter) {
  const timeZone = checkedZone(zone);
  const date = calendarDay(day);
  if (date === null) return null;
  return (
    date.add({ days: daysAfter }).toZonedDateTime(timeZone).epochMilliseconds /
    1000
  );
}

/**
 * The start of a day, in UTC or in a time zone.
 *
 * @param {*} day - The day, written YYYY-MM-DD, such as 2026-11-01
 * @param {string} [zone] - The time zone the day is read in, named as
 *   `canonicalTimeZone` takes it, such as America/New_York; UTC when it
 *   is left out
 * @returns {?number} The seconds since 1970 at the first second whose
 *   date in the zone is the day, or null when the text is no day of the
 *   calendar written that way
 * @throws {RangeError} When the zone is not one `canonicalTimeZone` takes
 */
export function dayStartSeconds(day, zone = "UTC") {
  return startSeconds(day, zone, 0);
}

/**
 * The start of the day after a day, in UTC or in a time zone: where a
 * range that ends with the day ends.
 *
 * @param {*} day - The day, written YYYY-MM-DD, such as 2026-11-01
 * @param {string} [zone] - The time zone the day is read in, named as
 *   `canonicalTimeZone` takes it, such as America/New_York; UTC when it
 *   is left out
 * @returns {?number} The seconds since 1970 at the first second whose
 *   date in the zone is the day after, or null when the text is no day of
 *   the calendar written that way
 * @throws {RangeError} When the zone is not one `canonicalTimeZone` takes
 */
export function nextDayStartSeconds(day, zone = "UTC") {
  return startSeconds(day, zone, 1);
}
