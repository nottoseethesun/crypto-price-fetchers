# Glossary

The tools and terms that crypto-price-fetchers' docs and comments use
without introducing them: each is said once, here. A help, which a user
reads apart from the docs, introduces in a few words what its reader
needs. A part of this repo
of its own, such as crypto-price-filler, the key store or the build step,
is introduced in the doc that is its home, which
[The Parts](architecture.md#the-parts) lists.

## Table of Contents

- [Programs and Platforms](#programs-and-platforms)
- [Packages the Code Uses](#packages-the-code-uses)
- [Services the Tools Ask](#services-the-tools-ask)
- [Terms](#terms)

## Programs and Platforms

- **Node** (Node.js, NodeJS): an outside party's program that runs JavaScript outside a
  browser. Every tool here runs on it, on the two major versions
  [CI](engineering.md#ci-and-branch-protection) runs the gate on.
- **npm**: Node's package manager. It installs the packages
  `package.json` names, and runs the commands it names, each an npm
  target, as `npm run <target>`; `npm run check` is the gate.
  The field `engines` of a `package.json` names the versions of Node its
  package runs on.
  `package-lock.json`, the lockfile, records the exact version of each
  package npm installed. A **workspace** is a package in a folder of a
  repo that the top `package.json` names under `workspaces`: npm installs
  its packages with the top package's, from the top lockfile. **npx**, npm's command that runs a package's
  program and may download it first, is never used here.
  **npm audit**: npm's check of the installed packages against the
  known vulnerabilities the **npm registry**, the service npm installs
  packages from, lists. A package's **install script** is a script npm
  runs as it installs the package: its `preinstall`, `install` or
  `postinstall` ([npm 12](engineering.md#npm-12) says which npm 12 runs).
- **nvm**: an outside party's program that installs versions of Node for
  one user, in a folder of the user's home, and keeps each one it
  downloads.
- **gh**: GitHub's command-line program, which opens a pull request,
  waits for its checks, merges it, and lists a branch's workflow runs.
- **git**: an outside party's version-control program. A commit records a
  change, a branch is a line of commits, and a push sends commits to
  GitHub. A hook is a point at which git runs a script, such as before a
  commit. A **tag** is a name given to one commit, such as a version's
  number.
- **GitHub**: the website that hosts the repo. A pull request asks to
  merge a branch into the main branch, `main`. **GitHub Actions** runs the
  repo's workflows, the files in `.github/workflows/`; CI is the one that
  runs the gate. A job may run in an **environment**, a name the repo's
  settings on GitHub define, which a service such as npm can require of a
  job before it trusts it. **GitHub Pages** serves the files a repo's workflow
  uploads as a website, the repo's site. A **release** is GitHub's page
  for a tag, with its notes and files, and publishing one can start a
  workflow. An **action** is code a workflow's step runs, named by its
  repository and a ref, a tag or a commit; a repo may define its own, in
  an `action.yml` file.
- **Publishing to npm**: putting a version of a package on the npm
  registry, for others to install. **Staged publishing** puts the version
  there unseen, until one of the package's maintainers approves it with a
  second factor ([Terms](#terms)). **Trusted publishing** lets a GitHub
  Actions workflow publish or stage a version with a short-lived token
  GitHub gives the run, in place of a token stored with the repo: npm
  takes it because the package's settings on npm trust that workflow.
  **Provenance** is npm's signed, public record of the repository, the
  workflow and the commit a version was built from.
- **Google Sheets**: Google's spreadsheet app. **Apps Script**: Google's
  platform for scripts that run inside its apps. A spreadsheet's Apps
  Script project holds its scripts, and runs every script file of it in
  one global scope, as if the files were one. A **Sheets script** is a
  file of Apps Script in this repo, ending in `.gs`. A **trigger** is a setting of an Apps Script project that
  runs one of its functions by itself, as the spreadsheet opens or at set
  times.
- **Homebrew**: a package manager of macOS and Linux. **apt**: the package
  manager of Debian and Ubuntu.
- **LTS** (long-term support): Node's name for the even-numbered major
  versions it keeps fixing longest, which a project is meant to run on.
- **A shell**: the program that reads the commands typed in a terminal.
  **bash** is the one most Linux computers come with; **zsh** is macOS's
  default, which other computers may lack.
- **curl**: an outside party's program that fetches an address.
- **actionlint**: rhysd's program that checks GitHub Actions' workflow
  files, published as one archive for each system. The lint runs its
  official release, never an npm package that wraps it
  ([run-actionlint.js](engineering.md#run-actionlintjs)).
- **LXD**: the manager of system containers on Linux made by Canonical,
  the company that publishes Ubuntu, a distribution of Linux. A
  container runs a whole Linux, launched from an image such as Ubuntu's,
  apart from the computer that runs it; `lxc` is LXD's command line, and
  `lxd init` sets LXD up.
- **zizmor**: zizmorcore's program that checks GitHub Actions' workflows,
  and the actions a repo defines, for security problems, each with a
  severity: informational, low, medium or high. It reports by persona: by
  default its regular one, which holds back the findings of its stricter
  pedantic persona and counts them as suppressed. It is published as one
  archive for each system, and the lint runs its official release, never
  a package that wraps it ([run-zizmor.js](engineering.md#run-zizmorjs)).
- **tolkien-language-and-speech-tools**: the owner's repo of tools for
  the languages J. R. R. Tolkien invented for his stories. They look a
  word up in **Eldamo**, Paul Strack's lexicon of those languages, speak
  a text with a neural voice, a model trained on recordings of a person,
  and build a web page that plays the reading. It is no dependency of
  this repo: the caption of the README's banner was put into **Sindarin**,
  the daily speech of the Elves of those stories, with it
  ([The Listening Page](engineering.md#the-listening-page)).

## Packages the Code Uses

Each is an outside party's npm package.

- **commander**: parses command lines; each command line here in
  JavaScript is declared with it, so the options its help lists come from the declaration the
  program parses.
- **Ajv**, of the ajv-validator project: checks JSON against a JSON
  Schema ([Terms](#terms)).
- **ethers**, of the ethers project: a library for EVM chains. Here the
  modules of its version 5, **@ethersproject/address** and
  **@ethersproject/bytes**, check an EVM address and an EVM transaction
  hash, and write an address in EIP-55's case ([Terms](#terms)). **@solana/addresses** and
  **@solana/keys**, of the Solana Kit project: libraries for SVM chains.
  Here they check an SVM address and an SVM transaction signature.
- **esbuild**: compiles TypeScript and JavaScript into one file. **zod**:
  checks data against a schema. **lodash**: helper functions.
- **ESLint**: checks JavaScript against rules. **Prettier**: formats
  code. **markdownlint**: checks the form of Markdown files. **knip**:
  finds files nothing uses. **secretlint**: looks for keys and credentials in
  files. **husky**: runs scripts at git's hooks.
- **vitest**: a test runner, which crypto-price-filler's tests run on.
  The other tests run on Node's own test runner, `node --test`.
- **temporal-polyfill**, of the FullCalendar project: Temporal,
  JavaScript's standard api for dates and times in a time zone, which
  Node 26 builds in and Node 24 lacks; it gives the one Node builds in
  where Node has it. Here it gives the start of a day in a time zone.
- **jsdom**: a web page held in memory, as a browser holds one, with the
  page's own scripts run. The tests run the Sheets script's Settings
  dialog in it.

## Services the Tools Ask

- **MEXC**: a centralized exchange, a company that runs markets in which
  people trade coins, and publishes each market's candles.
- **CoinGecko** and **CoinPaprika**: services that gather the prices of
  many exchanges.
- **Moralis**, **GeckoTerminal**, **DexTools** and **DEX Screener**:
  services that price a token from the pools of decentralized exchanges.
- **x1.ninja**: a service that prices tokens on X1 from its pools.

## Terms

- **Api key**: the secret a service gives its customer, sent with each
  request. No character of one is ever shown.
- **JSON Schema**: a standard description, in JSON, of the keys a JSON
  file may hold and the kind of value each takes.
- **XDG Base Directory Specification**: freedesktop.org's standard of the
  folders in a user's home that keep programs' files, which most
  command-line tools on Linux and macOS follow: settings in the folder the
  variable `XDG_CONFIG_HOME` names, or in `~/.config` when it names
  none.
- **Http status**: the number that opens a service's answer to a web
  request and says how the request went: 200 when it went well, 429 when
  the service refuses it as one too many, and 500 or above when the
  service failed.
- **ANSI escape**: a short run of characters, opened by the escape
  character, that a terminal takes as an order, such as to color the text
  after it, rather than show it; a file or a pipe keeps it as text
  ([Colors](engineering.md#colors)).
- **Candle**: one market's trades over one period, such as a minute, an
  hour or a day, summed up from its open time: the first price (open), the
  highest (high), the lowest (low), the last (close), and how much traded
  (volume).
- **Canonical form** of an address: the one form in which every part here
  holds, compares, logs and writes it, whatever form it was read in: an
  EVM address in EIP-55's case, an SVM address as written
  ([Addresses](architecture.md#addresses)).
- **UTC** (Coordinated Universal Time): the world's time standard, which
  keeps no daylight saving; a
  **UTC day** is a day as UTC counts it.
- **Decentralized exchange**: a set of contracts on a blockchain in which
  people swap one token for another, from its **pools**: each pool holds
  two tokens that people swap for each other, and has its own price.
- **SHA-256**: a function that gives a fingerprint of a file's contents,
  64 hexadecimal digits long, which any change to the file changes.
- **Second factor**, of two-factor authentication (2FA): a proof, besides
  the password, that a service asks for at a login or before an action it
  guards, such as npm's approval of a staged version: a code from an app,
  or a touch of a security key.
- **Semantic versioning**: numbering a package's versions with three
  numbers, such as 2.1.0, of which the first rises for a change that
  breaks what uses the package, the second for something new, and the
  third for a fix.
- **PulseChain**: a blockchain built from Ethereum's code, which runs
  Ethereum's virtual machine, an **EVM** chain. **X1**: a blockchain
  built from Solana's code, which runs Solana's virtual machine, an
  **SVM** chain, as Solana does.
- **EVM style** and **SVM style**: the two ways a chain writes its
  addresses and transaction hashes. An EVM chain writes an address as `0x`
  and 40 hex digits, and a transaction hash as `0x` and 64. An SVM chain
  writes an address as **base58**, text of the 58 letters and digits that
  leave out 0, O, I and l, which decodes to 32 bytes, and names a
  transaction by its first signature, base58 text that decodes to 64
  bytes. Hex means the same in either letter case; base58 does not, since
  `a` and `A` are different characters.
- **EIP-55**: the form of an EVM chain's address in which the mix of
  capital and small letters is a checksum of it.
- **LP Ranger**: the owner's bot that manages his liquidity positions on
  **9mm**, a decentralized exchange on PulseChain; its rules are the
  coding standards of his projects.
- **Summ**: the crypto tax calculator the owner keeps his books in.
- **Ranked Price Services**, or the **Ranked Services**: the price services
  `getTokenCurrentPrice` and `getTokenCurrentFDV` ask, one at a time, in the
  order of priority for current values. As shipped, the order is DexTools,
  DEX Screener, CoinGecko, Moralis, then CoinPaprika; the repo's key manager
  changes it.
- **Reference price**: the price per unit of a row's token that a row of a
  csv file for Summ may carry, in the columns `Reference Price Per Unit`
  and `Reference Price Currency`.
- **PBKDF2**: a function that makes an encryption key from a password.
  **AES-256-GCM**: the encryption the key store keeps each api key in.
