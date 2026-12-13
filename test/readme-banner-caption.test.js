/**
 * Tests that hold the README's banner, and the listening page its link
 * opens, to the files of the banner's caption in
 * `assets/readme-banner-caption/`. The caption beneath the picture, in
 * English and then in Sindarin, an Elvish language of J. R. R. Tolkien's,
 * is the picture's alt text, so that a reader who cannot see the picture
 * is told what one who can is told, and is the sentences of
 * `caption.gloss.json`. The link beneath it, in the words of the page's
 * heading, opens the repo's site on GitHub Pages. That site, the two
 * files of `pages-site/`, shows the same caption and plays the reading it
 * keeps. And the record of the caption's words covers its sentences.
 * @module test/readme-banner-caption.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** The folder of the caption's files, from the repo's top folder. */
const CAPTION_FOLDER = "assets/readme-banner-caption";

/** The folder of the site's files, from the repo's top folder. */
const SITE_FOLDER = "pages-site";

/** The key of the caption's language in its gloss. */
const LANGUAGE = "sindarin";

/** The tag the page marks text in that language with. */
const LANGUAGE_TAG = "sjn";

/** The address GitHub Pages serves this repo's site at. */
const PAGES_SITE = "https://nottoseethesun.github.io/crypto-price-fetchers/";

/** The README's picture: its file, after its alt text, and its title. */
const PICTURE = /\]\((\.\/assets\/images\/[\w.-]+\.jpeg) "[^"]*"\)/;

/** A word of a sentence, with the apostrophe that marks a lost g in Sindarin. */
const WORD = /['’]?\p{L}+/gu;

/** What stands in round brackets: a figure kept as the picture writes it. */
const IN_BRACKETS = /\([^()]*\)/g;

/** Each character HTML reads as markup, with how a page writes it as text. */
const AS_HTML_TEXT = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
});

/**
 * A file of the repo, by its whole path.
 *
 * @param {...string} parts - The file, from the repo's top folder
 * @returns {string} Its path
 */
function inRepo(...parts) {
  return path.join(REPO_TOP, ...parts);
}

/**
 * A file of the caption, read as JSON.
 *
 * @param {string} name - The file's name
 * @returns {object} What the file holds
 */
function captionFile(name) {
  return JSON.parse(fs.readFileSync(inRepo(CAPTION_FOLDER, name), "utf8"));
}

/**
 * The caption, as its gloss gives it: the sentences in Sindarin, and the
 * English each renders, each joined by one space.
 *
 * @returns {{text: string, english: string}} The caption
 */
function caption() {
  const { sentences } = captionFile("caption.gloss.json");
  return {
    text: sentences.map((sentence) => sentence[LANGUAGE]).join(" "),
    english: sentences.map((sentence) => sentence.english).join(" "),
  };
}

/**
 * The README, with each run of white space as one space, so that a
 * paragraph reads the same however its lines are broken.
 *
 * @returns {string} The README's text
 */
function readme() {
  return fs.readFileSync(inRepo("README.md"), "utf8").replace(/\s+/g, " ");
}

/**
 * A text as a page writes it: the characters HTML reads as markup, as
 * text.
 *
 * @param {string} text - The text
 * @returns {string} The text, for HTML
 */
function asHtmlText(text) {
  return text.replace(/[&<>"']/g, (character) => AS_HTML_TEXT[character]);
}

/**
 * The words of a list, in lower case, each once, in alphabetical order.
 *
 * @param {string[]} words - The words
 * @returns {string[]} The different words
 */
function differentWords(words) {
  return [...new Set(words.map((word) => word.toLowerCase()))].sort();
}

describe("the README's banner", () => {
  it("shows a JPEG picture the repo keeps in assets/images/", () => {
    const picture = PICTURE.exec(readme());
    assert.notEqual(picture, null, "the README has a picture with a title");
    const bytes = fs.readFileSync(inRepo(picture[1]));
    assert.equal(bytes.subarray(0, 3).toString("hex"), "ffd8ff");
  });

  it("gives the picture, as its alt text, the caption of the caption's files: the English, the words that introduce the Sindarin, and the Sindarin", () => {
    const { text, english } = caption();
    const { lead } = captionFile("caption.page.json");
    assert.equal(readme().includes(`![${english} ${lead} ${text}](`), true);
  });

  it("gives the same caption beneath the picture, in two paragraphs in italics, then a link, in the words of the page's heading, that opens the repo's site on GitHub Pages", () => {
    const { text, english } = caption();
    const { lead, heading } = captionFile("caption.page.json");
    assert.equal(
      readme().includes(
        `) *${english}* *${lead} ${text}* [${heading}](${PAGES_SITE}) `,
      ),
      true,
    );
  });
});

describe("the repo's site, in pages-site/", () => {
  it("shows the caption of the caption's files under the link's words, its Sindarin marked as Sindarin", () => {
    const { text, english } = caption();
    const { lead, heading } = captionFile("caption.page.json");
    const page = fs.readFileSync(inRepo(SITE_FOLDER, "index.html"), "utf8");
    for (const shown of [
      `<h1>${asHtmlText(heading)}</h1>`,
      `<p>${asHtmlText(lead)}</p>`,
      ` lang="${LANGUAGE_TAG}">${asHtmlText(text)}</p>`,
      `<p>${asHtmlText(english)}</p>`,
    ])
      assert.equal(page.includes(shown), true, `it has ${shown}`);
  });

  it("plays the reading it keeps, an MP3 file under the name the page file gives it, and holds no other file", () => {
    const { audio } = captionFile("caption.page.json");
    const page = fs.readFileSync(inRepo(SITE_FOLDER, "index.html"), "utf8");
    assert.equal(page.includes(` src="${audio}"`), true);
    assert.deepEqual(fs.readdirSync(inRepo(SITE_FOLDER)).sort(), [
      "index.html",
      audio,
    ]);
    const reading = fs.readFileSync(inRepo(SITE_FOLDER, audio));
    assert.equal(reading.subarray(0, 3).toString("latin1"), "ID3");
    assert.ok(reading.length > 100_000, "the audio file holds a reading");
  });
});

describe("the caption's files", () => {
  /**
   * The caption's sentences in Sindarin, without what stands in round
   * brackets, which the reading leaves out.
   *
   * @returns {string} The sentences, joined by one space
   */
  function spoken() {
    return captionFile("caption.gloss.json")
      .sentences.map((sentence) => sentence[LANGUAGE].replace(IN_BRACKETS, ""))
      .join(" ");
  }

  it("give each sentence a literal reading in English", () => {
    for (const sentence of captionFile("caption.gloss.json").sentences)
      assert.ok(sentence.literal.length > 0, sentence[LANGUAGE]);
  });

  it("record each word of the sentences, outside their brackets, with its dictionary form and its meaning, and no other word", () => {
    const { words } = captionFile("caption.words.json");
    assert.deepEqual(
      differentWords(words.map((word) => word.form)),
      differentWords(spoken().match(WORD)),
    );
    for (const word of words) {
      assert.equal(typeof word.entry, "string", word.form);
      assert.ok(word.meaning.length > 0, word.form);
    }
  });

  it("give the sounds of names alone that the sentences have, outside their brackets", () => {
    const words = differentWords(spoken().match(WORD));
    for (const name of Object.keys(captionFile("caption.names.json")))
      assert.equal(words.includes(name), true, `${name} is in a sentence`);
  });
});
