# CoDraft

Write together, without the clutter. CoDraft is a small collaborative document editor: write a
formatted document, import a file, share it with someone as a viewer or an editor, and never lose
text when two people edit at once.

**Live:** https://codraft-production-b305c366.up.railway.app

![The editor with a formatted document](docs/screenshots/03-editor.png)

## Try it in two minutes

| Name | Email | Password | Role on the sample document |
|---|---|---|---|
| Alice | alice@demo.com | demo1234 | Owner |
| Bob | bob@demo.com | demo1234 | Editor |
| Carol | carol@demo.com | demo1234 | Viewer |

1. Open the live site and choose **Continue as Alice**. Create a document or import a file.
2. Choose **Share**, enter `bob@demo.com` and pick **Can edit**.
3. Open the site in a **second tab** and continue as Bob. Each tab has its own login.
4. Edit as Bob, then edit in Alice's tab without refreshing. Alice sees the conflict message, and
   her text is still there.
5. Change Bob to **Can view** or remove him. His next save or refresh is refused.

The demo accounts are shared by everyone who visits, so other people may change or delete documents.

## What it does

- Bold, italic, underline, three heading levels, bulleted and numbered lists, undo and redo
- Autosave with a clear save status, retries, and a warning before unsaved text is lost
- Import of `.txt`, `.md` and `.docx` files up to 2 MB
- Sharing by email with viewer and editor roles, role changes and revoking
- Conflict handling: a save based on an old version is refused, never silently merged or overwritten

What was left out, and why, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#left-out-on-purpose).

## Run it locally

You need [uv](https://docs.astral.sh/uv/), Python 3.12 or newer, and Node 24. No database is needed:
without settings the backend uses a local SQLite file and creates the demo users.

```powershell
# Terminal 1
cd backend
uv sync
uv run python -m app

# Terminal 2
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. The API documentation is at http://localhost:8000/api/docs.

To change a setting, copy `.env.example` to `backend/.env`:

| Variable | Meaning | Needed in production |
|---|---|---|
| `ENVIRONMENT` | `development` or `production` | yes |
| `DATABASE_URL` | SQLite or Postgres URL | yes |
| `JWT_SECRET` | at least 32 characters | yes |
| `PORT` | port to listen on, 8000 by default | set by Railway |

## Tests

```powershell
cd backend
uv run pytest

cd ../frontend
npm test
npm run lint
npm run build    # includes the type check
```

To run the backend tests on Postgres, set `TEST_DATABASE_URL` to an **empty, throwaway** database. The
tests delete all documents in it.

## Deploy

The root `Dockerfile` builds the frontend and serves it from FastAPI, so the product is one service at
one URL. On Railway, create a project from the repository, set the variables above except `PORT`, and
use `/api/health` as the health check path.

## Documents

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [How AI was used](docs/AI_WORKFLOW.md), with the [log kept during the build](docs/ai-log.md)
- [The plan the build followed](docs/PLAN.md)
- [Submission notes](SUBMISSION.md)
