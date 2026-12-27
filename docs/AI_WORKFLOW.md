# How AI was used

The code, tests and documents were produced with Claude Code (Opus 5.6), working from a written plan
and reviewed phase by phase. The product itself contains no AI. The raw notes made during the build are
in [ai-log.md](ai-log.md).

## The process

1. **Plan first.** [PLAN.md](PLAN.md) fixed the scope, the access rules, the order of work, the
   cut-off times and a list of "behaviour that is easy to get wrong". The AI was told to treat it as the
   source of truth and to add no extra features.
2. **Rules in the first prompt.** Build on the existing setup, never weaken a test, keep permissions in
   one file, never open or print secrets, commit after every phase, and stop to report.
3. **One phase at a time.** Each phase ended with a report of what was verified, what was not, and what
   to test by hand. The next phase started only after a reply.
4. **Reports led to changes.** The Phase 1 report mentioned that two identical share requests at the
   same moment could fail. The next prompt asked for a fix with a test. The Phase 4 report mentioned a
   possible false conflict on slow connections, and that was fixed next.

## Where AI sped up the work

- Writing the backend with its tests: by the commit times, from first setup to a tested API took minutes.
- Covering many cases: every role against every action, broken files, and failures during a save.
- Repeating the two-user browser checks locally and on the live site after changes.

## How the output was checked

- Backend tests covering the full access matrix, simultaneous saves, imports and rejected content. The
  Phase 1 suite was also run on Postgres 17, because SQLite is more forgiving.
- Unit tests for autosave, the riskiest part, written apart from the interface.
- Scripted Chrome runs with real users in separate tabs, first locally and then on the live site.
- New tests were checked against the old code where it mattered. The share test fails without its fix.

## Problems found this way

| Found by | Problem | Fix |
|---|---|---|
| A backend test | A password with a broken Unicode character caused a 500 | Rejected during validation |
| The AI's own report | Two identical share requests could cause a 500 | The loser of the race updates the role instead |
| A review of error logging | SQL errors would have written document text and password hashes to the log | Values are hidden in errors |
| A browser run | Closing a dialog lost the keyboard position | Focus returns to the button that opened it |
| Checking the live site | 750 KB of JavaScript was sent uncompressed | Compression, about 240 KB now |
| Thinking through slow connections | A save whose answer got lost looked like a conflict | The app recognises its own save |

## What was changed or rejected

- LangChain and its dependencies were in the starting project and were removed, because nothing used
  them.
- The AI first added `httpx` for tests. The installed version warned that it is deprecated, so it was
  replaced.
- The first conflict message blamed "someone else", which is wrong if the other tab is your own.
- The AI's first Phase 4 log entry said test documents had been deleted from the live site. The deletion
  had in fact been blocked, so the entry was corrected.

## Limits of the checking

Safari, Firefox, a real phone and a screen reader were not part of the automated checks. Phone width was
simulated in Chrome, and accessibility was checked with axe and by keyboard.
