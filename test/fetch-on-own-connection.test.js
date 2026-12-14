/**
 * Tests of `fetchOnOwnConnection` (`lib/fetch-on-own-connection.js`): that
 * it gives each request a connection of its own, a redirect's included;
 * follows redirects, up to its limit; ends a request, and its connection,
 * when its signal aborts; and gives every answer as a Response.
 * @module test/fetch-on-own-connection.test
 *
 * Each test answers from a server on the computer itself, at 127.0.0.1,
 * which notes the port of the connection each request came on; no test
 * asks a service outside the computer.
 */

import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  fetchOnOwnConnection,
  MOST_REDIRECTS,
} from "../lib/fetch-on-own-connection.js";
import { fetchWithinTimeLimit } from "../lib/time-limited-fetch.js";

/** The servers a test started, closed after it. */
const servers = [];

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

/**
 * Starts a server on the computer itself, which answers each request with
 * the handler and notes the port of the connection it came on.
 *
 * @param {function(http.IncomingMessage, http.ServerResponse): void} handler - Answers a request
 * @returns {Promise<{url: string, ports: number[], closed: number[]}>} The server's url, the port of each request, and the port of each connection closed
 */
async function serverAnswering(handler) {
  const ports = [];
  const closed = [];
  const server = http.createServer((request, response) => {
    ports.push(request.socket.remotePort);
    handler(request, response);
  });
  server.on("connection", (socket) => {
    const port = socket.remotePort;
    socket.on("close", () => closed.push(port));
  });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, ports, closed };
}

/**
 * A handler that sends the headers of a 2-megabyte body, then a kilobyte
 * of it every 20 milliseconds: a download that crawls.
 *
 * @param {http.IncomingMessage} request - The request
 * @param {http.ServerResponse} response - Its answer
 */
function crawl(request, response) {
  response.writeHead(200, { "content-length": String(2 * 1024 * 1024) });
  const timer = setInterval(() => response.write(Buffer.alloc(1024)), 20);
  response.on("close", () => clearInterval(timer));
}

describe("fetchOnOwnConnection", () => {
  it("follows a redirect, as GitHub answers the download of a release's file, and gives the answer's status, headers and body", async () => {
    const server = await serverAnswering((request, response) => {
      if (request.url === "/release") {
        response.writeHead(302, { location: "/archive" });
        response.end();
        return;
      }
      response.writeHead(200, { "x-file": "archive" });
      response.end("the archive's bytes");
    });
    const answer = await fetchOnOwnConnection(`${server.url}/release`);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("x-file"), "archive");
    assert.equal(await answer.text(), "the archive's bytes");
  });

  it("opens a new connection for each request, a redirect's included, so that no two share one", async () => {
    const server = await serverAnswering((request, response) => {
      if (request.url === "/release") {
        response.writeHead(302, { location: "/archive" });
        response.end();
        return;
      }
      response.end("the archive's bytes");
    });
    await fetchOnOwnConnection(`${server.url}/release`);
    await fetchOnOwnConnection(`${server.url}/archive`);
    assert.equal(server.ports.length, 3);
    assert.equal(new Set(server.ports).size, 3);
  });

  it("ends the request, and closes its connection, when its signal aborts, and throws the signal's reason, a TimeoutError for a time limit's", async () => {
    const server = await serverAnswering(crawl);
    await assert.rejects(
      fetchOnOwnConnection(`${server.url}/archive`, {
        signal: AbortSignal.timeout(200),
      }),
      { name: "TimeoutError" },
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(server.closed, server.ports);
  });

  it("gives a try that fetchWithinTimeLimit stops at its limit, and the next try, two connections, so the next try does not crawl on the first's", async () => {
    let requests = 0;
    const server = await serverAnswering((request, response) => {
      requests += 1;
      if (requests === 1) {
        crawl(request, response);
        return;
      }
      response.end("the archive's bytes");
    });
    const limits = {
      timeoutMs: 300,
      name: "GitHub",
      fetch: fetchOnOwnConnection,
    };
    await assert.rejects(
      fetchWithinTimeLimit(`${server.url}/archive`, {}, limits),
      /GitHub gave no answer within 0\.3 seconds/,
    );
    const answer = await fetchWithinTimeLimit(
      `${server.url}/archive`,
      {},
      limits,
    );
    assert.equal(await answer.text(), "the archive's bytes");
    assert.equal(new Set(server.ports).size, 2);
  });

  it("throws the error of a connection that breaks before its answer ends", async () => {
    const server = await serverAnswering((request, response) => {
      response.writeHead(200, { "content-length": "1000" });
      response.write("ten bytes.");
      setTimeout(() => request.socket.destroy(), 50);
    });
    await assert.rejects(fetchOnOwnConnection(`${server.url}/archive`));
  });

  it(`stops after ${MOST_REDIRECTS} redirects, as Node's fetch does`, async () => {
    const server = await serverAnswering((request, response) => {
      response.writeHead(302, { location: "/again" });
      response.end();
    });
    await assert.rejects(
      fetchOnOwnConnection(`${server.url}/again`),
      (error) =>
        error.name === "TypeError" &&
        error.message.endsWith(`: more than ${MOST_REDIRECTS} redirects`),
    );
    assert.equal(server.ports.length, MOST_REDIRECTS + 1);
  });

  it("gives an answer of status 404 as a Response, which its caller checks, rather than throwing", async () => {
    const server = await serverAnswering((request, response) => {
      response.writeHead(404);
      response.end("Not Found");
    });
    const answer = await fetchOnOwnConnection(`${server.url}/missing`);
    assert.equal(answer.status, 404);
    assert.equal(await answer.text(), "Not Found");
  });

  it("gives an answer of status 204, which has no body, as a Response whose body is null", async () => {
    const server = await serverAnswering((request, response) => {
      response.writeHead(204);
      response.end();
    });
    const answer = await fetchOnOwnConnection(`${server.url}/nothing`);
    assert.equal(answer.status, 204);
    assert.equal(answer.body, null);
  });

  it("refuses a url that is neither http nor https, and sends nothing", async () => {
    await assert.rejects(fetchOnOwnConnection("ftp://127.0.0.1/archive"), {
      name: "TypeError",
      message: /not an http or https url/,
    });
  });

  it("throws at once, and sends nothing, when its signal has aborted already", async () => {
    const server = await serverAnswering((request, response) => {
      response.end("the archive's bytes");
    });
    await assert.rejects(
      fetchOnOwnConnection(`${server.url}/archive`, {
        signal: AbortSignal.abort(),
      }),
      { name: "AbortError" },
    );
    assert.deepEqual(server.ports, []);
  });
});
