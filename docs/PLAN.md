# PLAN.md: CoDraft (Ajaia assessment)

Collaborative document editor. Tagline: "Write together, without the clutter."

Hard deadline: **13:31 local time**. Target submission: **13:20**.

## 1. Goal

A small, polished document editor inspired by Google Docs. A reviewer should be able to open one URL, log in with one click, write a formatted document, import a file, share it with a second user, and see access rules work.

Depth in editing, saving and sharing matters more than the number of features.

## 2. Scope

### Must have
- Login with 3 seeded demo users
- Create, rename, edit, autosave, reopen and delete documents
- Bold, italic, underline, H1-H3, bulleted and numbered lists, undo and redo
- Import `.txt`, `.md` or `.docx` into a new editable document
- Share by email, change role, revoke access
- Separate "Owned by me" and "Shared with me" sections
- Validation, clear error messages, automated tests, live deployment

### The one stretch feature
- Role-based sharing: **viewer** (read only) and **editor**

### Only if everything else is finished by 12:20
- Export to Markdown

### Deliberately cut
| Cut | Reason |
|---|---|
| Real-time co-editing | Needs CRDT or OT plus websockets. Version checks prevent silent overwrites instead. |
| Comments, version history | Not needed to prove the core flow |
| Sign-up, password reset, email invites | Seeded users demonstrate sharing faster for reviewers |
| Images and tables | Adds import and storage edge cases with little review value |
| In-app AI, LangChain, LangGraph | The brief asks for AI in the workflow, not the product. It would add cost, latency and a failure point. |

## 3. Stack

**The existing setup wins over this plan.** The backend uses **uv** (`pyproject.toml`, `uv.lock`) and both apps are already scaffolded on the latest versions.
- Inspect what is there first and build on it. Do not re-scaffold, replace the tooling or downgrade packages.
- This plan names libraries, not versions. Follow the API of the version actually installed, and check its docs or types when unsure.
- Add packages with `uv add`, `uv add --dev` and the package manager whose lockfile is in the frontend.
- If two latest versions conflict, adapt the code first. Change a version only if there is no other way, and record why.
- Commit both lockfiles. They let us use the latest versions and still get the same build in production.
- If the existing layout differs from section 4, keep the existing layout.

- **Backend:** FastAPI, SQLAlchemy 2, Pydantic 2, psycopg 3, PyJWT, bcrypt
- **Import:** mammoth (`.docx`), markdown-it-py (`.md`), beautifulsoup4
- **Frontend:** React, TypeScript, Vite, Tailwind v4 (`@tailwindcss/vite`), TipTap v3, React Router
- **Database:** Supabase Postgres in production, SQLite for local runs and tests
- **Deployment:** one Docker service on Railway. FastAPI serves the built frontend, so there is one URL and no CORS setup.

## 4. Structure

```
assessment-project/
  backend/
    app/
      main.py          app, startup, SPA serving, error handlers
      config.py        environment settings
      db.py            engine, session
      models.py        User, Document, DocumentShare
      schemas.py       request and response models
      auth.py          password hashing, JWT, current user
      access.py        the ONLY place that decides document permissions
      content.py       TipTap JSON validation
      importers.py     txt, md, docx -> TipTap JSON
      seed.py          demo users and sample document
      routers/         auth.py, documents.py, shares.py
    tests/
    pyproject.toml     dependencies and pytest settings (testpaths = ["tests"])
    uv.lock
  frontend/
    src/
      api/  components/  hooks/useAutosave.ts  pages/  types.ts
  docs/  ARCHITECTURE.md  AI_WORKFLOW.md  screenshots/
  Dockerfile  .dockerignore  .gitignore  .env.example
  README.md  SUBMISSION.md  VIDEO_URL.txt  PLAN.md
```

`backend/test.py` and `backend/test_models.py` are old LLM key checks. Remove them.

## 5. Data model

**users**: id (uuid), email (unique, lowercase), name, password_hash

**documents**: id (uuid), owner_id, title (1-200 chars), content (JSON, JSONB on Postgres), version (int, starts at 1), created_at, updated_at, updated_by_id

**document_shares**: id, document_id (cascade delete), user_id, role (`viewer` or `editor`), created_at, unique (document_id, user_id)

Content is stored as **TipTap JSON**, not HTML. Structure survives a reload exactly, and no raw HTML is stored or rendered.

## 6. API

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | public, does not touch the database |
| GET | `/api/health/db` | public, runs `SELECT 1`, returns 503 if it fails |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | logged in |
| GET | `/api/documents` | returns `{owned: [], shared: []}` without content |
| POST | `/api/documents` | logged in |
| POST | `/api/documents/import` | logged in, multipart file |
| GET | `/api/documents/{id}` | viewer and up, includes `my_role` |
| PATCH | `/api/documents/{id}` | editor and up, body: `base_version`, optional `title`, optional `content` |
| DELETE | `/api/documents/{id}` | owner |
| GET | `/api/documents/{id}/shares` | owner |
| POST | `/api/documents/{id}/shares` | owner, body: `email`, `role` |
| PATCH | `/api/documents/{id}/shares/{user_id}` | owner |
| DELETE | `/api/documents/{id}/shares/{user_id}` | owner |

Every error returns `{"error": {"code": "...", "message": "..."}}` with a message a normal user can understand.

### Access rules
| Action | Owner | Editor | Viewer | No access |
|---|---|---|---|---|
| Read | yes | yes | yes | 404 |
| Edit, rename | yes | yes | 403 | 404 |
| Share, delete | yes | 403 | 403 | 404 |

No access returns **404**, so document existence is not leaked. All rules are enforced on the server. Hiding a button is never the protection.

## 7. Behaviour that is easy to get wrong

1. **Conflicts.** Save with one atomic statement: `UPDATE ... SET version = version + 1 WHERE id = :id AND version = :base_version`. Zero rows updated means 409. Do not read, compare and then write.
2. **Autosave racing itself.** Title and content share one save pipeline. Allow only one request in flight. If edits arrive during a save, send one more afterwards with the version just returned. Debounce about 1 second.
3. **Save states.** Show "Saving...", "Saved", "Couldn't save, retrying" and "Conflict". Flush on leaving the page and warn with `beforeunload` when changes are unsaved.
4. **Conflict screen.** Never discard the user's text. Offer "Load latest version" and "Save mine as a new document".
5. **Access lost while editing.** A 403 or 404 on save stops autosave and explains what happened.
6. **Two users in two tabs.** Keep the JWT in `sessionStorage` so each tab can be a different user. This makes sharing easy to review. Document the tradeoff against httpOnly cookies.
7. **TipTap v3.** StarterKit already includes Underline, so do not register it twice. Use `useEditorState` for toolbar active states, because the editor does not re-render on every change by default.
8. **Tailwind reset.** It removes heading and list styles. Add explicit CSS for `.ProseMirror` h1-h3, ul, ol and p.
9. **Importing `.docx`.** Mammoth ignores underline by default, so add the style map `u => u`. Skip images.
10. **Import safety.** 2 MB limit, extension allowlist, reject empty files, bad UTF-8 and corrupt `.docx`. Check total uncompressed size before parsing a `.docx`. Disable raw HTML in Markdown.
11. **Content validation.** Allow only known node and mark types. Limit size to 1 MB and limit nesting depth.
12. **Sharing errors.** Handle an unknown email, sharing with yourself, and sharing twice (update the role).
13. **SPA serving.** Unknown `/api/*` paths return JSON 404. Every other path returns `index.html`, so refreshing `/documents/{id}` works. Prevent path traversal.
14. **Supabase.** Use the **session pooler** string on port 5432. Convert `postgresql://` to `postgresql+psycopg://`, use a small pool and `pool_pre_ping=True`. Enable row level security on all tables with no policies, so Supabase's public API cannot read them. The backend connects as the table owner and still works.
15. **Seeding.** Must be safe to run on every startup and must never overwrite existing data.

## 8. UI

- **Login:** short product line, email and password form, and three one-click demo user buttons
- **Dashboard:** New document, Import file (with "Supports .txt, .md, .docx up to 2 MB" visible), then "Owned by me" and "Shared with me". Shared items show the owner's name and a role badge. Include loading, empty and error states.
- **Editor:** back link, inline title, save status, role badge, Share button (owner only), sticky toolbar, centred white page
- **Viewer mode:** no toolbar, read-only title, clear "View only" badge
- **Share dialog:** email field, role select, people with access, change role, remove
- Labels on all icon buttons, visible focus states, usable at phone width

### Demo users
| Name | Email | Password |
|---|---|---|
| Alice | alice@demo.com | demo1234 |
| Bob | bob@demo.com | demo1234 |
| Carol | carol@demo.com | demo1234 |

Seed one sample document owned by Alice and shared with Bob as editor and Carol as viewer.

## 9. Tests

Backend, with pytest on a temporary SQLite database:
- Formatted content is identical after save and reload
- Full access matrix: owner, editor, viewer and stranger for read, edit, share and delete
- Revoking access takes effect immediately
- A stale `base_version` returns 409 and leaves the stored content unchanged
- Import of `.txt`, `.md` and a `.docx` generated inside the test, including bold, underline, headings and lists
- Rejected imports: wrong type, empty, too large, corrupt
- Invalid content nodes are rejected
- Seeding twice creates no duplicates

Frontend: type check and production build must pass.

## 10. Phases and cut-off times

Stop at the cut-off and move on. Commit after every phase.

| Phase | Work | Done by |
|---|---|---|
| 0 | Clean repo, `.gitignore`, `.env.example`, dependencies, health check | 09:55 |
| 1 | Models, auth, access rules, documents, shares, import, tests | 10:35 |
| 2 | Dockerfile, first Railway deployment, both health checks live | 10:55 |
| 3 | Login, dashboard, editor, autosave, sharing, import UI | 11:50 |
| 4 | Deploy the full app, manual QA on the live URL, fix bugs | 12:20 |
| 5 | README, architecture, AI workflow, SUBMISSION, screenshots | 12:45 |
| 6 | Record the 3-5 minute video | 13:05 |
| 7 | Upload to Drive, check links in incognito, submit | 13:20 |

**If behind schedule, cut in this order:** Markdown export, delete button, changing a role in place (revoke and share again instead), mobile polish. Never cut tests, deployment or conflict handling.

## 11. Deployment

1. **Check the Railway account first** at railway.com/verify. A "Limited" trial restricts outbound network ports, which can block the connection to Supabase.
2. Database:
   - Full trial or paid: Supabase, using the session pooler connection string.
   - Limited trial, or Supabase will not connect: add Railway's own Postgres to the same project and use its private `DATABASE_URL`. No code changes needed.
3. Railway: new project from the GitHub repo. It must build from the root `Dockerfile`. Choose a region close to the database, set the health check path to `/api/health`, then generate a public domain under Networking.
4. Environment variables: `DATABASE_URL`, `JWT_SECRET` (long random value), `ENVIRONMENT=production`. In production the app must refuse to start if either secret is missing.
5. Bind to `0.0.0.0` and Railway's `PORT`. If allowed hosts are restricted, include `healthcheck.railway.app`.
6. Railway keeps calling the health check after deployment and restarts a failing service. That is why `/api/health` does not depend on the database.
7. Dockerfile, multi-stage:
   - Frontend stage: Node version matching the local one, install from the lockfile, build.
   - Backend stage: Python version matching `requires-python`, uv installed, `uv sync --frozen --no-dev`, copy the built frontend, run as a non-root user.
   - The frontend lockfile was made on Windows. If the Linux build reports a missing native package, regenerate the lockfile cleanly instead of pinning old versions.
8. Free Supabase projects can pause after days without activity. Point a free uptime monitor at `/api/health/db`.
9. Railway's trial is $5 of credit for 30 days, and services stop when either runs out. Check the remaining credit and days so the link survives the review.

## 12. Manual QA on the live URL

- [ ] Alice logs in, creates a document, applies every format and refreshes: nothing is lost
- [ ] Rename appears on the dashboard
- [ ] Import one `.txt`, one `.md` and one `.docx`; try a `.pdf` and see a clear error
- [ ] Alice shares with Bob as editor. Bob, in a second tab, sees it under "Shared with me" and edits it
- [ ] Change Bob to viewer: after reopening, he cannot edit
- [ ] Revoke Bob: he can no longer open the link
- [ ] Open one document in two tabs, edit both: the conflict message appears and no text is lost
- [ ] Refresh directly on a document URL
- [ ] Check at phone width

## 13. Submission checklist

**Drive folder ("Anyone with the link can view"):**
- [ ] Source code, without `.env`, `.venv`, `node_modules`, `dist` or local `.db` files
- [ ] `README.md`, `docs/ARCHITECTURE.md`, `docs/AI_WORKFLOW.md`, `SUBMISSION.md`
- [ ] `VIDEO_URL.txt` and screenshots

**Portal:**
- [ ] Video link
- [ ] Markdown submission: live URL, Drive link, demo accounts, how to test sharing, what works, what is incomplete, what comes next with 2-4 more hours

**AI_WORKFLOW.md must be true.** Record real prompts, real changes and real bugs during the build in `docs/ai-log.md`. Do not invent examples.

**Video outline (3-5 min):** product and scope (20s), create and format (45s), import (30s), share between two users in two tabs (60s), conflict handling (30s), architecture and cuts (45s), how AI was used and checked (45s).
