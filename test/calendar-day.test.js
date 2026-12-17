/**
 * Tests of `lib/calendar-day.js`, which reads a day of the calendar written
 * YYYY-MM-DD as the start of that day, in UTC or in a time zone, and as
 * the start of the day after it.
 * @module test/calendar-day.test
 *
 * Each case names its time zone, or reads the day in UTC, so the results
 * are the same on a computer in any zone. The zones whose clock skips or
 * repeats midnight are those the time zone database of each supported
 * version of Node gives: America/Havana's skips it on 2026-03-08 and
 * repeats it on 2026-11-01.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dayStartSeconds, nextDayStartSeconds } from "../lib/calendar-day.js";

/** An hour, in seconds. */
const HOUR = 3600;

/**
 * A time in UTC, in seconds since 1970.
 *
 * @param {number} year - The year
 * @param {number} month - The month, counted from 1
 * @param {number} day - The day of the month
 * @param {number} [hour] - The hour, 0 when left out
 * @returns {number} The seconds
 */
function utcSeconds(year, month, day, hour = 0) {
  return Date.UTC(year, month - 1, day, hour) / 1000;
}

describe("dayStartSeconds", () => {
  it("gives the seconds since 1970 at the start of a day, in UTC when no zone is named", () => {
    assert.equal(dayStartSeconds("2026-11-01"), utcSeconds(2026, 11, 1));
    assert.equal(dayStartSeconds("2024-02-29"), utcSeconds(2024, 2, 29));
    assert.equal(dayStartSeconds("1970-01-01"), 0);
    assert.equal(dayStartSeconds("2026-11-01", "UTC"), utcSeconds(2026, 11, 1));
  });

  it("gives the start of a day in the zone named, by its offset that day: America/New_York in summer time and out of it, and Asia/Kolkata, half an hour off the hour", () => {
    assert.equal(
      dayStartSeconds("2026-11-01", "America/New_York"),
      utcSeconds(2026, 11, 1, 4),
    );
    assert.equal(
      dayStartSeconds("2026-11-02", "America/New_York"),
      utcSeconds(2026, 11, 2, 5),
    );
    assert.equal(
      dayStartSeconds("2026-01-01", "Asia/Kolkata"),
      utcSeconds(2025, 12, 31, 18) + HOUR / 2,
    );
  });

  it("takes the zone's name in any letter case", () => {
    assert.equal(
      dayStartSeconds("2026-11-02", "america/new_york"),
      utcSeconds(2026, 11, 2, 5),
    );
  });

  it("starts a day whose clock skips midnight at its first second, 01:00: America/Havana on 2026-03-08", () => {
    assert.equal(
      dayStartSeconds("2026-03-08", "America/Havana"),
      utcSeconds(2026, 3, 8, 5),
    );
  });

  it("starts a day whose clock reaches midnight twice at the first: America/Havana on 2026-11-01, at 00:00 in summer time", () => {
    assert.equal(
      dayStartSeconds("2026-11-01", "America/Havana"),
      utcSeconds(2026, 11, 1, 4),
    );
  });

  it("starts a day a zone skips whole when the next day starts: Pacific/Apia's 2011-12-30", () => {
    assert.equal(
      dayStartSeconds("2011-12-30", "Pacific/Apia"),
      utcSeconds(2011, 12, 30, 10),
    );
    assert.equal(
      dayStartSeconds("2011-12-31", "Pacific/Apia"),
      utcSeconds(2011, 12, 30, 10),
    );
  });

  it("refuses a day the calendar does not have, in UTC and in a zone", () => {
    for (const day of [
      "2026-02-30",
      "2025-02-29",
      "2026-04-31",
      "2026-13-01",
    ]) {
      assert.equal(dayStartSeconds(day), null, day);
      assert.equal(dayStartSeconds(day, "America/New_York"), null, day);
    }
  });

  it("refuses a day written any other way, and what is no text", () => {
    for (const day of [
      "2026-11-1",
      "11/01/2026",
      "2026-11-01T00:00:00Z",
      "20261101",
      " 2026-11-01",
      "",
      undefined,
      null,
      20261101,
    ])
      assert.equal(dayStartSeconds(day), null, String(day));
  });

  it("throws for a zone it does not take, an abbreviation or a name the platform does not know, whatever the day", () => {
    for (const zone of ["EST", "CST", "+05:00", "Nowhere/Fake", null])
      for (const day of ["2026-11-01", "2026-02-30"])
        assert.throws(() => dayStartSeconds(day, zone), RangeError);
  });
});

describe("nextDayStartSeconds", () => {
  it("gives the start of the day after, in UTC when no zone is named, across the end of a month and of a year", () => {
    assert.equal(nextDayStartSeconds("2026-11-01"), utcSeconds(2026, 11, 2));
    assert.equal(nextDayStartSeconds("2024-02-28"), utcSeconds(2024, 2, 29));
    assert.equal(nextDayStartSeconds("2026-12-31"), utcSeconds(2027, 1, 1));
  });

  it("reads the next day's start in the zone, so America/New_York's days of summer time's start and end last 23 and 25 hours", () => {
    const zone = "America/New_York";
    assert.equal(
      nextDayStartSeconds("2026-03-08", zone) -
        dayStartSeconds("2026-03-08", zone),
      23 * HOUR,
    );
    assert.equal(
      nextDayStartSeconds("2026-11-01", zone) -
        dayStartSeconds("2026-11-01", zone),
      25 * HOUR,
    );
    assert.equal(
      nextDayStartSeconds("2026-11-01", zone),
      dayStartSeconds("2026-11-02", zone),
    );
  });

  it("ends America/Havana's days that skip and repeat midnight at the next day's start, 23 and 25 hours later", () => {
    const zone = "America/Havana";
    assert.equal(
      nextDayStartSeconds("2026-03-07", zone),
      utcSeconds(2026, 3, 8, 5),
    );
    assert.equal(
      nextDayStartSeconds("2026-03-08", zone) -
        dayStartSeconds("2026-03-08", zone),
      23 * HOUR,
    );
    assert.equal(
      nextDayStartSeconds("2026-11-01", zone) -
        dayStartSeconds("2026-11-01", zone),
      25 * HOUR,
    );
  });

  it("gives a day a zone skips whole no time: Pacific/Apia's 2011-12-30 ends as it starts", () => {
    assert.equal(
      nextDayStartSeconds("2011-12-30", "Pacific/Apia"),
      dayStartSeconds("2011-12-30", "Pacific/Apia"),
    );
  });

  it("refuses a day the calendar does not have, and throws for a zone it does not take", () => {
    assert.equal(nextDayStartSeconds("2026-02-30"), null);
    assert.equal(nextDayStartSeconds("2026-02-30", "America/New_York"), null);
    assert.throws(() => nextDayStartSeconds("2026-11-01", "EST"), RangeError);
  });
});
