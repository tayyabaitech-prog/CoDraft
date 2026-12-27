# AI build log

Real entries only, written during the build. Tool: Claude Code (Opus 5.6).

## 27 Dec 2026, Phase 0: setup

- **Asked:** inspect the existing repo, build on it, then do Phases 0 and 1 of the plan.
- **Produced:** settings, database session, one error format, both health checks, first tests.
- **Changed:** removed LangChain, `langchain-openai` and `dotenv`. Nothing in the app uses them.
- **Changed:** the AI first added `httpx` for tests. The installed Starlette warns that it is deprecated in favour of `httpx2`, so it was swapped.
