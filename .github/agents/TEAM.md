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
| `deepseek_worker.js`, `codex_review.js` | Cheap workers and reviewers |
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
- DeepSeek workers see committed files only, have no shell, and send everything they read to DeepSeek.
- The 3D room is seen from one fixed angle. Labels sit in front of desks; moving a seat can hide a face.

## Needs the owner's go-ahead

Committing, pushing, deploying the hub, removing a floor, and changing or printing the token.
