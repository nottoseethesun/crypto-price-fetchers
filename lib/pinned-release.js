/**
 * Runs a program from its author's release on GitHub, checked against the
 * SHA-256 this repo pins: the steps the bins `run-actionlint` and
 * `run-zizmor` share.
 * @module lib/pinned-release
 *
 * What: actionlint and zizmor, the two checkers of GitHub Actions workflow
 * files the lint runs, are no npm packages: each author publishes each
 * release on GitHub as one archive per system, a tar file compressed with
 * gzip that holds the program built for that system. npm audit covers only
 * what npm installs, so a release module, `actionlint/release.js` or
 * `zizmor/release.js`, names one release, the SHA-256 of each archive the
 * owner's systems and CI's need, and the SHA-256 of the program in each.
 * These steps download the archive for the system they run on, refuse it
 * unless its SHA-256 is the one pinned, take the program out, refuse it
 * unless its own SHA-256 is the one pinned beside the archive's, and keep
 * it in a folder of the project they run in. Each run checks the kept
 * program's SHA-256 again before it runs it, and downloads the archive
 * again when the program has changed. A check of a release runs nothing:
 * it downloads every archive the release names and checks each SHA-256
 * and its program's.
 *
 * How:
 *
 * - A download that has no answer within `DOWNLOAD_LIMIT_MS`, or whose
 *   connection breaks, is stopped and tried again, `DOWNLOAD_TRIES` tries
 *   in all. A connection to GitHub's servers of release files can crawl, at
 *   about 20 kilobytes a second, and the runners give each try a connection
 *   of its own (`lib/fetch-on-own-connection.js`), which most often does
 *   not. The last try's failure is named. A download whose status is not
 *   200 is named at once, and not tried again.
 * - Node's zlib opens an archive, and `fileFromTar` reads its entries, each
 *   a 512-byte header (the entry's name, its size in octal, its type)
 *   followed by its bytes in blocks of 512, to the entry that bears the
 *   program's name.
 * - The program is written beside its final name and then renamed, so a
 *   run that stops halfway leaves nothing a later run would take.
 *
 * Fit: `actionlint/index.js` and `zizmor/index.js` declare the two bins'
 * command lines, and each one's action is `runPinnedProgram`, given its
 * release.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { messageOf } from "./message-of.js";
import { fetchWithinTimeLimit } from "./time-limited-fetch.js";

/**
 * How long one try of a download may take, in milliseconds, before it is
 * stopped: a minute. zizmor's archive, the larger, is 10 megabytes, which
 * downloads in a second or two at the owner's usual speed, while over a
 * connection that crawls, at about 20 kilobytes a second, it would take
 * over eight minutes; the next try, over a new connection, goes sooner.
 */
export const DOWNLOAD_LIMIT_MS = 60_000;

/** How many tries a download has, when a try has no answer in time or its connection breaks. */
export const DOWNLOAD_TRIES = 3;

/** The size of a tar header, and of each block an entry's bytes fill. */
const TAR_BLOCK = 512;

/**
 * One archive of a release.
 *
 * @typedef {Object} PinnedArchive
 * @property {string} file - Its file name in the release
 * @property {string} sha256 - Its SHA-256, in hex
 * @property {string} programSha256 - The SHA-256 of the program it holds, in hex
 */

/**
 * A release of a program, as a release module pins it.
 *
 * @typedef {Object} PinnedRelease
 * @property {string} program - The program's name: the archives' entry that holds it, and the file a run keeps
 * @property {string} repo - The GitHub repository that publishes it, as `owner/name`
 * @property {string} version - Its version, without a v
 * @property {string} pinsFile - The file of this repo that pins it, which the messages name
 * @property {Object<string, PinnedArchive>} archives - Its archives, by Node's platform and arch, as `linux-x64`
 */

/**
 * The SHA-256 of some bytes.
 *
 * @param {Uint8Array} bytes - The bytes
 * @returns {string} Their checksum, in hex
 */
function sha256Of(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The url of one of a release's archives.
 *
 * @param {PinnedRelease} release - The release
 * @param {string} file - The archive's file name
 * @returns {string} Its url on GitHub
 */
export function archiveUrl(release, file) {
  return `https://github.com/${release.repo}/releases/download/v${release.version}/${file}`;
}

/**
 * The archive a release has for a system.
 *
 * @param {PinnedRelease} release - The release
 * @param {string} platform - Node's name of the system, as `process.platform`
 * @param {string} arch - Node's name of the processor, as `process.arch`
 * @returns {PinnedArchive} The archive
 * @throws {Error} When the release names no archive for the system
 */
export function archiveFor(release, platform, arch) {
  const key = `${platform}-${arch}`;
  if (!Object.hasOwn(release.archives, key)) {
    throw new Error(
      `${release.program} ${release.version} has no archive for ${key} among those crypto-price-fetchers' ${release.pinsFile} pins (${Object.keys(release.archives).join(", ")}).`,
    );
  }
  return release.archives[key];
}

/**
 * Downloads one archive of a release and checks its SHA-256.
 *
 * @param {PinnedRelease} release - The release
 * @param {PinnedArchive} archive - The archive
 * @param {function(string, Object): Promise<Response>} fetch - Does the download
 * @param {number} limitMs - How long the download may take
 * @returns {Promise<Buffer>} The archive's bytes
 * @throws {Error} When the download fails or the SHA-256 differs
 */
export async function downloadArchive(release, archive, fetch, limitMs) {
  const url = archiveUrl(release, archive.file);
  const response = await answerWithinTries(url, fetch, limitMs);
  if (response.status !== 200) {
    throw new Error(`Could not download ${url}: status ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = sha256Of(bytes);
  if (sha256 !== archive.sha256) {
    throw new Error(
      `${archive.file} is not the archive crypto-price-fetchers pins: its SHA-256 is ${sha256}, not the ${archive.sha256} written in ${release.pinsFile}.`,
    );
  }
  return bytes;
}

/**
 * The answer to a download, tried again when a try has no answer within
 * the limit or its connection breaks, up to `DOWNLOAD_TRIES` tries.
 *
 * @param {string} url - The download's url
 * @param {function(string, Object): Promise<Response>} fetch - Does each try
 * @param {number} limitMs - How long each try may take
 * @returns {Promise<Response>} The answer, its body read
 * @throws {Error} When every try fails, naming the url and the last try's failure
 */
async function answerWithinTries(url, fetch, limitMs) {
  for (let tried = 1; ; tried += 1) {
    try {
      return await fetchWithinTimeLimit(
        url,
        {},
        { timeoutMs: limitMs, name: "GitHub", fetch },
      );
    } catch (error) {
      if (tried === DOWNLOAD_TRIES) {
        throw new Error(
          `Could not download ${url}, in ${DOWNLOAD_TRIES} tries: ${messageOf(error)}`,
          { cause: error },
        );
      }
    }
  }
}

/**
 * The text of a field of a tar header, up to its first zero byte.
 *
 * @param {Buffer} header - The header
 * @param {number} start - Where the field starts
 * @param {number} length - Its length
 * @returns {string} Its text
 */
function headerField(header, start, length) {
  const field = header.subarray(start, start + length);
  const end = field.indexOf(0);
  return field.toString("utf8", 0, end === -1 ? field.length : end);
}

/**
 * The bytes of the regular file of a name in a tar archive.
 *
 * @param {Buffer} tar - The archive, uncompressed
 * @param {string} name - The file's name in it
 * @returns {?Buffer} Its bytes, or null when the archive has no such file
 */
export function fileFromTar(tar, name) {
  let offset = 0;
  while (offset + TAR_BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK);
    if (header.every((byte) => byte === 0)) return null;
    const prefix = headerField(header, 345, 155);
    const entryName = headerField(header, 0, 100);
    const fullName = prefix === "" ? entryName : `${prefix}/${entryName}`;
    const size = Number.parseInt(headerField(header, 124, 12).trim(), 8);
    const type = headerField(header, 156, 1);
    const start = offset + TAR_BLOCK;
    if (fullName === name && (type === "0" || type === "")) {
      return Buffer.from(tar.subarray(start, start + size));
    }
    offset = start + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
  }
  return null;
}

/**
 * The program in an archive of a release, checked against the SHA-256
 * pinned for it.
 *
 * @param {PinnedRelease} release - The release
 * @param {Buffer} archiveBytes - The archive, compressed with gzip
 * @param {PinnedArchive} archive - The archive's pins
 * @returns {Buffer} The program
 * @throws {Error} When the archive holds no file of the program's name, or
 *   its SHA-256 differs, naming the one it has
 */
export function programFromArchive(release, archiveBytes, archive) {
  const program = fileFromTar(gunzipSync(archiveBytes), release.program);
  if (program === null) {
    throw new Error(`${archive.file} holds no file named ${release.program}.`);
  }
  const sha256 = sha256Of(program);
  if (sha256 !== archive.programSha256) {
    throw new Error(
      `The program in ${archive.file} is not the one crypto-price-fetchers pins: its SHA-256 is ${sha256}, not the ${archive.programSha256} written in ${release.pinsFile}.`,
    );
  }
  return program;
}

/**
 * Whether a kept program is the one pinned: a file whose SHA-256 is the
 * one written for it.
 *
 * @param {string} programPath - The program's path
 * @param {PinnedArchive} archive - The archive's pins
 * @returns {boolean} Whether it is
 */
function keptProgramMatches(programPath, archive) {
  return (
    fs.existsSync(programPath) &&
    sha256Of(fs.readFileSync(programPath)) === archive.programSha256
  );
}

/**
 * The path of a release's program for this system, downloaded, checked
 * and kept the first time it is asked for, and again whenever the kept
 * program's SHA-256 is not the one pinned.
 *
 * @param {Object} options - Where and how
 * @param {PinnedRelease} options.release - The release
 * @param {string} options.cacheTop - The folder that keeps each version's program
 * @param {string} options.platform - Node's name of the system
 * @param {string} options.arch - Node's name of the processor
 * @param {function(string, Object): Promise<Response>} options.fetch - Does a download
 * @param {number} options.limitMs - How long a download may take
 * @returns {Promise<string>} The program's path
 */
export async function installedProgram({
  release,
  cacheTop,
  platform,
  arch,
  fetch,
  limitMs,
}) {
  const folder = path.join(cacheTop, release.version, `${platform}-${arch}`);
  const programPath = path.join(folder, release.program);
  const archive = archiveFor(release, platform, arch);
  if (keptProgramMatches(programPath, archive)) return programPath;
  const bytes = await downloadArchive(release, archive, fetch, limitMs);
  const program = programFromArchive(release, bytes, archive);
  fs.mkdirSync(folder, { recursive: true });
  const partPath = `${programPath}.${process.pid}.part`;
  fs.writeFileSync(partPath, program, { mode: 0o755 });
  fs.renameSync(partPath, programPath);
  return programPath;
}

/**
 * Downloads every archive of a release and checks each SHA-256, and the
 * SHA-256 of the program in it.
 *
 * @param {Object} options - What and how
 * @param {PinnedRelease} options.release - The release
 * @param {function(string, Object): Promise<Response>} options.fetch - Does a download
 * @param {number} options.limitMs - How long a download may take
 * @returns {Promise<number>} The number of archives checked
 * @throws {Error} Naming, one to a line, each archive that failed
 */
export async function checkArchives({ release, fetch, limitMs }) {
  const archives = Object.values(release.archives);
  const problems = [];
  for (const archive of archives) {
    try {
      programFromArchive(
        release,
        await downloadArchive(release, archive, fetch, limitMs),
        archive,
      );
    } catch (error) {
      problems.push(messageOf(error));
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `${release.program} ${release.version}'s archives fail the check:\n${problems.join("\n")}`,
    );
  }
  return archives.length;
}

/**
 * Runs a release's program on the arguments given, or, asked to check,
 * checks every archive of the release, running nothing: the action of
 * both bins' command lines.
 *
 * @param {Object} options - What and how
 * @param {PinnedRelease} options.release - The release
 * @param {boolean} options.check - Whether to check every archive, running nothing
 * @param {string[]} options.args - The arguments the program runs with
 * @param {string} options.cacheTop - The folder that keeps each version's program
 * @param {string} options.platform - Node's name of the system
 * @param {string} options.arch - Node's name of the processor
 * @param {function(string, Object): Promise<Response>} options.fetch - Does a download
 * @param {number} options.limitMs - How long a download may take
 * @param {function(string, string[]): {status: ?number, error?: Error}} options.run - Runs the program on the arguments
 * @param {{write: function(string): void}} options.stdout - Takes what it prints
 * @param {{write: function(string): void}} options.stderr - Takes its messages
 * @returns {Promise<number>} The exit code: the program's when it ran, 0
 *   for a check that passed, 1 when the program could not be had or the
 *   check failed
 */
export async function runPinnedProgram({
  release,
  check,
  args,
  cacheTop,
  platform,
  arch,
  fetch,
  limitMs,
  run,
  stdout,
  stderr,
}) {
  try {
    if (check) {
      const count = await checkArchives({ release, fetch, limitMs });
      stdout.write(
        `${release.program} ${release.version}'s ${count} archives, and the program in each, match the SHA-256 crypto-price-fetchers pins.\n`,
      );
      return 0;
    }
    const programPath = await installedProgram({
      release,
      cacheTop,
      platform,
      arch,
      fetch,
      limitMs,
    });
    const result = run(programPath, args);
    if (result.error !== undefined && result.error !== null) {
      throw result.error;
    }
    return result.status ?? 1;
  } catch (error) {
    stderr.write(`${messageOf(error)}\n`);
    return 1;
  }
}
