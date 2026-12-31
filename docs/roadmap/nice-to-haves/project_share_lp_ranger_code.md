# Share LP Ranger's Code Through a Project of Its Own

> **Status:** Nice-to-have — not a bug. The programs work correctly
> without it: the copy below prints a warning as the code it was copied
> from does.

The tools and terms this page names without introducing them, such as LP
Ranger, are in [`docs/glossary.md`](../../glossary.md).

## What happens now

LP Ranger is no dependency of this repo: it is an app, with a dashboard,
a server and a bot. So the code this repo needs from it is copied here,
a second copy:

- `lib/terminal-colors.js` holds the colors of a warning, bold Black on
  Road Sign Yellow, as LP Ranger's `src/bot/rpc-endpoints-exhausted.js`
  prints its warning, at release 1.0.1
  ([Colors](../../engineering.md#colors)).

The package exports it, as `crypto-price-fetchers/lib/terminal-colors`,
so the projects that install this repo print their warnings with it
rather than keep a copy of their own. A fix made to either copy, LP
Ranger's or this repo's, does not reach the other.

## Shape of the fix

Break that code out of LP Ranger into a project that LP Ranger and this
repo both install as a dependency. Each then imports the one copy, and
this repo's copy goes. The change to LP Ranger is made in LP Ranger
itself, never from this repo.

## To settle first

- Whether the shared code starts a project of its own, or joins this
  repo, which LP Ranger would then install.
