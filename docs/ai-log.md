# AI build log

Real entries only, written during the build. Tool: Claude Code (Opus 5.6).

## 27 Dec 2026, Phase 0: setup

- **Asked:** inspect the existing repo, build on it, then do Phases 0 and 1 of the plan.
- **Produced:** settings, database session, one error format, both health checks, first tests.
- **Changed:** removed LangChain, `langchain-openai` and `dotenv`. Nothing in the app uses them.
- **Changed:** the AI first added `httpx` for tests. The installed Starlette warns that it is deprecated in favour of `httpx2`, so it was swapped.

## 27 Dec 2026, Phase 1: backend

- **Asked:** models, login, access rules, documents, sharing, import and tests, following section 7 of the plan.
- **Produced:** the full API and 111 tests. The suite was run on SQLite and on a throwaway Postgres 17 container.
- **Bug found by a test:** a login password containing a broken Unicode character (a lone surrogate) caused a 500. Fixed by rejecting it during validation.
- **Design choice:** a save returns the version from its own `UPDATE ... RETURNING`. Reading the row again afterwards could return somebody else's newer version, and the next autosave would then overwrite their work silently.
- **Design choice:** Postgres cannot store NUL characters in text or JSONB, although SQLite can. Content validation rejects them so both databases behave the same.
- **Design choice:** the editor has no links, so imported links are kept as text followed by the address.
