# Migration to the Ranked Functions

`migrate-to-ranked-functions.gs`, in this folder, renames, in every formula
of a spreadsheet, each call of `dexToolsGetTokenPrice` to
`getTokenCurrentPrice`, and each call of `dexToolsGetTokenFDV` to
`getTokenCurrentFDV`. The arguments stay as they are: the new functions
take the same ones, and ask the price services in the order of priority for
current values
([A Price Now From the Ranked Services](../../README.md#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)).
It runs once, from the spreadsheet's project in Apps Script, and is no part
of the file the build step gives.

## Contents

- [Before You Run It](#before-you-run-it)
- [Running It](#running-it)
- [What It Changes](#what-it-changes)
- [Going Back](#going-back)

## Before You Run It

The spreadsheet's project must hold a file the build gave with
`getTokenCurrentPrice` and `getTokenCurrentFDV` in it
([Building the File Again](../../README.md#building-the-file-again)).

The new functions check a token's address, which the old ones did not: an
EVM address written in mixed case must have EIP-55's checksum, or the cell
shows `Unknown token "…"`. An address written all in one case always
passes.

## Running It

The README's [Install in Google Sheets](../../README.md#4-install-in-google-sheets),
step 11, gives the steps: paste the file into a script file of its own in
the spreadsheet's project, run `previewRankedFunctionMigration`, which
writes nothing, then `migrateToRankedFunctions`. Deleting the file
afterwards is optional.

The file's names are its own, so it can stay beside `crypto-price-fetchers`
in the project; `test/migrate-to-ranked-functions.test.js`
loads the two together.

## What It Changes

- A call is either function's name, in any letter case, followed by `(`,
  that is not the end of a longer name: `myDexToolsGetTokenPrice(` stays as
  it is, and so does text between double quotes in a formula.
- It reads the formulas of every tab, and writes back only those that
  change; no other cell is written.
- Each changed cell runs again, and asks the services anew, so for a while
  some cells may show a busy message, which the menu's Retry busy cells by
  itself runs again.

## Going Back

The old functions still work, so a cell may call either. To undo the
migration, restore the spreadsheet's version from before it, in its version
history.
