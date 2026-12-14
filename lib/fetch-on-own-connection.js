/**
 * A fetch that gives each request a connection of its own, for a download
 * that is tried again when its connection crawls.
 * @module lib/fetch-on-own-connection
 *
 * What: `fetchOnOwnConnection` takes a url and the options Node's fetch
 * takes, of which it reads `signal`, and gives the answer as a Response,
 * its body read in full, as `fetchWithinTimeLimit` reads it. It follows a
 * redirect, as GitHub answers the download of a release's file with one,
 * up to `MOST_REDIRECTS`.
 *
 * Why: Node's fetch keeps a connection open, and sends the next request to
 * the same host over it. From Node 26, it speaks HTTP/2 to a server that
 * offers it, as GitHub's servers of release files do, and every request to
 * that host then shares one connection, the try after an aborted one
 * included. A download stopped because its connection crawls is tried
 * again on that same connection, and crawls again. A connection of its
 * own makes each try a new one.
 *
 * How: `node:https`, or `node:http` for an http url, with `agent: false`,
 * which opens a connection for the one request, and speaks HTTP/1.1, under
 * which no other request shares it. The signal destroys the request, and
 * with it the connection, and the function then throws the signal's
 * reason, as Node's fetch does: a `TimeoutError` when the signal is a time
 * limit's.
 *
 * Fit: the runners of actionlint and zizmor download their releases'
 * archives with it (`lib/pinned-release.js`), through
 * `fetchWithinTimeLimit`, which gives each try its time limit.
 */

import http from "node:http";
import https from "node:https";

/** The most redirects one fetch follows, as Node's fetch does. */
export const MOST_REDIRECTS = 20;

/** The statuses that redirect, with a url in the answer's `location`. */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/** The statuses whose answer has no body, which a Response refuses one. */
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

/** The module that sends a request, by the url's protocol. */
const CLIENTS = Object.freeze({ "http:": http, "https:": https });

/**
 * Fetches a url over a connection of its own, following its redirects,
 * each over a new connection.
 *
 * @param {string|URL} url - The url
 * @param {{signal?: AbortSignal}} [options] - A signal that aborts the request
 * @returns {Promise<Response>} The answer, its body read in full
 * @throws {TypeError} When the url's protocol is neither http nor https, or
 *   the redirects pass `MOST_REDIRECTS`
 * @throws {Error} The signal's reason, when it aborts; or the connection's
 *   error, when it fails or breaks before the answer ends
 */
export async function fetchOnOwnConnection(url, options = {}) {
  let address = new URL(url);
  for (let redirects = 0; ; redirects += 1) {
    const answer = await answerOf(address, options.signal);
    const { location } = answer.headers;
    if (!REDIRECT_STATUSES.has(answer.status) || location === undefined) {
      return responseOf(answer);
    }
    if (redirects === MOST_REDIRECTS) {
      throw new TypeError(`${url}: more than ${MOST_REDIRECTS} redirects`);
    }
    address = new URL(location, address);
  }
}

/**
 * A Response that holds an answer.
 *
 * @param {{status: number, statusText: string, headers: Object<string, string|string[]>, body: Buffer}} answer - The answer
 * @returns {Response} The Response
 */
function responseOf({ status, statusText, headers, body }) {
  const fields = new Headers();
  for (const [name, value] of Object.entries(headers)) {
    for (const each of [value].flat()) fields.append(name, each);
  }
  return new Response(NULL_BODY_STATUSES.has(status) ? null : body, {
    status,
    statusText,
    headers: fields,
  });
}

/**
 * Sends one GET request over a new connection, and reads its answer.
 *
 * @param {URL} address - The url
 * @param {AbortSignal} [signal] - A signal that aborts the request
 * @returns {Promise<{status: number, statusText: string, headers: Object<string, string|string[]>, body: Buffer}>} The answer
 */
function answerOf(address, signal) {
  const client = Object.hasOwn(CLIENTS, address.protocol)
    ? CLIENTS[address.protocol]
    : undefined;
  if (client === undefined) {
    return Promise.reject(
      new TypeError(`${address.href}: not an http or https url`),
    );
  }
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const request = client.get(address, { agent: false }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", fail);
      response.on("end", () => {
        signal?.removeEventListener("abort", stop);
        resolve({
          status: response.statusCode,
          statusText: response.statusMessage,
          headers: response.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    request.on("error", fail);
    signal?.addEventListener("abort", stop, { once: true });

    /** Ends the request, and its connection, with the signal's reason. */
    function stop() {
      request.destroy();
      reject(signal.reason);
    }

    /**
     * Ends the request with an error of its connection.
     *
     * @param {Error} error - The error
     */
    function fail(error) {
      signal?.removeEventListener("abort", stop);
      reject(error);
    }
  });
}
