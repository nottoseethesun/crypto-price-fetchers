/**
 * A preload, for `node --import`, that makes a program a test starts take
 * its stderr, a pipe, for a terminal, so the program prints its warnings
 * in their colors, as at the owner's terminal (`printWarning`,
 * `lib/terminal-colors.js`).
 * @module tests/helpers/stand-in-terminal-preload
 *
 * `printWarning` colors a line only for a stream whose `isTTY` is true,
 * which Node sets on `process.stderr` at a terminal and leaves unset on a
 * pipe, as a test's child process has.
 */

/*-
 *  TEST-ONLY global swap: the fillers print their warnings to
 *  process.stderr, and offer no seam for it. This file runs only in a
 *  child process a test starts for one run of a filler, so the swap is
 *  never seen outside that process, and it ends with the process.
 */
process.stderr.isTTY = true;
