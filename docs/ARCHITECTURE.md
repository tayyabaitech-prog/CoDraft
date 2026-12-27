# Architecture

One Docker service. FastAPI answers `/api/*` and serves the built React app for every other path, so
there is one URL and no cross-origin setup.

```
Browser (React, TipTap)
   |  JSON over HTTPS, login token in a header
FastAPI
   |-- auth.py       who is asking
   |-- access.py     what they may do with this document
   |-- content.py    is this content allowed
   |-- importers.py  .txt, .md, .docx to document content
   |  SQLAlchemy
Postgres in production, SQLite locally and in tests
```

## Data

- **users:** email, name, password hash (bcrypt)
- **documents:** owner, title, content, version, who changed it last and when
- **document_shares:** document, user, role. One row per person and document.

Content is stored as TipTap JSON, not HTML. A reload gives back exactly the same structure, and no
HTML from a user or a file is ever stored or displayed.

## Access

`access.py` is the only place that decides permissions. Every document route calls it.

| Action | Owner | Editor | Viewer | Anyone else |
|---|---|---|---|---|
| Read | yes | yes | yes | 404 |
| Edit, rename | yes | yes | 403 | 404 |
| Share, delete | yes | 403 | 403 | 404 |

People without access get the same 404 as for a document that doesn't exist, so the API doesn't reveal
which documents exist. The interface hides buttons to be helpful, never as protection.

## Saving without losing text

**On the server,** a save says which version it is based on. The check and the write are one statement:

```sql
UPDATE documents SET ..., version = version + 1 WHERE id = :id AND version = :base_version
```

If no row matches, the answer is 409. Two simultaneous saves can never both succeed. The new version
number comes from the same statement, because reading it afterwards could return somebody else's.

**In the browser,** `frontend/src/lib/autosave.ts` is one pipeline for title and content, with no React
in it so it can be tested alone:

- It saves about one second after typing stops, and at least every five seconds during long typing.
- Only one request runs at a time. Edits made meanwhile are sent next, with the version just returned.
- Network and server errors are retried with growing delays, and at once when the connection returns.
- A conflict or lost access stops saving. The text stays on screen and can be saved as a new document.
- An expired login opens a dialog over the page, then saving continues.
- If a save worked but its answer was lost, the retry gets a 409. The app compares the stored document
  with what it sent, and carries on if they match.

## Importing safely

- 2 MB limit and a list of allowed file types. Empty, damaged and non-UTF-8 files are refused with a
  clear message.
- The unpacked size of a `.docx` is checked before parsing, which stops zip bombs.
- Word and Markdown files become HTML in memory, and only known tags are translated from it. HTML
  written inside a Markdown file stays visible text.
- All content, imported or edited, passes the same check of allowed blocks and formatting, nesting
  depth and a 1 MB limit.
- Headings below level 3 become level 3, table cells become paragraphs, links become text followed by
  the address, and images are skipped.

## Decisions and tradeoffs

| Decision | Gain | Cost |
|---|---|---|
| Version check instead of live co-editing | No silent overwrites, simple to reason about | Two people editing at once must resolve a conflict by hand |
| Login token in `sessionStorage` | Each tab can be a different user, which makes sharing easy to review | JavaScript on the page can read it. An httpOnly cookie would be safer in a real product |
| Seeded users, no sign-up | Reviewers start in one click | Not usable by the public as it is |
| JSON content with a strict list of formats | Safe and predictable | Pasted links, quotes and tables lose their formatting |
| Tables created at startup, no migrations | Nothing to run by hand | Changing the schema later needs a migration tool |
| The app needs the database to start | A bad database setting fails the deployment visibly | A database outage during a deployment blocks it |

`/api/health` never touches the database, so a database outage doesn't restart the app in a loop.
`/api/health/db` checks the database. On Postgres, row level security is on with no policies, so
Supabase's public API can't read the tables if Supabase is the host.

## Left out on purpose

- **Live co-editing:** needs a merge algorithm and websockets. Version checks solve the data loss part.
- **Comments and version history:** not needed for the core flow.
- **Sign-up, password reset, email invites:** seeded users show sharing faster.
- **Images and tables:** many import and storage edge cases for little value here.
- **AI features inside the product:** they would add cost, delay and another way to fail.

## Known limits

- A person whose access changes finds out at their next save or refresh, not at once.
- Login attempts are not rate limited, and a token stays valid for up to 12 hours.
- An owner who shares with an unknown email learns that it has no account.
- The document list has no paging or search.
