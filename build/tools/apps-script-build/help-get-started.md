# The How To Get Started page of the Crypto Price Fetchers menu

This file holds the page that the How To Get Started item of the Crypto
Price Fetchers menu shows, and that the script shows by itself the first
time the spreadsheet opens with it. `help-page.js`, beside this file, turns
the section between the two markers below into the page.

<!-- HELP START -->
## How to get started

Do these once for this spreadsheet.

### 1. Approve what the script may do

Normally Google asks you to approve what the script may do as this page
first opens, with no other item of the menu to choose. Approve it.

If Google has not asked, choose Crypto Price Fetchers > Refresh, and it
will. Refresh then says at the bottom right what it did; if it says
nothing, choose Refresh again.

Until you approve, the items of the menu do not work. One line of what
Google lists says the script may run when you are not present: Retry busy
cells by itself needs that, to run cells again on its timer.

### 2. Know that busy cells run again by themselves

Once Refresh has run, Retry busy cells by itself is
on: every 5 minutes, each cell that shows a busy message or `#ERROR!` runs
again, and one that shows the daily quota's message once the hour in which
no cell sends a request is over; the timer runs no cell during that hour. The item in the menu says whether it is on: "Retry busy cells by
itself is 🟢 ON (turn off)" or "Retry busy cells by itself is 🔴 OFF (turn on)".
Choose the item to change it.

### 3. Read the User Manual

Choose Crypto Price Fetchers > User Manual for what each function gives
and what each item of the menu does. Help answers common questions.
<!-- HELP END -->
