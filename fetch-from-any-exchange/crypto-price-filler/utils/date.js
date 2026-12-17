/**
 * Date utility functions for Crypto Price Filler
 * @module utils/date
 * @description Reading a row's date to UTC milliseconds, in a time zone.
 * Used by getCryptoPrice to convert local time inputs into UTC timestamps.
 *
 * A row's date is read in a time zone named in full, such as
 * America/Chicago, or UTC, as `canonicalTimeZone` (`lib/time-zone.js`)
 * takes it. Each row gets the offset its zone had at that moment, so a
 * file that crosses a change to or from daylight saving time is read
 * right on both sides of it.
 *
 * @author Christopher M. Balz with Grok and Claude.ai
 */

import { DateTime } from "luxon";
import { canonicalTimeZone } from "../../../lib/time-zone.js";
import { logv } from "./log.js";

/**
 * Reads a date, written as the wall clock of a time zone, to UTC
 * milliseconds, with the offset the zone had at that moment.
 *
 * @param {string} dateStr - Date in format 'yyyy-MM-dd HH:mm:ss'
 * @param {string} timeZone - A zone `canonicalTimeZone` takes, such as 'America/Chicago' or 'UTC'
 * @param {boolean} [verbose=false] - Enable verbose logging
 * @returns {number|null} UTC milliseconds, or null if the date is empty or not in the format
 * @throws {Error} When the time zone is not one `canonicalTimeZone` takes
 */
export function parseInputToUtcMs(dateStr, timeZone, verbose = false) {
  const zone = canonicalTimeZone(timeZone);
  if (zone === null) {
    throw new Error(
      `Not a valid time zone: ${timeZone}. Use a full name such as America/Chicago, or UTC.`,
    );
  }
  const safeStr = (dateStr ?? "").trim();
  if (safeStr === "") {
    logv(verbose, 1, "Empty date string - returning null");
    return null;
  }
  const local = DateTime.fromFormat(safeStr, "yyyy-MM-dd HH:mm:ss", { zone });
  if (!local.isValid) {
    logv(
      verbose,
      1,
      `Invalid date format: "${safeStr}" - ${local.invalidExplanation ?? "unknown reason"}`,
    );
    return null;
  }
  logv(verbose, 1, `"${safeStr}" in ${zone} is ${local.toUTC().toISO()}`);
  return local.toMillis();
}
