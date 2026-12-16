/**
 * The files of a user's that a clone of crypto-price-fetchers kept in its
 * own folders, before its programs read them from the folder of the
 * user's own files.
 * @module util/migration/clone-files
 *
 * What: `CLONE_FILES` names each by its path from the repo's top folder,
 * which is its path in the folder of the user's own files too
 * (`lib/own-folder.js`): the key store's settings and keys, and each
 * tool's `config.json`, beside its `config-example.json` in the repo.
 *
 * Fit: each start file in `bin/end-user/` stops while the clone holds one
 * of them, `bin/migrate-to-config-under-home-dir.js` moves them
 * (`files-left-in-clone.js`), and the tests hide them from the programs
 * they start (`clone-files-hidden.js`).
 */

/** The files, each by its path from the repo's top folder. */
export const CLONE_FILES = Object.freeze([
  "config.json",
  "api-keys.json",
  "crypto-price-fetchers/config.json",
  "fetch-from-any-exchange/config.json",
  "fetch-from-any-exchange/crypto-price-filler/config.json",
  "fetch-from-any-exchange/crypto-price-filler/summ-price-filler/config.json",
]);
