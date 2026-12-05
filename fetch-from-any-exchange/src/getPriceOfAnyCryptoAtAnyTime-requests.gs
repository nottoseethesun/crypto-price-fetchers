/**
 * getPriceOfAnyCryptoAtAnyTime-requests.gs: the requests of
 * getCryptoPrice, the Sheets script's custom function, and the time a call
 * may use for them, with what a cell shows when a request of the call is
 * cut short, or Apps Script refuses one for its daily quota of requests.
 *
 * Part of the crypto-price-fetchers repo's Sheets script
 * getPriceOfAnyCryptoAtAnyTime. The repo's build step joins this file with
 * getPriceOfAnyCryptoAtAnyTime.gs, getPriceOfAnyCryptoAtAnyTime-sources.gs
 * and getPriceOfAnyCryptoAtAnyTime-tests.gs into the one file pasted into
 * a spreadsheet's project in Apps Script. getCryptoPrice starts and ends
 * each call's budget, and the price sources send their requests through
 * fetchWithRetries. The script is in four files to keep each under the
 * 500 lines of code; its header, in getPriceOfAnyCryptoAtAnyTime.gs, says
 * what it does.
 *
 * @see https://github.com/nottoseethesun/crypto-price-fetchers
 */

// Declared in getPriceOfAnyCryptoAtAnyTime.gs, in the same project:
/* global CONFIG */

/** ============================================================================
 *                          THE CALL'S BUDGET
 * ========================================================================== */

/**
 * The time a call of getCryptoPrice may use, its waits included.
 * A call waits for the lock or
 * for a request refused as one too many only while the wait fits in it,
 * and sends no request once it is used; when no source then gave a price,
 * the cell shows the busy message, and the cell's answer is not cached
 * (CALL, below).
 * Not a setting.
 */
const CALL_BUDGET_MS = 25000;

/**
 * The time a call of getCryptoPrice has used, for its budget
 * (CALL_BUDGET_MS): when it began, or null outside a call; the waits it
 * asked for; and how many of its requests were cut short: refused as one
 * too many past the last try or the time left to wait, answered with a
 * server error (5xx) or a request timeout (408), given no response, or not
 * sent for want of time. A request cut short says nothing of
 * whether its source has a price, so no source keeps the lack of an answer
 * from one, and a call with one, which no source priced, shows the busy
 * message rather than no data. Outside a call the count only grows. Last,
 * whether a request of the call was refused for Apps Script's daily quota
 * of requests, or not sent because the script keeps such a refusal
 * (exchangeQuotaKept): a call with one, which no source priced, shows the
 * quota's message rather than the busy one.
 */
const CALL = {
  startMs: null,
  waitedMs: 0,
  cutRequests: 0,
  quotaRefused: false,
};

/**
 * The time the call has used: the time since it began, or the waits it
 * asked for, whichever is more, so a wait counts though the clock does not
 * move for it, as under a stand-in.
 *
 * @return {number} The time, in ms; 0 outside a call
 */
function callTimeUsedMs() {
  if (CALL.startMs === null) return 0;
  return Math.max(Date.now() - CALL.startMs, CALL.waitedMs);
}

/**
 * Whether the call has time for a wait of this long, within its budget;
 * always, outside a call, as when a test function runs from the editor.
 *
 * @param {number} milliseconds - The wait
 * @return {boolean} Whether it fits
 */
function callHasTimeFor(milliseconds) {
  return (
    CALL.startMs === null || callTimeUsedMs() + milliseconds <= CALL_BUDGET_MS
  );
}

/**
 * Waits, and counts the wait against the call's budget.
 *
 * @param {number} milliseconds - The wait
 */
function waitInCall(milliseconds) {
  CALL.waitedMs += milliseconds;
  Utilities.sleep(milliseconds);
}

/** ============================================================================
 *                          REQUESTS
 * ========================================================================== */

/**
 * Asks a url, and asks it again after each wait in CONFIG.RETRY_DELAYS_MS
 * while the provider refuses it as one too many (status 429), within the
 * time the call has left (callHasTimeFor). Returns the last response,
 * whatever its status; or null when the request got no response at all,
 * for which UrlFetchApp.fetch throws, as on a timeout or a refused
 * connection, or the call had no
 * time left to send it. A refusal as one too many still there after the
 * last try, or one the call has no time left to wait out, an answer with a
 * server error (5xx) or a request timeout (408), a request with no
 * response, and a request it has no time to send are counted as cut short
 * (CALL.cutRequests): the source then answers nothing, which is no answer
 * to keep, since none of them says whether it has a price. A request
 * Apps Script refuses for its daily quota is one with no response, and the
 * script keeps that refusal (keepExchangeQuotaRefusal), during which it
 * sends no request (exchangeQuotaKept), each counted as cut short.
 */
function fetchWithRetries(url, headers, label) {
  const delays = CONFIG.RETRY_DELAYS_MS;
  for (let attempt = 0; ; attempt++) {
    if (!callHasTimeFor(0)) {
      Logger.log(`${label}: the call has used its time, so it is not sent`);
      CALL.cutRequests += 1;
      return null;
    }
    if (exchangeQuotaKept()) {
      Logger.log(
        `${label}: the script keeps Apps Script's refusal for its daily quota, so it is not sent`,
      );
      CALL.cutRequests += 1;
      CALL.quotaRefused = true;
      return null;
    }
    let response;
    try {
      response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        headers: headers,
      });
    } catch (e) {
      Logger.log(`${label} got no response: ${e.message}`);
      CALL.cutRequests += 1;
      if (String(e.message).includes(EXCHANGE_QUOTA_REFUSAL))
        keepExchangeQuotaRefusal();
      return null;
    }
    const code = response.getResponseCode();
    if (code >= 500 || code === 408) {
      Logger.log(`${label} answered ${code}, which says nothing of its data`);
      CALL.cutRequests += 1;
      return response;
    }
    if (code !== 429) return response;
    if (attempt >= delays.length || !callHasTimeFor(delays[attempt])) {
      Logger.log(
        attempt >= delays.length
          ? `${label} answered 429 to every try`
          : `${label} answered 429, and the call has no time left to wait`,
      );
      CALL.cutRequests += 1;
      return response;
    }
    Logger.log(
      `${label} answered 429 - waiting ${delays[attempt]} ms (try ${attempt + 2} of ${delays.length + 1} next)`,
    );
    waitInCall(delays[attempt]);
  }
}

/** The json body of a response with status 200, or null for any other status, a body that is not json, or no response */
function jsonOf(response, label) {
  if (response === null) return null;
  const code = response.getResponseCode();
  if (code !== 200) {
    Logger.log(`${label} failed: HTTP ${code}`);
    return null;
  }
  try {
    return JSON.parse(response.getContentText());
  } catch (e) {
    Logger.log(`${label} gave a body that is not json: ${e.message}`);
    return null;
  }
}

/** An api key set in CONFIG, trimmed, or null when none is set */
function configuredKey(key) {
  if (typeof key !== "string" || key.trim() === "") return null;
  return key.trim();
}

/**
 * What a cell shows when the call got no script lock in its tries, or no
 * source gave a price and a request was cut short: refused as one too many
 * past what the call could wait out, answered with a server error or a
 * request timeout, given no response, or not sent for want of time; a
 * request refused for the daily quota, or not sent while the script keeps
 * that refusal, gives the quota's message instead
 * (`EXCHANGE_QUOTA_MESSAGES`). The menu's Clean up errors runs again each cell that shows
 * one of them: with the menu, while its timer is off; while its timer is
 * on; and without the menu, as in the script's Node version.
 *
 * @type {{MENU: string, RETRYING: string, ALONE: string}}
 */
const EXCHANGE_BUSY_MESSAGES = Object.freeze({
  MENU: "⌛ Busy: Clean up errors",
  RETRYING: "⌛ Busy: retrying by itself",
  ALONE: "⌛ Busy: ask again later",
});

/**
 * The script property the menu's Retry busy cells by itself keeps as "on"
 * while its timer is on (`RETRY_PROPERTY` in the menu's file).
 *
 * @type {string}
 */
const EXCHANGE_RETRY_PROPERTY = "retryBusyCells";

// Declared in src/crypto-price-fetchers-menu.gs, which the built file holds
// before this part; a copy without the menu has none:
/* global cleanUpErrors */

/**
 * The busy message for a cell: with the menu, it names Clean up errors,
 * or, while the menu's timer is on, says the cell runs again by itself;
 * without the menu, it says to ask again.
 *
 * @return {string} The message
 */
function exchangeBusyMessage() {
  return exchangeMessageOf(EXCHANGE_BUSY_MESSAGES);
}

/**
 * The message of a set for a cell: with the menu, the one that names Clean
 * up errors, or, while the menu's timer is on, the one that says the cell
 * runs again by itself; without the menu, the one that says to ask again.
 *
 * @param {{MENU: string, RETRYING: string, ALONE: string}} messages - The set
 * @return {string} The message
 */
function exchangeMessageOf(messages) {
  if (typeof cleanUpErrors !== "function") return messages.ALONE;
  const timer = PropertiesService.getScriptProperties().getProperty(
    EXCHANGE_RETRY_PROPERTY,
  );
  return timer === "on" ? messages.RETRYING : messages.MENU;
}

/**
 * The start of the error the script reads as Apps Script's refusal for
 * its daily quota of requests, as in "Service invoked too many times for
 * one day: urlfetch.".
 *
 * @type {string}
 */
const EXCHANGE_QUOTA_REFUSAL = "Service invoked too many times for one day";

/**
 * How long, in seconds, the script keeps a refusal for the daily quota and
 * sends no request, from any cell; the first request after it is sent as
 * any other, and a new refusal is kept again. Not a setting.
 *
 * @type {number}
 */
const EXCHANGE_QUOTA_PAUSE_SECONDS = 3600;

/**
 * The key, in the script cache, of a refusal for the daily quota. The
 * current-price script keeps and reads the same key
 * (`DEXTOOLS_QUOTA_CACHE_KEY`), so a refusal either script meets holds
 * both, and the menu's timer reads it.
 *
 * @type {string}
 */
const EXCHANGE_QUOTA_CACHE_KEY = "urlfetchQuotaUsedUp";

/**
 * What a cell shows when no source gave a price because Apps Script
 * refused a request for its daily quota, or the script keeps such a
 * refusal: with the menu, while its timer is off; while its timer is on;
 * and without the menu. The menu's Clean up errors runs again each cell
 * that shows one of them, and its timer does once the refusal is no longer
 * kept.
 *
 * @type {{MENU: string, RETRYING: string, ALONE: string}}
 */
const EXCHANGE_QUOTA_MESSAGES = Object.freeze({
  MENU: "⌛ Daily request quota used up: Clean up errors later",
  RETRYING: "⌛ Daily request quota used up: retrying by itself",
  ALONE: "⌛ Daily request quota used up: ask again later",
});

/**
 * The quota's message for a cell (exchangeMessageOf).
 *
 * @return {string} The message
 */
function exchangeQuotaMessage() {
  return exchangeMessageOf(EXCHANGE_QUOTA_MESSAGES);
}

/**
 * Whether the script keeps a refusal for the daily quota.
 *
 * @return {boolean} Whether it does
 */
function exchangeQuotaKept() {
  return CacheService.getScriptCache().get(EXCHANGE_QUOTA_CACHE_KEY) !== null;
}

/**
 * Keeps a refusal for the daily quota for EXCHANGE_QUOTA_PAUSE_SECONDS, for
 * every cell, and marks the call (CALL.quotaRefused).
 */
function keepExchangeQuotaRefusal() {
  CALL.quotaRefused = true;
  CacheService.getScriptCache().put(
    EXCHANGE_QUOTA_CACHE_KEY,
    "1",
    EXCHANGE_QUOTA_PAUSE_SECONDS,
  );
  Logger.log(
    `Apps Script's daily quota of requests is used up, so the script sends no request for ${EXCHANGE_QUOTA_PAUSE_SECONDS / 60} minutes`,
  );
}
