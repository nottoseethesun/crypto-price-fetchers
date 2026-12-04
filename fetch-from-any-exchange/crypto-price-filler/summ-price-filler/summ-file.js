/**
 * Reads a csv file for Summ's import into rows keyed as the Summ CSV
 * writer keys them, each with its line in the file.
 * @module summ-price-filler/summ-file
 *
 * What: the owner's files for Summ have a header of Summ's sixteen
 * columns, in the order of his template, then one line for each row.
 * `readSummFile` gives the header as the file writes it, and each row as
 * an object keyed by the writer's keys (`timestamp`, `referencePrice`,
 * `contractAddress` and the rest; `summ-csv/columns.js`), each cell as
 * the text the file holds, an empty cell as empty text, with the number
 * of the line the row ends on, the header's being line 1, so a report
 * names a row as the owner finds it in the file.
 *
 * How: the header is the file's first line, read as the writer reads a
 * template's (`readTemplateHeader`, which drops a byte-order mark), and
 * its columns are found with the writer's `columnKeysOf`, which refuses a
 * header that is not Summ's. The rows are read with csv-parse, which
 * takes a cell in quotes with a comma or a line break in it, and refuses
 * a row whose cells are more or fewer than the header's, naming its line.
 * An empty line is passed over.
 *
 * Fit: the command line (`command-line.js`) reads its `--input` with it,
 * and writes the rows again through the writer, with that file as the
 * template, so the file it writes keeps the header exactly.
 */

import fs from "fs";
import { parse as csvParse } from "csv-parse/sync";
import { columnKeysOf } from "../../../summ-csv/columns.js";
import { readTemplateHeader } from "../../../summ-csv/index.js";

/**
 * A row of a file for Summ.
 *
 * @typedef {Object} SummFileRow
 * @property {number} line - The number of the line the row ends on, the header's being 1
 * @property {Object<string, string>} row - Its cells, by the Summ CSV writer's keys
 */

/**
 * Reads a csv file for Summ's import.
 *
 * @param {string} file - The file
 * @returns {{header: string, rows: SummFileRow[]}} Its header, as the file writes it, and its rows
 * @throws {Error} When the file cannot be read, its header is not Summ's, a row's cells are more or fewer than the header's, or it holds no row
 */
export function readSummFile(file) {
  const header = readTemplateHeader(file);
  const keys = columnKeysOf(header);
  let records;
  try {
    records = csvParse(fs.readFileSync(file, "utf8"), {
      bom: true,
      info: true,
      skip_empty_lines: true,
    });
  } catch (error) {
    throw new Error(`${file} cannot be read as a csv file: ${error.message}`, {
      cause: error,
    });
  }
  const rows = records.slice(1).map(({ info, record }) => ({
    line: info.lines,
    row: Object.fromEntries(keys.map((key, at) => [key, record[at]])),
  }));
  if (rows.length === 0)
    throw new Error(`${file} holds no row below its header`);
  return { header, rows };
}
