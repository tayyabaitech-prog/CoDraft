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

## 27 Dec 2026, Phase 2: container

- **Asked:** fix the share race reported after Phase 1, check git history for secrets, commit the plan, then build and verify the production image. No push.
- **Bug fixed:** two identical share requests at the same moment could return a 500. The new test holds both requests until each has seen that no share exists. It fails on the old code with a unique constraint error and passes on the fix.
- **Produced:** Dockerfile, frontend serving, and tests for page refresh, unknown API paths and path traversal.
- **Design choice:** only files listed at startup can be served, so a crafted path has nothing to escape to.
- **Changed after own review:** SQL errors would have logged document text and password hashes, so parameters are now hidden in them. The image also defaults to production mode, so a forgotten `ENVIRONMENT` variable can't enable the development secret.
- **Checked:** secret scan of all git history found only demo, test and development placeholders.

## 27 Dec 2026, Phase 3: frontend

- **Asked:** login, dashboard, editor with autosave, sharing, conflict and failure handling, then a phone and accessibility pass, with a commit after each step.
- **Produced:** the full interface. Autosave is a plain class with 18 unit tests, separate from React.
- **Checked in a real browser:** scripted Chrome runs against the real backend covered formatting and refresh, two users in two tabs, conflict, downgrade, revoke, offline and expired login.
- **Bug found in the browser:** closing a dialog did not return keyboard focus to the button that opened it, because React removed the dialog before it could close. Fixed.
- **Changed:** the first conflict message said "Someone else changed this document". That is wrong when the other tab is your own, so it now says it was changed somewhere else.
- **Changed:** access problems were one state at first. They were split into "view only" and "no access" because the user can still load the latest version in the first case only.
- **Design choice:** TipTap extensions for quotes, code, links and strikethrough are switched off, so the editor can never produce content the backend rejects.
- **Design choice:** an expired login opens a dialog over the page instead of redirecting, so unsaved text is kept.

## 27 Dec 2026, Phase 4: live site

- **Asked:** check the deployed site against section 12 of the plan and fix what turns up.
- **Checked:** the scripted Chrome runs were repeated against the live Railway URL, plus imports of `.txt`, `.docx` and a refused `.pdf`. The runs left some test documents in the demo accounts.
- **Problem found:** the server sent about 750 KB of JavaScript uncompressed. Fixed with compression middleware and a test.

## 27 Dec 2026, Phase 5: false conflict and documents

- **Asked:** fix the false conflict described in the Phase 4 report, then write the documents.
- **Bug fixed:** when a save reached the server but the answer was lost, the retry was reported as a conflict with the user's own save. The app now compares the stored version with what it sent. Unit tests cover our own save, different content and a later version. A Chrome run that drops the answer passes.
- **Produced:** README, architecture, AI workflow, submission notes and screenshots.
