/**
 * The release of actionlint that `run-actionlint` runs, with the SHA-256
 * of each archive it may download and of the program in each.
 * @module actionlint/release
 *
 * What: actionlint, rhysd's checker of GitHub Actions workflow files,
 * publishes each release on GitHub as one archive per system, each holding
 * the program, built for that system. npm audit does not cover it, since
 * it is not installed from npm, so this names one release and the SHA-256
 * of each archive the owner's systems and CI's need, as the release's own
 * checksums file lists them, and the SHA-256 of the program each holds.
 * `run-actionlint` checks each download against them before it runs
 * anything from it, and checks the program it keeps against its own each
 * time it runs it, so a kept program changed since it was checked is
 * downloaded again (`lib/pinned-release.js`). `npm run audit:actionlint`
 * checks every archive and the program in it.
 *
 * A new release is taken by writing its version, in `version` and in the
 * four archives' file names, and the four checksums
 * from its `actionlint_<version>_checksums.txt`; `run-actionlint --check`
 * then names, for each archive whose program's checksum is not yet
 * written here, the checksum the program has.
 */

/** @type {import('../lib/pinned-release.js').PinnedRelease} The release `run-actionlint` runs. */
export const ACTIONLINT = Object.freeze({
  program: "actionlint",
  repo: "rhysd/actionlint",
  pinsFile: "actionlint/release.js",
  version: "1.7.12",
  archives: Object.freeze({
    "linux-x64": Object.freeze({
      file: "actionlint_1.7.12_linux_amd64.tar.gz",
      sha256:
        "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8",
      programSha256:
        "c872d6db8c6bf83a8eaa704fc93999f027d55dffbc63b8a6abdccb47df5f4cd4",
    }),
    "linux-arm64": Object.freeze({
      file: "actionlint_1.7.12_linux_arm64.tar.gz",
      sha256:
        "325e971b6ba9bfa504672e29be93c24981eeb1c07576d730e9f7c8805afff0c6",
      programSha256:
        "ac0323433c2853ec3fb978c611430c5b3dc5d43c58d1a1ec031b00ab572beb60",
    }),
    "darwin-x64": Object.freeze({
      file: "actionlint_1.7.12_darwin_amd64.tar.gz",
      sha256:
        "5b44c3bc2255115c9b69e30efc0fecdf498fdb63c5d58e17084fd5f16324c644",
      programSha256:
        "d1f7cee75ae2873609bd9567b4600bebc5315a5e733e73202987a44fafdd53b2",
    }),
    "darwin-arm64": Object.freeze({
      file: "actionlint_1.7.12_darwin_arm64.tar.gz",
      sha256:
        "aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f",
      programSha256:
        "8db11704dc296f096216db4db65d86cd7f0ebfdf4c38453a1da276b137b88388",
    }),
  }),
});
