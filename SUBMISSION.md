# CoDraft submission

- **Live site:** https://codraft-production-b305c366.up.railway.app
- **Source code:** https://github.com/tayyabaitech-prog/CoDraft
- **Drive folder:** https://drive.google.com/drive/folders/1vDGRC99--V0mEMwUf7hE77AxDv9KUvJ-?usp=drive_link
- **Video:** https://drive.google.com/file/d/1VNmUVMIaTNLt9gAm2XXtf_bUAbNRrcRo/view?usp=drive_link (24-second product video)

## What is included

- `CoDraft-source.zip`: the full source code, backend and frontend, with tests and the Dockerfile
- `README.md`: setup and run instructions, supported file types, tests, deployment
- `docs/ARCHITECTURE.md`: architecture note, priorities, tradeoffs and deliberate cuts
- `docs/AI_WORKFLOW.md`: AI workflow note, with the build log in `docs/ai-log.md` and the plan in `docs/PLAN.md`
- `docs/screenshots/`: seven screenshots of the main screens
- `VIDEO_URL.txt` and `brag.mp4`: a 24-second product video. It is shorter than the 3-5 minutes asked for. The key decisions, cuts and AI use it doesn't cover are in the two notes above.
- `SUBMISSION.md`: this file

## Demo accounts

All use the password `demo1234`, and the login page has a button for each.

| Email | Role on the sample document |
|---|---|
| alice@demo.com | Owner |
| bob@demo.com | Editor |
| carol@demo.com | Viewer |

## How to test sharing

1. Continue as Alice and create a document.
2. Choose **Share**, enter `bob@demo.com`, pick **Can edit**.
3. Open a second tab and continue as Bob. The document is under "Shared with me".
4. Edit as Bob, then type in Alice's tab without refreshing. The conflict message appears and Alice's
   text is kept.
5. Change Bob to **Can view**, or remove him, and refresh his tab.

## What works

- Creating, renaming, autosaving, reopening and deleting documents
- Bold, italic, underline, headings, lists, undo and redo, kept exactly after a refresh
- Importing `.txt`, `.md` and `.docx`, with clear messages for files that can't be imported
- Viewer and editor roles, role changes and revoking, enforced on the server
- Conflicts, lost access, expired logins and lost connections, all without losing text
- Phone width and keyboard use

## What is incomplete

- No live co-editing. Changes by others appear after a refresh, and conflicts are resolved by hand.
- No sign-up, comments, version history, images, tables or export. These were cut on purpose, see
  [ARCHITECTURE.md](docs/ARCHITECTURE.md#left-out-on-purpose).
- Login attempts are not rate limited.

## With 2 to 4 more hours

1. A side-by-side view of both versions in a conflict
2. Show others' changes without a refresh when the document has no unsaved edits
3. Export to Markdown
4. Login in an httpOnly cookie, and rate limiting
5. The browser checks as part of the repository, run on every push
