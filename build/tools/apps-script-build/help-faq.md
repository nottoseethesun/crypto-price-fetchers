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
in time, or, for a past price, failed with a server error. Only Refresh
on Open and Auto-refresh run a cell again by themselves, and only a cell
that asks for a price now.

### Can the prices refresh by themselves?

Yes, as Crypto Price Fetchers > ⚙️ Settings sets. Refresh on Open, on as
shipped, refreshes the prices now as the spreadsheet opens, when they are
12 hours old or more. Auto-refresh, off as shipped, refreshes them on a
timer. Each runs again every cell that asks for a price now, busy ones
among them.

Apps Script's daily quota is small: more than fifty coins every five
minutes uses it up. So keep the ages and intervals long for a sheet of
many coins.

### A price now failed. Can my sums still use a price?

Yes. In ⚙️ Settings, check Last Good Price, then choose its tab and its
column, J as shipped. Each refresh keeps each row's last good price
there. Then use `=useBestPrice(H2, J2)` in place of the price now: it
gives the last good price whenever the price now is a message or 0. For
`#ERROR!`, wrap the price now in `IFERROR`, as the User Manual's Best
price says.

### A cell shows `⌛ Daily request quota used up: …`. What do I do?

Wait an hour. Apps Script refused a request with its error for the daily
quota of requests, so for an hour no cell sends a request, though a cell
still gives a price the script keeps for it. After the hour, a cell asks
again, and a new refusal starts another hour. Once the hour is over,
choose Clean up errors, which runs the cell again.

### A cell shows `⌛ Rate limit / busy – retry soon`, `Rate limit busy - retry later`, or a message that ends in `retrying by itself`

Those are the messages of earlier versions of the script. Choose Clean
up errors: it runs those cells again too.

### A cell shows `#ERROR!`

Choose Crypto Price Fetchers > Clean up errors. A cell that shows
`#ERROR!` only because it reads another such cell clears once that cell
has run again.

### A cell shows `⚠️ API error – check logs`

The request for a price now got no answer, the service failed, with a
status of 500 or above, or its answer could not be read. The cell asks again the next time it runs: choose Refresh. To
see what the services answer, open Extensions > Apps Script, choose
`test` in the list of functions at the top, and click Run: the log shows
what each of its calls gave.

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
