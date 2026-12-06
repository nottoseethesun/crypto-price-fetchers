# The Help page of the Crypto Price Fetchers menu

This file holds the page that the Help item of the Crypto Price Fetchers
menu shows, in the file that the build step of this repo,
`npm run build apps-script`, gives. `help-page.js`, beside this file, turns
the section between the two markers below into the page. The menu's User
Manual item shows the other page, made from the help sections of the
scripts' headers.

<!-- HELP START -->
## Help

Read the User Manual first: choose Crypto Price Fetchers > User Manual. It
says what each function gives, what each of its messages means, and what
each item of the menu does. The questions below are the ones it leaves.

## Questions and answers

### A cell shows `⌛ Busy: Clean up errors`. What do I do?

Choose Crypto Price Fetchers > Clean up errors, which runs the cell
again. The cell got no price this time: other cells kept the script busy,
a service refused the request as one too many, or a request got no answer
in time, or, for a past price, failed with a server error. Retry busy cells by itself is off, so the cell does not run again
by itself.

### Can the busy cells run again by themselves?

Yes, once you have approved what the script may do (see How To Get
Started). The menu then shows "Retry busy cells by itself is 🟢 ON (turn
off)": every 5 minutes, each cell that shows a busy message or `#ERROR!`
runs again, with no one choosing anything. A cell that shows the daily
quota's message runs again once the quota's hour is over. Choose the item
to turn the timer off; it then reads "Retry busy cells by itself is 🔴 OFF
(turn on)".

### A cell shows `⌛ Busy: retrying by itself`. What do I do?

Nothing: the timer runs the cell again within 5 minutes, save in the hour
after Apps Script refuses a request for its daily quota, when it runs no
cell. To run the cell sooner, choose Clean up errors.

### A cell shows `⌛ Daily request quota used up: …`. What do I do?

Wait an hour. Apps Script refused a request with its error for the daily
quota of requests, so for an hour no cell sends a request, though a cell
still gives a price the script keeps for it. After the hour, a cell asks
again, and a new refusal starts another hour. While Retry busy cells by
itself is on, the cell then runs again by itself; else choose Clean up
errors.

### A cell shows `⌛ Rate limit / busy – retry soon` or `Rate limit busy - retry later`

Those are the busy messages of an earlier version of the script. Choose
Clean up errors: it runs those cells again too.

### A cell shows `#ERROR!`

Choose Crypto Price Fetchers > Clean up errors. A cell that shows
`#ERROR!` only because it reads another such cell clears once that cell
has run again.

### A cell shows `⚠️ API error – check logs`

The request for a price now got no answer, the service failed, with a
status of 500 or above, or its answer could not be read. The cell asks again the next time it runs: choose Refresh. To
see what DexTools answered, open Extensions > Apps Script, choose
`testDexToolsVerbose` in the list of functions at the top, and click Run:
the log shows each request and its answer.

### A price now shows 0

For `getTokenCurrentPrice` and `getTokenCurrentFDV`, no service asked had
data for the token or pool. For the older `dexToolsGetTokenPrice` and
`dexToolsGetTokenFDV`, DexTools, or x1.ninja on X1, had none, or refused
the request with a status below 500 other than 429. A 0 keeps the sheet's
sums working, and you can type a number over it.

### How do I keep a past price from changing?

Go to the tab that holds it and choose Crypto Price Fetchers > Refresh &
freeze historical prices (this tab). It runs every `getCryptoPrice` cell
of the tab again, then replaces each formula that gave a number with that
number. Refresh & freeze, in the User Manual under Past prices, says when
a tab is ready for it.

### The Crypto Price Fetchers menu is missing

Reload the spreadsheet. The menu is built each time the spreadsheet opens.
<!-- HELP END -->
