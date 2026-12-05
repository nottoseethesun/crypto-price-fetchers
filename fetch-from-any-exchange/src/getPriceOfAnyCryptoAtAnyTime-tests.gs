/**
 * getPriceOfAnyCryptoAtAnyTime-tests.gs: the tests of
 * getPriceOfAnyCryptoAtAnyTime.gs that run in Apps Script,
 * Google's platform for scripts that run inside its apps, against the real
 * services, from the editor's "Run" button: test, the one to run, which
 * runs the two others, testCoinGeckoUnderTheLock and testGetCryptoPrice,
 * and sums them up. A case whose call gets the busy message or the daily
 * quota's, as when Apps Script refuses the call's requests, is not
 * checked: it neither passes nor fails, and the summaries name it.
 *
 * The repo's build step, `npm run build apps-script` (npm is the package
 * manager of Node, the program that runs JavaScript outside a browser),
 * joins it with
 * getPriceOfAnyCryptoAtAnyTime.gs,
 * getPriceOfAnyCryptoAtAnyTime-requests.gs and
 * getPriceOfAnyCryptoAtAnyTime-sources.gs into the one file
 * pasted into a spreadsheet's Apps Script project; the sheet needs it for
 * nothing but these tests.
 *
 * @see https://github.com/nottoseethesun/crypto-price-fetchers
 */

// Declared in getPriceOfAnyCryptoAtAnyTime.gs and
// getPriceOfAnyCryptoAtAnyTime-requests.gs, in the same project:
/* global getCryptoPrice, EXCHANGE_BUSY_MESSAGES, EXCHANGE_QUOTA_MESSAGES */

/**
 * A test's verdicts: it passed, it failed, or the services gave it no
 * answer to check.
 */
const CRYPTO_PRICE_TEST_VERDICTS = Object.freeze({
  PASS: "PASS",
  FAIL: "FAIL",
  NOT_CHECKED: "NOT CHECKED",
});

/**
 * Whether getCryptoPrice gave no answer of its own, but the message of a
 * call the services gave no answer to: the busy one, or the daily
 * quota's, as when Apps Script refuses the call's requests
 * (EXCHANGE_BUSY_MESSAGES, EXCHANGE_QUOTA_MESSAGES). A case that gets one
 * is not checked.
 *
 * @param {*} result - What getCryptoPrice gave
 * @returns {boolean} Whether it is such a message
 */
function cryptoPriceTestUnanswered(result) {
  return (
    typeof result === "string" &&
    [
      ...Object.values(EXCHANGE_BUSY_MESSAGES),
      ...Object.values(EXCHANGE_QUOTA_MESSAGES),
    ].includes(result)
  );
}

/** ============================================================================
 *                                 TESTS
 * ========================================================================== */

/**
 * Master test entry point. Runs all test suites.
 */
function test() {
  console.log("══════════════════════════════════════════════════════════════");
  console.log("MASTER TEST SUITE - " + new Date().toISOString());
  console.log(
    "getCryptoPrice, in four files: the function, its requests, its sources, and these tests",
  );
  console.log(
    "══════════════════════════════════════════════════════════════\n",
  );

  const results = [];

  // The lock's path first: it is quick
  results.push({
    name: "CoinGecko under the lock",
    verdict: testCoinGeckoUnderTheLock(),
  });

  // Run main price tests
  results.push({
    name: "Price Fetching",
    verdict: testGetCryptoPrice(),
  });

  // Summary
  console.log(
    "\n══════════════════════════════════════════════════════════════",
  );
  console.log("MASTER TEST SUMMARY");
  console.log("══════════════════════════════════════════════════════════════");
  const { PASS, FAIL, NOT_CHECKED } = CRYPTO_PRICE_TEST_VERDICTS;
  const marks = { [PASS]: "✓", [FAIL]: "✗", [NOT_CHECKED]: "–" };
  results.forEach((r) => {
    const unchecked =
      r.verdict === NOT_CHECKED
        ? ": not checked in full, as the services gave no answer"
        : "";
    console.log(`  ${marks[r.verdict]} ${r.name}${unchecked}`);
  });
  const verdicts = results.map((r) => r.verdict);
  const overall = verdicts.includes(FAIL)
    ? "SOME FAILED"
    : verdicts.includes(NOT_CHECKED)
      ? "NONE FAILED, SOME NOT CHECKED: run test again later"
      : "ALL PASSED";
  console.log(`\nOverall: ${overall}`);
  console.log("══════════════════════════════════════════════════════════════");
}

/**
 * Prices GRC, for which the script asks MEXC nothing, so getCryptoPrice's lookup goes on
 * to CoinGecko while getCryptoPrice holds the script lock. CoinGecko's
 * step takes no lock of its own. The test passes when the call gives a
 * price, or the message for no data, and is not checked when it gets the
 * busy message or the daily quota's (cryptoPriceTestUnanswered).
 *
 * @returns {string} The verdict, of CRYPTO_PRICE_TEST_VERDICTS
 */
function testCoinGeckoUnderTheLock() {
  console.log("\n┌── CoinGecko, priced while getCryptoPrice holds the lock");
  console.log("│ GRC has no MEXC pair, so its price comes from CoinGecko");
  console.log(
    "├──────────────────────────────────────────────────────────────",
  );

  const startTime = new Date().getTime();

  const result = getCryptoPrice(
    "grc",
    "2026-02-08 12:00:00",
    "CST",
    "high",
    200, // Normal delay to test real lock behavior
  );

  const durationMs = new Date().getTime() - startTime;

  console.log(
    `│ Result: ${typeof result === "number" ? result.toFixed(8) : result}`,
  );
  console.log(`│ Duration: ${durationMs} ms`);

  const { PASS, FAIL, NOT_CHECKED } = CRYPTO_PRICE_TEST_VERDICTS;
  let verdict = FAIL;
  if (cryptoPriceTestUnanswered(result)) verdict = NOT_CHECKED;
  else if (
    typeof result === "number" ||
    (typeof result === "string" && result.includes("No data"))
  )
    verdict = PASS;
  console.log(`│ Status: ${verdict}`);
  console.log(
    "└──────────────────────────────────────────────────────────────",
  );

  return verdict;
}

/**
 * Tests price fetching across multiple tokens and scenarios. A case is
 * not checked when its call gets the busy message or the daily quota's
 * (cryptoPriceTestUnanswered).
 *
 * @returns {string} The verdict, of CRYPTO_PRICE_TEST_VERDICTS: FAIL when a case failed, else NOT CHECKED when a case was not checked, else PASS
 */
function testGetCryptoPrice() {
  console.log("\n┌── PRICE FETCHING TESTS");
  console.log(
    "├──────────────────────────────────────────────────────────────",
  );

  const testCases = [
    {
      name: "GRC - 2026-02-08 (high)",
      token: "grc",
      dateStr: "2026-02-08 12:00:00",
      tz: "CST",
      mode: "high",
      expectedRange: [0.001, 0.05],
    },
    {
      name: "GRC - 2026-02-08 (low)",
      token: "grc",
      dateStr: "2026-02-08 12:00:00",
      tz: "CST",
      mode: "low",
      expectedRange: [0.001, 0.05],
    },
    {
      name: "XTM - 2026-02-08 (high)",
      token: "xtm",
      dateStr: "2026-02-08 12:00:00",
      tz: "CST",
      mode: "high",
      expectedRange: [0.001, 0.1],
    },
    {
      name: "XTM - 2026-02-08 (low)",
      token: "xtm",
      dateStr: "2026-02-08 12:00:00",
      tz: "CST",
      mode: "low",
      expectedRange: [0.001, 0.1],
    },
    {
      name: "XMR - Older date (high)",
      token: "xmr",
      dateStr: "2025-12-01 14:30:00",
      tz: "UTC",
      mode: "high",
      expectedRange: [380, 450],
    },
    {
      name: "BTC - New Year 2026 (high)",
      token: "btc",
      dateStr: "2026-01-01 00:00:00",
      tz: "UTC",
      mode: "high",
      expectedRange: [85000, 100000],
    },
    {
      name: "BTC - New Year 2026 (close)",
      token: "btc",
      dateStr: "2026-01-01 00:00:00",
      tz: "UTC",
      mode: "close",
      expectedRange: [85000, 100000],
    },
    {
      name: "Invalid token",
      token: "zzzzzzfake",
      dateStr: "2026-02-08 12:00:00",
      tz: "CST",
      mode: "high",
      expectedRange: null,
      // With no CoinPaprika key, the message goes on about the key
      expectedMessage: "No data available from any source",
    },
    {
      name: "Future date",
      token: "xtm",
      // A year from now, so the date stays in the future
      dateStr: new Date(Date.now() + 365 * 86400000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      tz: "CST",
      mode: "high",
      expectedRange: null,
      expectedMessage: "No data available for future dates",
    },
  ];

  const { PASS, FAIL, NOT_CHECKED } = CRYPTO_PRICE_TEST_VERDICTS;
  let passed = 0;
  const failedTests = [];
  const uncheckedTests = [];

  testCases.forEach((test, index) => {
    console.log(`│`);
    console.log(`│ Test ${index + 1}/${testCases.length}: ${test.name}`);
    console.log(`│   Token: ${test.token.toUpperCase()}`);
    console.log(`│   Date:  ${test.dateStr} ${test.tz}`);
    console.log(`│   Mode:  ${test.mode.toUpperCase()}`);

    const startTime = new Date().getTime();

    const result = getCryptoPrice(
      test.token,
      test.dateStr,
      test.tz,
      test.mode,
      0, // Fast mode for tests
    );

    const durationMs = new Date().getTime() - startTime;

    console.log(
      `│   Result: ${typeof result === "number" ? result.toFixed(8) : result}`,
    );
    console.log(`│   Time:   ${durationMs} ms`);

    let isPass = false;
    const unanswered = cryptoPriceTestUnanswered(result);
    if (unanswered) {
      console.log(
        "│   Not checked: the services gave no answer, busy or over the daily quota",
      );
    } else if (test.expectedRange) {
      if (typeof result === "number" && !isNaN(result)) {
        isPass =
          result >= test.expectedRange[0] && result <= test.expectedRange[1];
        console.log(
          `│   Range: ${isPass ? "PASS" : "FAIL"} (${test.expectedRange[0]} - ${test.expectedRange[1]})`,
        );
      } else {
        console.log("│   Range: N/A (got string/error)");
      }
    } else {
      isPass =
        typeof result === "string" && result.startsWith(test.expectedMessage);
      console.log(`│   Expected error: ${isPass ? "PASS" : "FAIL"}`);
    }

    if (unanswered) uncheckedTests.push(test.name);
    else if (isPass) passed++;
    else failedTests.push(test.name);

    if (index < testCases.length - 1) {
      Logger.log(`Sleeping 5s between tests`);
      Utilities.sleep(5000);
    }
  });

  console.log(`│`);
  console.log(
    `│ Summary: ${passed} passed, ${failedTests.length} failed, ${uncheckedTests.length} not checked, of ${testCases.length}`,
  );
  if (failedTests.length > 0) {
    console.log(`│ Failed:`);
    failedTests.forEach((name) => console.log(`│   - ${name}`));
  }
  if (uncheckedTests.length > 0) {
    console.log(`│ Not checked, as the services gave no answer:`);
    uncheckedTests.forEach((name) => console.log(`│   - ${name}`));
  }
  console.log(
    "└──────────────────────────────────────────────────────────────",
  );

  if (failedTests.length > 0) return FAIL;
  return uncheckedTests.length > 0 ? NOT_CHECKED : PASS;
}
