# Bodian Building: an agentic office

A little office building for your AI teams. Each project gets a floor, and each floor is a 3D office where you can watch
its Claude Code team at work: who was handed which task, what each one is doing right now, and on which model.

Floors come in looks to suit the company: an ant farm, a beehive, a treehouse, a burrow, a laundry, a witches' studio,
a building site and a few plainer ones. People dress for their floor, and every project can furnish its own.

![A studio floor with departments, each with its own area and sign](docs/screenshots/witches.png)

## Ask your AI to set it up

Say this to Claude Code, Codex or another AI coding tool:

> Clone https://github.com/LeoBodian/bodian-building and follow SETUP.md in it to set up my own Bodian Building.

It runs the building on your PC (or on a server you own on your own network) and connects the AI tool to it. Nobody else's hub is needed.

## The themes

| | |
|---|---|
| ![Ant farm](docs/screenshots/antfarm.png) **Ant farm**: sand and soil, busy little tunnels | ![Beehive](docs/screenshots/beehive.png) **Beehive**: honey, wax and a little black and yellow |
| ![Treehouse](docs/screenshots/treehouse.png) **Treehouse**: leaves and planks, high in the branches | ![Burrow](docs/screenshots/burrow.png) **Burrow**: warm earth and moss, deep and cosy |
| ![Laundry](docs/screenshots/laundry.png) **Laundry**: white, green and light wood, with aprons and towels | ![Witches](docs/screenshots/witches.png) **Witches**: purple and pink, with hats and scarves |
| ![Building site](docs/screenshots/hub.png) **Building site**: navy and orange, with vests and hard hats | Also `garden`, `harbour`, `sunset` and `slate`, and any floor can pick its own furniture |

All of these are made-up companies from the demo: run the server (below) and open `/?demo=1` to walk around them.

## What is in here

| Path | What it is |
|---|---|
| `agent_office/` | The hub: the building, its server and the MCP tools any AI can use to read or change it. See its `README.md` |
| `businesses/<name>/` | A team for one project: its `CLAUDE.md` and its `.claude/agents/`. `building/` is the example, the team that looks after this repo |
| `businesses.json` | Where each project's folder is on this PC |
| `install.js` | Copies `businesses/<name>/` into that project and hides the copies from its git |
| `deepseek_worker.js` | Runs one cheap worker on DeepSeek, in a temporary copy of the project's committed code, and returns a report and a patch |
| `codex_review.js` | A second opinion on a branch from an OpenAI model through OpenRouter. Reads only |
| `.github/agents/TEAM.md` | The house rules for working on this repo |

The idea of the teams: Claude Opus leads and checks, and cheaper models do most of the work.

## Try it

You need Node 24 and git. Nothing to install: it uses Node's standard library and a vendored copy of three.js.

```sh
node agent_office/server.js
```

Then open <http://localhost:4777>, or <http://localhost:4777/?demo=1> for the demo. On Windows, `agent_office/open.cmd`
does the same. It was made on Windows: the server and page run anywhere Node does, but the setup steps use `setx`
and `%LOCALAPPDATA%`. On macOS or Linux, put the same variables in your shell profile. The office reads Claude Code's transcripts on that PC and shows the projects in `agent_office/floors.json`.

To share one building between several PCs, host the hub on any machine with Docker and connect each PC to
it. `agent_office/README.md` says how, and how to add a project: open it in Claude Code and say **add this project to the
hub**.

## Change a team

Edit the files in `businesses/<name>/`, then run `node install.js <name>`. Don't edit the installed copies: the
installer stops if it finds one changed. Start a new Claude Code session afterwards, so it loads the new roles.

To keep a new project's team here:

1. Add its name and folder to `businesses.json`. The folder has to be a git repo.
2. Make `businesses/<name>/` by copying `building/`, then rewrite the files for that project. Role files are named
   `bodian-<role>.md`.
3. Give it a floor: add it to `agent_office/floors.json` for a new hub, or to a running hub with `add_project`.
4. Run `node install.js <name>`.

## Keys

The DeepSeek worker reads `DEEPSEEK_API_KEY` and the reviewer reads `OPENROUTER_API_KEY` from the environment. Keys never go
in the repo. The hub makes its own token on first start and keeps it in its data folder.

## Privacy

The building shows task titles, tool names, short file paths and models. It never shows prompts, replies, file contents
or command text, and things that look like secrets are masked. Reading it needs no login, so keep it on your own
network. More in `agent_office/README.md`.

## Test

`node --test`

## Licence

Apache 2.0: see `LICENSE` and `NOTICE`. If you share a copy or build on it, keep the `NOTICE` file with it.
