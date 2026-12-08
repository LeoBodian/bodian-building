# House rules: Bodian Building

This repo holds the hub (one office building with a floor for each project), the workers and reviewers the teams run
on, and an example team. Read this before changing anything here.

## Map

| Path | What it is |
|---|---|
| `agent_office/server.js` | The hub. Serves the building, keeps the list of floors, takes reports, answers MCP |
| `agent_office/registry.js` | The list of floors and their teams, kept in one JSON file |
| `agent_office/mcp.js` | The tools an AI uses to add a project or read the building |
| `agent_office/core.js` | Turns transcripts and run logs into one floor's picture. Pure: no files, no clock |
| `agent_office/public/` | The page: `app.js` (state to screen), `scene.js` (3D room), `people.js`, `floors.js`, `building.js`, `decor.js` (the furniture list and where it goes), `props.js` (how it is drawn) |
| `agent_office/floors.json` | The floors a new hub starts with |
| `worker.js`, `reviewer.js`, `antigravity_worker.js` | Workers and reviewers on the provider the owner chose; `deepseek_worker.js` and `codex_review.js` are the old names. Providers and setup: `README.md`, Workers and reviewers |
| `businesses/<name>/` | One project's team files; `install.js` copies them into that project. `building/` is the example |

## Rules

- **No dependencies.** Node 24 and its standard library only. No `package.json`, no npm install, on the PC or on the
  server. `vendor/` holds unmodified three.js; a test checks its hash.
- Server code is CommonJS with `"use strict"`. Page code is ES modules, served from a fixed list in `server.js`: a new
  file in `public/` needs a line there.
- **The page never builds HTML from text.** Everything shown goes in through `textContent` or the `el()` helper.
- **Nothing private enters the state.** No prompts, replies, file contents or command text: only titles, tool names and
  short targets, each through `clip()`, which also masks things that look like secrets.
- **Everything that changes something needs the token.** Reading the building is open to the local network; adding,
  changing, reporting and MCP all need `Authorization: Bearer`. The Host check stays. Never suggest forwarding the port
  to the internet.
- No secrets in this repo. The hub token lives in the server's data folder and in the PC's user environment.
- A floor's folder paths are private to the token holder: they never appear in `/api/state`.
- Comments say why, in plain words, as the existing ones do. Lines up to about 200 characters are normal here.

## Branches

Several Claude sessions work on this repo at once, some of them from another project's folder. So each piece of work
gets its own branch, its own folder and its own pull request into `main`:

```
git -c safe.directory=* fetch origin
git -c safe.directory=* worktree add --no-track -b <branch> ../bodian-building-work/<branch> origin/main
```

- Work, test and commit in that folder. Push only that branch, and never add to a branch somebody else started: the
  commit would join their open pull request.
- Leave the main folder on the branch it is on. The office on the PC and the workers of every project run from it, and
  another session may have unfinished changes there.
- After the pull request is merged, remove the folder with
  `git -c safe.directory=* worktree remove ../bodian-building-work/<branch>`. It refuses if something in it was
  not committed; look at that first instead of forcing it.

## Gates

- `node --test` passes. A change in behaviour comes with a test.
- A change to the page is looked at in a browser: `http://localhost:4777/?demo=1` shows a made-up day on every floor.
- The hosted copy is only ever changed by copying files from this repo, as `agent_office/README.md` says. Never edit
  on the server.

## Traps

- Claude Code's transcript format is internal and changes. Unknown lines are skipped, never fatal.
- If git reports dubious ownership (a shared or network drive), it needs `-c safe.directory=*`; the tools here already
  pass it.
- Workers (other than the built-in subagents) see committed files only, have no shell, and send everything they read to the provider the owner chose. The Antigravity worker has a shell, but only in a sandbox and a folder of copies.
- A worker or reviewer script never prints a key and removes keys and tokens from its child's environment. Keep it that way when adding a provider.
- A worker never reads the checked-out ref's `.claude` folder (settings and hooks could redirect its key); the script deletes it from the copy. Keep it that way. Custom endpoints go through `endpoint.js`, which refuses a user name in the address.
- A worker's patch never contains `.claude`, `.github`, `CLAUDE.md`, `CLAUDE.local.md` or `.mcp.json` files, at any depth: they steer a session or a build, so the Lead changes those by hand. The script also removes the ref's own versions of them from the copy before the Lead's rules go in, so a link in the ref cannot make that copy write elsewhere.
- The Antigravity worker has a shell, so it gets an allowlist of environment variables, not a denylist, and refuses any folder that is in or holds a git checkout, a bare repository or any link or junction (within three levels).
- To try a copy of the server, start it with `--hub none`: an empty `BODIAN_HUB_URL` does not stop it reporting to a hub set in the user's environment.
- The 3D room is seen from one fixed angle. Labels sit in front of desks; moving a seat can hide a face.

## Needs the owner's go-ahead

Committing, pushing, deploying the hub, removing a floor, and changing or printing the token.
