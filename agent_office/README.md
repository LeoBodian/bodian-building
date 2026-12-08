# The hub

One office building with a floor for each project. Each floor is a 3D office that shows that project's AI team at work:
which task went to whom, what each one is doing now, and on which model.

**Open it:** once it is hosted (see below), any device on your network opens it at that address. On a PC,
double-click `open.cmd` (or run `node agent_office/server.js`) and go to <http://localhost:4777>; that also sends this
PC's work to the hub. Add `?demo=1` to either address to see a made-up day; a red banner marks it.
To try a copy without reporting anywhere, start it with `node agent_office/server.js --hub none`: an empty `BODIAN_HUB_URL` does
not stop it, because it falls back to the user's environment.

- The building on the left lists the floors, ground floor at the bottom. A window lights up in the colour of the model
  working at that desk. Click a floor to go there; `/#<id>` opens straight on that floor.
- Each desk is a role. The screen badge and the label's edge show the model's colour.
- A folder flies from the Lead when work is handed out, and back when it ends: a tick for finished, a cross for not.
- Round badges rising from a desk are tool calls that really finished: reading, searching, editing, running.
- Helpers that have no desk on that floor walk in through the door and sit at the grey desks (two at most; the task list shows all of them).
- Notes that an AI pinned to the floor's board show above the tasks.
- Click a desk or a task for details. Scroll to zoom, drag to move, double-click to reset.
- A floor whose roles name a department (see below) is laid out in areas: each department has its own rug colour, low
  partitions and a sign with its name, and its desks inside. The Lead keeps a place at the back, QA keeps its glass corner
  inside its department (Quality), and the visitors' desks and the door are at the front. A strip of buttons at the top
  of the room shows each department and how many of its roles are working now; click one to zoom to that area, and
  click it again (or double-click the room) to see the whole floor. The task list and desk details say the department.
  On a phone the whole floor is shown with its desks as dots; tap a department to zoom in until the names fit.

## Adding a project

On a PC that is connected to the hub (see below), open the project in Claude Code and say: **add this project to the
hub**.

1. **Start a new Claude Code session** in the project's folder. Every project on a connected PC has the hub's tools
   (`bodian-hub`), but only in sessions started after the PC was connected.
2. **Ask it to add the project.** You can name the team yourself: "add this project to the hub with a developer, a
   designer and QA". If you don't, Claude picks roles from what it sees in the project: up to 18, besides the Lead.
3. **The floor appears** in the building within a second, and Claude gets the starter team files (a `CLAUDE.md` section
   and one `.claude/agents/bodian-<role>.md` for each role) to write into the project.
4. **Keep the office open** on the PC that has the project (`open.cmd`). That is what reads the project's Claude
   sessions and sends the work to the hub, within ten seconds. Without it the floor is there but says "Nobody
   reporting yet".

To change a floor later, ask the same way: "rename our floor on the hub", "add an ops role to our team", "post a note
to our floor that the deploy is done". Removing a floor asks for the floor's id twice.

**A project that already has a floor, worked on from another folder** (a second PC, a second clone): say "add this
folder to the `<name>` floor on the hub" instead of adding a new project. Both folders' work then shows on that floor.

**A project on another PC:** connect that PC first, as below. It also needs a copy of this repo, to run `open.cmd`, and
has to be on the same network: the hub cannot be reached from the internet.

The tools, for any AI that has been connected (seven in all, so it fits models that stop at 128 tools):

| Tool | What it does |
|---|---|
| `list_projects` | Every floor, its team, and what is going on there now |
| `project_status` | One floor in detail: tasks, models, notes |
| `add_project` | Builds a floor: a name, the project's folder, and up to 18 roles, each with an optional department |
| `update_project` | Changes a floor's name, description, colours, furniture, team or folders |
| `remove_project` | Takes a floor out. It asks for the id twice |
| `post_note` | Pins a short note to a floor's board |
| `team_files` | The starter team files for a floor |

### Teams and departments

Each role in a team has a `role` (a short lower-case word), and optionally a `name`, a `job`, a `model` and a `dept`.
A team has 18 roles at most besides the Lead. `dept` is a short text of up to 24 characters, such as `Art` or
`Production & Design`; it is cleaned and cut like the other fields. Roles whose `dept` reads the same, whatever its
capitals, share an area. Rules of thumb:

- No role names a department: the floor is the one open room of 14 by 10, as before, for up to nine roles. A bigger team
  gets one area called Team. A saved list from before
  departments loads unchanged.
- At least one does: the floor becomes areas, from one to about six departments with one to about five desks each, in
  a room that grows to fit (an 18-role studio is about 25 by 17). A role with no `dept` goes to an area called Team,
  except QA, which joins a department called Quality, QA or Test if there is one.
- People also wear something of their company, by the floor's colours: hats and scarves for `witches`, aprons, towels and
  bandanas for `laundry`, vests, hard hats and badges for `hub`. The themes are named for the demo's companies; any floor
  can take any of them: antennae and neckerchiefs for `antfarm`, beekeeper hats and striped jumpers for `beehive`, leaf
  crowns and explorer hats for `treehouse`, bobble hats, knitted scarves and long ears for `burrow`. The pieces are
  `PIECES` in `public/floors.js`, and who wears what is `wearOf` there; `public/people.js` draws them.
- Roles the page has no look for get a steady made-up one. Looks exist for developer, ui, qa, assistant, ops,
  artist, rules, 3d, tester, sound, designer, writer, art-director, vfx, level, ai, release, marketing, netcode, data
  and reviewer, among others.

### Furnishing a floor

Each project can furnish its own floor. In that project, say something like: **furnish our floor on the hub: a teal sofa
and a fish tank near the Lead, and a neon sign that says "Fresh & clean"**. Or just "furnish our floor to suit the
project", and Claude chooses.

- There are 43 things to choose from, up to 16 on a floor: sofas, shelves, an arcade machine, table tennis, a cat,
  posters and signs with a few words on them. They come in 12 colours. The list is `public/decor.js`.
- Claude says what and what it should be near: the Lead, the door, a side of the room, a role or a department. The hub
  finds a free spot that blocks no desk or path and hides nobody. If there is no room, it says so and changes nothing.
- When the team changes, the furniture finds new spots by itself. What has no room for now comes back when it fits.
- An open floor that has chosen nothing keeps what comes with its colours, such as the laundry's washing machine, the
  ant farm, the beehive, the hammock or the glowing mushroom.
- A new kind of thing needs a line in `public/decor.js` and a drawing in `public/props.js`.

### Builder mode

Press **Builder** at the top right to change a floor by hand. Until then the office looks the same as ever.

- **People:** pick someone in the list or click them in the room. Change the name on the desk, the job, the usual model,
  the shirt, hair and skin colours, and what they wear: up to 4 pieces, from every theme, with or without their role's own
  outfit. "What the theme gives this role" goes back to the usual outfit. The Lead can change colours and outfit.
- **Furniture:** add things, take them away, choose their colour, their words and what they stand near. Drag a thing in
  the room to pin it where you drop it: it goes to the nearest free spot, so nobody is hidden. **Auto arrange** lets
  everything go and tidies it into groups (seats at the front, games and the kitchen at the right, tall things at the
  back); it uses the hub's own rules, not an AI.
- The room shows each change at once. **Save** sends the whole floor to the hub through `update_project`, with the same
  checks as when Claude changes a floor. It asks for the hub's token once (the file `data/token` on the server) and keeps
  it in that browser only; "Forget the token on this browser" removes it. In the demo nothing is saved.
- On a PC that reports to a hub, the office passes the save on to the hub with the token that was typed, never the PC's own.

### Connecting Claude Code on a PC

Once per PC, with the token from the server (`data/token` in the hub's folder), and your hub's address in place of
`192.168.1.20:4777`:

```bat
setx BODIAN_HUB_URL http://192.168.1.20:4777
setx BODIAN_HUB_TOKEN <token>
claude mcp add --scope user --transport http bodian-hub http://192.168.1.20:4777/mcp --header "Authorization: Bearer <token>"
```

The first two lines make `open.cmd` report to the hub. The third gives Claude Code the tools in every project on that
PC. Anything else that speaks MCP over HTTP connects the same way: `POST /mcp` with the `Authorization` header.

## Where it gets its information

| Who | Read from |
|---|---|
| The Lead and built-in subagents | Claude Code's own transcripts in `~/.claude/projects/`, on the PC that has the project |
| Workers and the reviewer, on any provider | Small logs they write to `%LOCALAPPDATA%\bodian-agent-office\runs`, kept 7 days |
| Floors, teams and notes | The hub's own list, `data/floors.json` on the server, changed only through the tools |

A PC reads the transcripts of every floor whose folder is on it, for the last 24 hours, and sends the hub the finished
picture of each: never the transcripts. A floor nobody is sending says so. Agents in other tools, such as Copilot,
keep no log it can read, so they do not appear.

The transcript format is internal to Claude Code. If an update changes it, the office may show less until `core.js` is
adjusted; it does not affect the agents. `/api/health` says what is being read and which PC last reported each floor.

"Lost contact" means a worker's process has gone, or a subagent has been silent for an hour. "No signal" means it is
quieter than it should be. Both are guesses from silence; everything else is recorded.

## Without the hub

`open.cmd --hub none` (or a PC without `BODIAN_HUB_URL`) keeps everything on that PC: its own list of floors, started
from `floors.json` and kept in `%LOCALAPPDATA%\bodian-agent-office\hub`, with its own token there and its own `/mcp`.

## Hosting it

Any always-on machine with Docker will do: a small server, a NAS, a container on a home lab. Pick a folder for it,
such as `/opt/stacks/agent-office/`.

To install or update it, copy `server.js`, `core.js`, `registry.js`, `mcp.js`, `run_log.js`, `floors.json`, `public/`
and `vendor/` into `app/` in that folder and `hosting/compose.yaml` into the folder itself. Beside it, put a `.env`
with `HUB_ADDRESS=<that machine's address>:4777`. Make sure `data/` belongs to user 1000, then run `docker compose up -d --force-recreate` there. The list of floors and the
token in `data/` are kept. To remove it, run `docker compose down` and delete that folder.

## Privacy and safety

- Reading the building needs no login: anyone on that network can see the task titles, file names and models. Do not
  forward the port to the internet.
- Everything that changes something needs the token: the tools, a PC's report, and the list with the folders in it.
  The token is made on the server's first start. Whoever has it can add and remove floors and post notes, and nothing more:
  the hub cannot run anything, and cannot reach a PC or a project.
- A PC's own office listens on that PC only. Its `/mcp` only passes a call on to the hub, with the token the caller
  sent: it never adds the PC's own token.
- Builder mode keeps the token in the browser's local storage. Use it on your own computer, and forget it there when done.
- It shows task titles, tool names, short file paths and the one-line description of a command. It does not show
  prompts, replies, file contents or command text, and the page never shows a project's folder. Things that look like
  secrets are masked, in tasks and in notes, as a second line of defence.
- It works offline. `vendor/` holds the unmodified three.js 0.187.0 build (MIT); the test checks its hash.

## Test

`node --test`
