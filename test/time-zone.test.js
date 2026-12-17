/**
 * Tests of `lib/time-zone.js`, which reads a time zone's name, as a
 * command line or a settings file gives one, and the time zone the
 * platform runs in.
 * @module test/time-zone.test
 *
 * The platform's zone is read in a program the test starts, with the zone
 * the test names in `TZ`, the variable Node reads its zone from, so the
 * results are the same on a computer in any zone.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { InvalidArgumentError } from "commander";
import {
  canonicalTimeZone,
  platformTimeZone,
  timeZoneArgument,
  validTimeZones,
} from "../lib/time-zone.js";
import { childEnvironment } from "./helpers/child-environment.js";

/** The module, for a program a test starts. */
const MODULE = new URL("../lib/time-zone.js", import.meta.url).href;

/**
 * The zone `platformTimeZone` gives in a program started with a zone in
 * `TZ`.
 *
 * @param {string} zone - The zone, as `TZ` names it
 * @returns {?string} What `platformTimeZone` gave
 */
function platformZoneWith(zone) {
  const run = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import { platformTimeZone } from ${JSON.stringify(MODULE)};
console.log(JSON.stringify(platformTimeZone()));`,
    ],
    { encoding: "utf8", env: { ...childEnvironment(), TZ: zone } },
  );
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

describe("validTimeZones", () => {
  it("lists the zones Node's time zone database lists, and UTC, sorted", () => {
    const zones = validTimeZones();
    for (const zone of Intl.supportedValuesOf("timeZone"))
      assert.ok(zones.includes(zone), zone);
    assert.ok(zones.includes("UTC"));
    assert.deepEqual(zones, [...zones].sort());
  });
});

describe("canonicalTimeZone", () => {
  it("gives a zone's name as the list spells it, matched in any letter case and trimmed", () => {
    assert.equal(canonicalTimeZone("America/Chicago"), "America/Chicago");
    assert.equal(canonicalTimeZone("america/chicago"), "America/Chicago");
    assert.equal(canonicalTimeZone(" Europe/London "), "Europe/London");
    assert.equal(canonicalTimeZone("utc"), "UTC");
  });

  it("takes a region's current name as the listed zone Intl resolves it to: Asia/Kolkata", () => {
    const zone = canonicalTimeZone("Asia/Kolkata");
    assert.match(zone, /^Asia\/(Kolkata|Calcutta)$/);
    assert.ok(validTimeZones().includes(zone));
  });

  it("refuses an abbreviation, which can name several clocks, an offset, a name the platform does not know, and what is no text", () => {
    for (const name of [
      "CDT",
      "CST",
      "EST",
      "EST5EDT",
      "+05:00",
      "Nowhere/Fake",
      "",
      null,
      undefined,
      5,
    ])
      assert.equal(canonicalTimeZone(name), null, String(name));
  });
});

describe("timeZoneArgument", () => {
  it("gives the zone as the list spells it", () => {
    assert.equal(timeZoneArgument("america/new_york"), "America/New_York");
    assert.equal(timeZoneArgument("UTC"), "UTC");
  });

  it("refuses a name the list does not take, in the words commander prints after the option's name", () => {
    for (const value of ["CST", "Nowhere/Fake", ""])
      assert.throws(() => timeZoneArgument(value), {
        name: InvalidArgumentError.name,
        message:
          "It is not a time zone named in full, such as America/Chicago, or UTC.",
      });
  });
});

describe("platformTimeZone", () => {
  it("gives the zone the platform runs in, read when it is asked for, as the list spells it", () => {
    assert.equal(platformZoneWith("America/Chicago"), "America/Chicago");
    assert.equal(platformZoneWith("UTC"), "UTC");
    assert.equal(
      platformZoneWith("Asia/Kolkata"),
      canonicalTimeZone("Asia/Kolkata"),
    );
  });

  it("gives, in the test's own program, a zone the list takes, or null", () => {
    const zone = platformTimeZone();
    assert.ok(zone === null || validTimeZones().includes(zone), String(zone));
  });

  it("gives null when the platform names no zone the list takes", () => {
    assert.equal(platformZoneWith("Nowhere/Fake"), null);
    assert.equal(platformZoneWith("EST5EDT"), null);
  });
});
