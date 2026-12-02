/**
 * Whether a text is an http or https url, as a command line takes the
 * address of a service it asks, such as a chain's rpc endpoint.
 * @module lib/http-url
 *
 * Fit: the package exports it as `crypto-price-fetchers/lib/http-url` for
 * the projects that install this repo.
 */

/**
 * Whether a text is an http or https url.
 *
 * @param {*} text - The text
 * @returns {boolean} Whether it is a url whose scheme is http or https
 */
export function isHttpUrl(text) {
  return (
    typeof text === "string" &&
    URL.canParse(text) &&
    /^https?:$/.test(new URL(text).protocol)
  );
}
