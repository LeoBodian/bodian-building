# Bodian Building: an agentic office

A little office building for your AI teams. Each project gets a floor, and each floor is a 3D office where you can watch
its Claude Code team at work: who was handed which task, what each one is doing right now, and on which model.

Floors come in looks to suit the company: an ant farm, a beehive, a treehouse, a burrow, a laundry, a witches' studio,
a building site and a few plainer ones. People dress for their floor, and every project can furnish its own.

![A studio floor with departments, each with its own area and sign](docs/screenshots/witches.png)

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
| `worker.js` | Runs one worker in a temporary copy of the project's committed code, on your Claude login, OpenRouter, DeepSeek or another endpoint, and returns a report and a patch. `deepseek_worker.js` is its old name |
| `reviewer.js` | A second opinion on a branch from another company's model (OpenRouter, OpenAI, DeepSeek or your own endpoint). Reads only. `codex_review.js` is its old name |
| `antigravity_worker.js` | Gives a job to Gemini through Google's `agy` command line, in a folder of copies |
| `.github/agents/TEAM.md` | The house rules for working on this repo |

The idea of the teams: a strong model leads and checks, and cheaper workers do most of the work. Which ones is up to you:
see Workers and reviewers below.

## Try it

You need Node 24 and git. Nothing to install: it uses Node's standard library and a vendored copy of three.js.

```sh
node agent_office/server.js
```

Then open <http://localhost:4777>, or <http://localhost:4777/?demo=1> for the demo. On Windows, `agent_office/open.cmd`
does the same. It was made on Windows: the server and page run anywhere Node does, but the setup steps use `setx`
and `%LOCALAPPDATA%`. On macOS or Linux, put the same variables in your shell profile. The office reads Claude Code's transcripts on that PC and shows the projects in `agent_office/floors.json`.

To share one building between several PCs and people, host the hub on any machine with Docker and connect each PC to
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

## Workers and reviewers

A team can give its smaller jobs to cheaper workers, and ask another company's model for a second opinion. You pick
where they run. Nothing here is required: with none of it set up, the team still works with Claude Code's built-in
subagents.

### Where a worker can run

| Where | What you need | Command | Limits |
|---|---|---|---|
| Claude Code's built-in subagents (Haiku, Sonnet, Opus, Fable) | Your Claude account | Use the `bodian-<role>` subagent from Claude Code | Sees uncommitted work and has a shell. Uses your Claude plan |
| Your Claude login, as a separate process | Your Claude account; Claude Code installed and logged in | `node worker.js <role> <brief> --provider claude` | No shell, committed files only. Default model `haiku`; pick another with `--model` |
| OpenRouter | An OpenRouter key and the model you want | `node worker.js <role> <brief> --provider openrouter --model <slug>` | OpenRouter only promises Claude Code works with Anthropic models. Other models are allowed, but untested here |
| DeepSeek API | A DeepSeek key | `node worker.js <role> <brief> --provider deepseek` | Models `deepseek-flash` and `deepseek-v4-pro`; DeepSeek refuses other names |
| Any other Anthropic-compatible endpoint | `WORKER_BASE_URL` and `WORKER_API_KEY` | `node worker.js <role> <brief> --provider custom --model <name>` | You check it speaks Claude Code's protocol |
| Google Antigravity | The `agy` command line, logged in to your Google account | `node antigravity_worker.js <folder> <brief>` | Works in a folder of copies you make, in Antigravity's sandbox. Has a shell. Not tested against every `agy` version |
| ChatGPT account through OpenAI's Codex CLI | A ChatGPT account and the Codex CLI | Not included | A worker you can add. We have not written or tested one |

Reviewers read a diff and the committed files and write a report. They use the OpenAI-compatible chat API:

| Where | What you need | Command | Limits |
|---|---|---|---|
| OpenRouter | An OpenRouter key; model id from <https://openrouter.ai/models> | `node reviewer.js <base> <branch> [brief] --provider openrouter --model <id>` | Prints a cost, because OpenRouter returns one |
| OpenAI | An OpenAI API key | `... --provider openai --model <name>` | Prints tokens only |
| DeepSeek API | A DeepSeek key | `... --provider deepseek --model <name>` | Prints tokens only |
| Any OpenAI-compatible endpoint | `REVIEWER_BASE_URL` and `REVIEWER_API_KEY` | `... --provider custom --model <name>` | Prints tokens only |

The worker's provider is `--provider`, else `WORKER_PROVIDER`, else `deepseek` if `DEEPSEEK_API_KEY` is set, else
`claude`. Its model is `--model`, else `WORKER_MODEL`, else the provider's default (`custom` has none). The reviewer's
provider is `--provider`, else `REVIEWER_PROVIDER`, else the first of OpenRouter, OpenAI and DeepSeek whose key is set; its
model is `--model` or `REVIEWER_MODEL`, with no default. `deepseek_worker.js` and `codex_review.js` still work: they run
the new scripts with the old choices.

Run them from the project's folder. Whatever a worker or reviewer reads is sent to the provider you chose, so choose one
you are allowed to send the code to. Workers get a temporary copy of the committed files, so ignored files such as `.env`
are not there; keys and tokens are removed from their environment; they are read-only unless you add `--edit`, which
returns a patch for you to apply.

### Setup, and what each provider reads

Set a variable once, and do not type a key into a command line: it stays in your shell history and shows in process
lists. Ask for it at a prompt instead. On Windows (then open a new terminal), in PowerShell:

```powershell
[Environment]::SetEnvironmentVariable('DEEPSEEK_API_KEY', (Read-Host 'key'), 'User')
```

On macOS or Linux, for the current terminal, and for good in a profile file that only you can read (`chmod 600`):

```sh
read -rs DEEPSEEK_API_KEY && export DEEPSEEK_API_KEY
```

Use the variable name from the table for the provider you chose. Settings that are not secret, such as a model or a
`WORKER_BASE_URL`, can go on the command line (`setx` or `export`).

| Provider | Variables read |
|---|---|
| `claude` | none: run `claude` once and log in |
| `deepseek` | `DEEPSEEK_API_KEY` |
| `openrouter` | `OPENROUTER_API_KEY` |
| `custom` (worker) | `WORKER_BASE_URL`, `WORKER_API_KEY`, `WORKER_MODEL` |
| `openai` (reviewer) | `OPENAI_API_KEY` |
| `custom` (reviewer) | `REVIEWER_BASE_URL`, `REVIEWER_API_KEY` |
| `agy` | none: log in to `agy`; optional `AGY_BIN`, `AGY_MODEL` |

Also optional: `BODIAN_WORK_DIR` (where workers' temporary copies go; default the system's temp folder), `WORKER_PROVIDER`, `WORKER_MODEL`, `REVIEWER_PROVIDER`, `REVIEWER_MODEL`, and `CLAUDE_BIN` if the `claude`
program is not where the script looks. For `openrouter`, Claude Code is pointed at `https://openrouter.ai/api` (not
`/v1`) with the key as its auth token and `ANTHROPIC_API_KEY` set empty; the script does that for you. Keys are never
written to the repo or printed.

### What a provider learns

- Everything a worker or reviewer reads goes to the provider. That includes, from Claude Code itself, the path of the temporary
  copy (on Windows the default one contains your user name) and a Claude Code device id. To keep the user name out of the
  path, set `BODIAN_WORK_DIR` to a neutral folder such as a short folder you made for it. The device id cannot be turned off here.
- The reviewer asks OpenRouter not to keep your prompts (`data_collection: deny`). **The worker does not**: Claude Code
  does not send that setting. If it matters, set your data policy in your OpenRouter account's privacy settings.
- The worker follows a provider's redirect without asking, and Claude Code offers no way to turn that off here: a redirect
  would send the same request, including your code, to another host. The reviewer refuses redirects. Use an endpoint you trust.
- If a provider answers 401 or 403, the worker stops at once and says the key was refused. Other errors are retried by
  Claude Code until the time limit (`--minutes`).
- A worker never uses the project's own `.claude` settings: that folder is removed from its copy, and only your working
  tree's role files and rules are put in. So a committed settings file or hook cannot redirect a key or run a command.

### What we use, and why

This is our own way of working. It is a recommendation, not a requirement; use what fits your accounts and budget.

- **DeepSeek V4.1 Flash as the cheap default worker.** Most jobs (reading, listing, first drafts, small edits) do not need
  a big model, and it costs little.
- **Opus for QA and security.** The check that says "this is safe to ship" should be the strongest model you have.
- **Sonnet for built-in jobs that need a shell**, a browser, or uncommitted work: the separate-process workers cannot do those.
- **Fable for design judgement**, where something is judged by eye.
- **A second-opinion reviewer on another company's model.** A different model has different blind spots from the one that
  wrote the change.

The example team's `CLAUDE.md` tells its Lead to use whichever workers its owner set up, and suggests these as the default.

## Keys

Keys come from the environment, as above, and never go in the repo. The hub makes its own token on first start and keeps it
in its data folder.

## Privacy

The building shows task titles, tool names, short file paths and models. It never shows prompts, replies, file contents
or command text, and things that look like secrets are masked. Reading it needs no login, so keep it on your own
network. More in `agent_office/README.md`.

## Test

`node --test`

## Licence

Apache 2.0: see `LICENSE` and `NOTICE`. If you share a copy or build on it, keep the `NOTICE` file with it.
