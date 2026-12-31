/**
 * The colors the command lines print in, named as LP Ranger names them.
 * @module lib/terminal-colors
 *
 * What: `printWarning` prints a warning, each of its lines in LP Ranger's
 * colors of a warning, bold Black on Road Sign Yellow, when it goes to a
 * terminal, and as it is when it goes to a file or a pipe, where the
 * colors' codes would be text: the one way a program prints a warning, by
 * the owner's rule of 2026-12-29, so none shows plain at a terminal.
 * `warningText` gives one line so.
 *
 * How: a terminal takes a color as the decimal red, green and blue of an
 * ANSI escape, and reads no CSS, so each color is a constant named for it,
 * with its name and its hex code in the comment beside it, and each escape
 * is built from those names, never written with a raw code: LP Ranger's
 * rule for colors in code ([Colors](../docs/engineering.md#colors)). Each
 * color is written once, so it is changed in one place. Each line of a
 * warning gets its own escapes, ended before its newline, since a terminal
 * that scrolls while a background color is set can fill the whole new
 * line with it; an empty line gets none.
 *
 * Fit: the colors and the style of the warning are a second copy of LP
 * Ranger's, from `src/bot/rpc-endpoints-exhausted.js` at its release
 * 1.0.1, which prints the one warning its operator must not scroll past
 * in them. LP Ranger is no dependency of this repo, so the copy is here
 * until a project this repo and LP Ranger both install holds it
 * ([Share LP Ranger's Code Through a Project of Its Own](../docs/roadmap/nice-to-haves/project_share_lp_ranger_code.md)).
 * crypto-price-filler, the Summ price filler and the runner's command
 * line print their warnings with `printWarning`, and a test refuses
 * `console.warn` in the repo's JavaScript, which would print one plain.
 * The package exports it as `crypto-price-fetchers/lib/terminal-colors`
 * for the projects that install this repo.
 */

/** Black (#000000), CSS's named color `black`. */
const BLACK = "0;0;0";

/** Road Sign Yellow (#FFCC00), the ground of LP Ranger's warning. */
const ROAD_SIGN_YELLOW = "255;204;0";

/** ANSI's code of bold text. */
const BOLD = "1";

/** ANSI's code of a foreground color given as red, green and blue. */
const FOREGROUND = "38;2";

/** ANSI's code of a background color given as red, green and blue. */
const BACKGROUND = "48;2";

/** Bold Black on Road Sign Yellow: LP Ranger's warning. */
const WARNING = `\x1b[${BOLD};${FOREGROUND};${BLACK};${BACKGROUND};${ROAD_SIGN_YELLOW}m`;

/** ANSI's escape that ends every color and style. */
const RESET = "\x1b[0m";

/**
 * A line of a warning, in LP Ranger's colors of a warning when it goes to
 * a terminal.
 *
 * @param {string} text - The line, without its newline
 * @param {{isTTY?: boolean}} stream - Where it goes, such as
 *   `process.stderr`, whose `isTTY` is true for a terminal
 * @returns {string} The line, in the colors for a terminal, else as it is
 */
export function warningText(text, stream) {
  return stream.isTTY === true ? `${WARNING}${text}${RESET}` : text;
}

/**
 * Prints a warning, each of its lines in LP Ranger's colors of a warning
 * when it goes to a terminal.
 *
 * @param {string} text - The warning; each newline in it starts a line of
 *   its own, and an empty line is printed without color
 * @param {{write: function(string): *, isTTY?: boolean}} [stream] - Where
 *   it goes; `process.stderr` by default
 * @returns {void}
 */
export function printWarning(text, stream = process.stderr) {
  for (const line of text.split("\n"))
    stream.write(`${line === "" ? "" : warningText(line, stream)}\n`);
}
