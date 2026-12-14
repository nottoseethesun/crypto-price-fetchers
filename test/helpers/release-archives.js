/**
 * Stand-ins for the releases of the programs the lint runs from GitHub,
 * actionlint and zizmor, for the tests of `lib/pinned-release.js` and of
 * the two bins' command lines: tar archives built in the test, their
 * SHA-256, and a fetch that serves them.
 * @module test/helpers/release-archives
 */

import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

/**
 * A tar archive of files, in the ustar layout the releases' archives use.
 *
 * @param {Array<{name: string, bytes: Buffer, type?: string}>} files - Its files, in order
 * @returns {Buffer} The archive, uncompressed
 */
export function tarOf(files) {
  const blocks = [];
  for (const { name, bytes, type = "0" } of files) {
    const header = Buffer.alloc(512, 0);
    header.write(name, 0, 100, "utf8");
    header.write("0000755\0", 100);
    header.write("0000000\0", 108);
    header.write("0000000\0", 116);
    header.write(`${bytes.length.toString(8).padStart(11, "0")}\0`, 124);
    header.write("00000000000\0", 136);
    header.write("        ", 148);
    header.write(type, 156);
    header.write("ustar\0", 257);
    header.write("00", 263);
    let sum = 0;
    for (const byte of header) sum += byte;
    header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
    blocks.push(header, bytes);
    blocks.push(Buffer.alloc((512 - (bytes.length % 512)) % 512, 0));
  }
  blocks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(blocks);
}

/**
 * The SHA-256 of some bytes.
 *
 * @param {Buffer} bytes - The bytes
 * @returns {string} Their checksum, in hex
 */
export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * A stand-in archive, as a release's: docs first, then the program.
 *
 * @param {string} name - The program's name in the archive
 * @param {string} program - The program, a shell script
 * @returns {Buffer} The archive, compressed with gzip
 */
export function archiveOf(name, program) {
  return gzipSync(
    tarOf([
      { name: "README.md", bytes: Buffer.from(`# ${name}\n`) },
      { name, bytes: Buffer.from(program) },
    ]),
  );
}

/**
 * A fetch that serves bytes by url, and 404 for any other, keeping the
 * urls asked for in its `requests` array; it gives up when the request's
 * signal aborts, as Node's fetch does.
 *
 * @param {Object<string, Buffer>} served - The bytes, by url
 * @returns {function(string, Object): Promise<Response>} The fetch
 */
export function serving(served) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    init.signal?.throwIfAborted();
    requests.push(url);
    return Object.hasOwn(served, url)
      ? new Response(served[url], { status: 200 })
      : new Response("Not found", { status: 404 });
  };
  fetch.requests = requests;
  return fetch;
}
