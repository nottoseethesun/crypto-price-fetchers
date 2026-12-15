# Migration to the Current-Price Functions

`migrate-to-current-price-functions.gs`, in this folder, renames, in every formula
of a spreadsheet, each call of `dexToolsGetTokenPrice` to
`getTokenCurrentPrice`, and each call of `dexToolsGetTokenFDV` to
`getTokenCurrentFDV`. The arguments stay as they are: the new functions
take the same ones, and ask the price services in the order of priority for
current values
([A Price Now From the Ranked Services](../../crypto-price-fetchers/README.md#a-price-now-from-the-ranked-services-gettokencurrentprice-and-gettokencurrentfdv)).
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
([Building the File Again](../../crypto-price-fetchers/README.md#building-the-file-again)).

## Running It

[Install in Google Sheets](../../crypto-price-fetchers/README.md#install-in-google-sheets),
in the README of `crypto-price-fetchers/`, step 10, gives the steps: paste the file into a script file of its own in
the spreadsheet's project, run `previewCurrentPriceMigration`, which
writes nothing, then `migrateToCurrentPriceFunctions`; about a minute later, the
preview again, and the migration once more when it still counts a
formula, since a first run in Sheets has missed a cell. Deleting the file
afterwards is optional.

The file's names are its own, so it can stay beside `crypto-price-fetchers`
in the project; `test/migrate-to-current-price-functions.test.js`
loads the two together.

## What It Changes

- A call is either function's name, in any letter case, followed by `(`,
  that is not the end of a longer name: `myDexToolsGetTokenPrice(` stays as
  it is, and so does text between double quotes in a formula.
- It reads the formulas of every tab, and writes back only those that
  change; no other cell is written.
- Each changed cell runs again, and asks the services anew, so for a while
  some cells may show a busy message, which the menu's Clean up errors
  runs again.

## Going Back

The old functions still work, so a cell may call either. To undo the
migration, restore the spreadsheet's version from before it, in its version
history.
