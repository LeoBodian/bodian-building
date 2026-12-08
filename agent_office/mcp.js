// The hub's tools, for any AI that has been given the token: read the building, add a project as a new floor, change
// a team, leave a note. Speaks MCP over plain HTTP: one JSON request in, one JSON answer out, nothing kept between.
//
// Seven tools. Some models stop working past 128 tools across everything they are connected to, so keep this short.
"use strict";
const { Refused, MODELS, MAX, furniture } = require("./registry");
const { COLORS, MAX_DECOR, MAX_TEXT, PLACES, PROPS } = require("./public/decor.js");
const { clip } = require("./core");
const { MAX_WEAR, PIECES } = require("./public/floors.js");

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const ACTIVE = new Set(["assigned", "working", "stalled"]);
const LEAD = {
  working: "working", thinking: "thinking", supervising: "waiting for the team", idle: "ready for the owner", away: "quiet for a while",
  offline: "no session found", "needs-owner": "waiting for the owner's answer",
};

const project = { type: "string", description: "The floor's id or name, as list_projects gives it" };
const look = {
  type: "object", additionalProperties: false,
  description: "Optional: how this person looks, usually set in the page's Builder mode. Leave it out to keep the role's own look and the theme's outfit; send it unchanged when changing other things",
  properties: {
    shirt: { type: "string", description: "A colour such as #2f6fde" }, hair: { type: "string" }, skin: { type: "string" },
    wear: { type: "array", maxItems: MAX_WEAR, items: { type: "string", enum: Object.keys(PIECES) }, description: `Up to ${MAX_WEAR} pieces, worn instead of the theme's usual ones. "own" is the role's own outfit: ${Object.entries(PIECES).map(([k, v]) => `${k} (${v})`).join(", ")}` },
  },
};
const team = {
  type: "array", maxItems: MAX.team,
  description: `The specialists on this floor, ${MAX.team} at most. The Lead (the main Claude session) is always there and is not listed. Pick roles from what the project actually needs. For a team of about eight or more, give each role a dept so the floor is laid out in departments.`,
  items: {
    type: "object", required: ["role"], additionalProperties: false,
    properties: {
      role: { type: "string", description: "A short lower-case word: developer, ui, qa, assistant, ops, artist, or one of the project's own" },
      name: { type: "string", description: "The name on the desk. Left out, it is the role with a capital" },
      job: { type: "string", description: "What this role owns, in a few words" },
      dept: { type: "string", description: `Optional department, up to ${MAX.dept} characters, such as Art, Code or Quality. Roles with the same department share an area of the floor with its name on a sign. Leave it out on a small team: one open room` },
      model: { type: "string", enum: MODELS, description: "The model it usually runs on. deepseek is the cheap default; keep qa on opus" },
      look,
    },
  },
};
const decor = {
  type: "array", maxItems: MAX_DECOR,
  description: `The furniture on this floor, ${MAX_DECOR} things at most, chosen to suit the project. Say what and what it should be near; the hub finds a free spot that hides nobody. Every floor also has its desks, plants, coffee bar and whiteboard. Left out, the floor keeps what it has. An empty list clears it. Things: ${Object.entries(PROPS).map(([name, p]) => `${name} (${p.what})`).join(", ")}.`,
  items: {
    type: "object", required: ["prop"], additionalProperties: false,
    properties: {
      prop: { type: "string", enum: Object.keys(PROPS) },
      near: { type: "string", description: `Optional: ${PLACES.join(", ")}, a role on the team, or a department's name` },
      color: { type: "string", enum: Object.keys(COLORS) },
      text: { type: "string", description: `For ${Object.keys(PROPS).filter((name) => PROPS[name].text).join(", ")}: up to ${MAX_TEXT} characters. Everybody on the network can read it` },
      at: { type: "array", minItems: 2, maxItems: 2, items: { type: "number" }, description: "Optional: an exact spot, [x, z] in metres from the room's middle, set by dragging in the page's Builder mode. Keep it when sending the furniture back; leave it out to let near decide" },
    },
  },
};
const TOOLS = [
  {
    name: "list_projects",
    description: "Every floor in the building: the project, its team, and what is being worked on there right now.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "project_status",
    description: "One floor in detail: what the Lead is doing, each task in hand or lately finished with its role and model, and the notes on its board.",
    inputSchema: { type: "object", required: ["project"], additionalProperties: false, properties: { project } },
  },
  {
    name: "add_project",
    description: "Add a project to the hub. This builds a new floor with a desk for the Lead and one for each role in the team (each role may name its department, and the floor is then laid out by department), and the building starts showing the work done in that folder. Returns the team files to write into the project. Use it when the owner asks to add or register a project.",
    inputSchema: {
      type: "object", required: ["name", "folder"], additionalProperties: false,
      properties: {
        name: { type: "string", description: "The project's name, as it should read on the building" },
        about: { type: "string", description: "One line on what the project is" },
        folder: { type: "string", description: "The full path of the project's folder on the PC where Claude Code works on it: your working directory" },
        theme: { type: "string", description: "The floor's colours: laundry, witches, hub, garden, harbour, sunset or slate. Left out, one is picked" },
        team, decor,
      },
    },
  },
  {
    name: "update_project",
    description: "Change a floor: its name, its one-line description, its colours, its furniture, its whole team (including each role's department), or the folders it is worked on in.",
    inputSchema: {
      type: "object", required: ["project"], additionalProperties: false,
      properties: {
        project, name: { type: "string" }, about: { type: "string" }, theme: { type: "string" }, team: { ...team, description: `${team.description} Replaces the whole team.` },
        decor: { ...decor, description: `${decor.description} Replaces all of it, so send the things to keep as well: project_status lists them.` },
        lead: { type: "object", additionalProperties: false, properties: { look }, description: "The Lead's look, as for a role. Send {} to go back to the usual one" },
        add_folder: { type: "string", description: "Another full path where this project is worked on, for example on a second PC" },
        remove_folder: { type: "string" },
      },
    },
  },
  {
    name: "remove_project",
    description: "Take a floor out of the building. The project's own files are not touched. Only when the owner has asked for it.",
    inputSchema: { type: "object", required: ["project", "confirm"], additionalProperties: false, properties: { project, confirm: { type: "string", description: "The floor's id again, to show this is meant" } } },
  },
  {
    name: "post_note",
    description: "Pin a short note to a floor's board for the owner and the other teams to see: something finished, something blocked, something waiting for an answer. Never put a secret, a password or a customer's details in a note.",
    inputSchema: {
      type: "object", required: ["project", "text"], additionalProperties: false,
      properties: { project, text: { type: "string", description: "Up to 280 characters" }, by: { type: "string", description: "Who is writing: Lead, or a role" } },
    },
  },
  {
    name: "team_files",
    description: "The starter team files for a floor, to write into the project's folder: CLAUDE.md and one .claude/agents/bodian-<role>.md for each role.",
    inputSchema: { type: "object", required: ["project"], additionalProperties: false, properties: { project } },
  },
];

// A built-in subagent can only be a Claude model; a role that usually runs on DeepSeek falls back to Sonnet there.
const BUILT_IN = { deepseek: "sonnet", codex: "sonnet", gemini: "sonnet", fable: "opus" };
const CAN_EDIT = (role) => !["assistant", "ops", "qa"].includes(role);

function teamFiles(floor) {
  const workers = floor.team.filter((m) => m.model === "deepseek").map((m) => m.role);
  const files = floor.team.map((m) => ({
    path: `.claude/agents/bodian-${m.role}.md`,
    text: [
      "---",
      `name: bodian-${m.role}`,
      `description: ${JSON.stringify(`Use when: the work belongs to ${m.name} on ${floor.name}${m.job ? ` - ${m.job}` : ""}.`)}`,
      `tools: ${CAN_EDIT(m.role) ? "Read, Grep, Glob, Edit, Write, Bash, PowerShell" : "Read, Grep, Glob, Bash, PowerShell"}`,
      `model: ${BUILT_IN[m.model] ?? m.model}`,
      "---",
      "",
      `You are ${m.name} on the ${floor.name} team${m.job ? `: ${m.job}` : ""}. Read \`CLAUDE.md\` first and follow it.`,
      "",
      "Execute the brief you were given. If it is silent on something that changes behaviour, stop and report the",
      `question instead of choosing. ${CAN_EDIT(m.role) ? "Do not commit, push, deploy or touch production." : "You look and report; you do not change anything."}`,
      "",
      "Your final message is all the Lead sees. Include the files changed, the commands run with their real output, and",
      "what you did not check.",
      "",
    ].join("\n"),
  }));
  files.unshift({
    path: "CLAUDE.md",
    text: [
      "## Claude Code team",
      "",
      `This project has a floor in Bodian Building (\`${floor.id}\`). The main Claude Code session is the Lead. If you`,
      "are a subagent, this section is not your role: follow your own file.",
      "",
      "- Do small or single-file work directly. Delegate when the work is sizeable or splits into independent parts.",
      ...(workers.length ? [
        "- Use the workers the owner has set up (see Workers in the Bodian Building README); our suggestion is DeepSeek V4.1 Flash,",
        "  to save cost. Write the brief to a file in the scratchpad, then run",
        `  \`node <path to bodian-building>/worker.js <${workers.join("|")}> <brief-file> [--provider <name>] [--edit] [--ref <branch>]\``,
        "  from this folder (allow 10 minutes). They see only committed files, have no shell, and return a report;",
        "  `--edit` also returns a patch. Read the patch, `git apply` it, and run the tests yourself.",
      ] : []),
      "- Use the built-in `bodian-*` subagents when the job needs a shell or uncommitted work.",
      "- The office shows a task by the `description` of an Agent call and the first line of a worker brief, so make",
      "  those say what the task is.",
      "- Use the `bodian-hub` tools to see the other floors, and `post_note` to tell the owner something is done or stuck.",
      "- Never have two agents editing the same file at once.",
      "- Committing, pushing and deploying need the owner's go-ahead.",
      "",
    ].join("\n"),
  });
  return files;
}

function filesText(floor) {
  const files = teamFiles(floor);
  return [
    `Team files for ${floor.name}. Write each one into the project's folder${floor.folders[0] ? ` (${floor.folders[0]})` : ""}.`,
    "If CLAUDE.md already exists, add this section to it instead of replacing it. Do not overwrite a role file that is already there without asking.",
    "Rewrite the role files for the project: say what each role owns, what it must read first, and what it must never do.",
    "A new Claude Code session is needed before the roles can be used.",
    ...files.map((f) => `\n===== ${f.path} =====\n${f.text}`),
  ].join("\n");
}

function teamLine(floor) {
  return floor.team.length ? floor.team.map((m) => `${m.role} (${m.dept ? `${m.dept}, ` : ""}${m.model})`).join(", ") : "the Lead only";
}

function decorLine(floor) {
  const { placed, left } = furniture(floor);
  const chosen = floor.decor ? JSON.stringify(floor.decor) : `${placed.map((p) => p.prop).join(", ") || "nothing extra"} (nothing chosen; this comes with the colours)`;
  return `${chosen}${left.length ? `. No room at the moment for: ${left.map((i) => i.prop).join(", ")}` : ""}`;
}

// Masking and cleaning take long on a very long text, and everybody waits meanwhile. Nothing the tools take is long, so
// this looks at what came in before anything else does: how long each text is, how much there is in all, and that
// there is no list where a text belongs, which would be joined into one long text later.
const MAX_STRING = 1000;
const MAX_CALL = 10000;
// What may hold a list or an object, by the field it is in: a team's people, their looks and what they wear, a floor's
// things and their spots, the Lead's look. Anything else must be text.
const NESTED = { "": ["team", "decor", "lead"], team: ["look"], decor: ["at"], lead: ["look"], look: ["wear"] };
function checkSize(input) {
  let sum = 0;
  const big = () => new Refused(`nothing was changed: a text can have ${MAX_STRING} characters at most, and a whole call ${MAX_CALL}`);
  const text = (value) => {
    sum += typeof value === "string" ? value.length : 1;
    if (sum > MAX_CALL || (typeof value === "string" && value.length > MAX_STRING)) throw big();
  };
  const fields = (object, lists) => {
    for (const [key, value] of Object.entries(object)) {
      sum += key.length;
      text(value);
      if (value === null || typeof value !== "object") continue;
      if (!lists.includes(key)) throw new Refused(`nothing was changed: ${clip(key.slice(0, 40), 40)} must be text`);
      // A list holds texts, numbers or objects of its own kind; an object, its own fields. What has the wrong shape is
      // refused further on.
      const inner = NESTED[key] ?? [];
      if (!Array.isArray(value)) fields(value, inner);
      else for (const item of value) { text(item); if (item && typeof item === "object") fields(item, inner); }
    }
  };
  fields(input, NESTED[""]);
}

function workLine(view) {
  if (!view?.state) return "nobody is reporting this floor yet";
  const { lead, counts } = view.state;
  return `${counts.active} working, ${counts.done} finished, ${counts.problems} problems in 24 hours; Lead ${LEAD[lead.status] ?? lead.status}${view.offline ? " (the PC has stopped reporting; this is its last picture)" : ""}`;
}

function taskLine(task) {
  const doing = task.doing ? `, now ${[task.doing.tool, task.doing.target].filter(Boolean).join(" ") || "thinking"}` : "";
  return `- [${task.status}] ${task.role} on ${task.model.name}: ${task.title}${doing}`;
}

// `state()` is the same picture the page gets; `address` is what people type to open the building.
function createMcp({ registry, state, address = "", version = "1" }) {
  const url = address ? `http://${address}` : "the hub";
  const view = (floor) => state().floors.find((f) => f.id === floor.id);

  const call = {
    list_projects() {
      const { floors } = registry;
      if (!floors.length) return `The building at ${url} has no floors yet. add_project builds the first one.`;
      return [`${floors.length} floor${floors.length === 1 ? "" : "s"} in the building at ${url}, ground floor first:`, ...floors.map((f, i) => (
        `\n${i + 1}. ${f.id}: ${f.name}${f.about ? ` - ${f.about}` : ""}\n   Team: ${teamLine(f)}\n   Now: ${workLine(view(f))}`
      ))].join("\n");
    },
    project_status({ project: which }) {
      const floor = registry.find(which);
      const seen = view(floor);
      const tasks = seen?.state?.tasks ?? [];
      const live = tasks.filter((t) => ACTIVE.has(t.status));
      const past = tasks.filter((t) => !ACTIVE.has(t.status)).slice(0, 10);
      const lead = seen?.state?.lead;
      return [
        `${floor.name} (${floor.id})${floor.about ? `: ${floor.about}` : ""}`,
        `Open it: ${url}/#${floor.id}`,
        `Team: ${teamLine(floor)}`,
        `Furniture: ${decorLine(floor)}`,
        `Folders: ${floor.folders.join(", ") || "none, so no PC can report it yet; update_project with add_folder"}`,
        `Now: ${workLine(seen)}`,
        lead?.doing ? `Lead is using ${[lead.doing.tool, lead.doing.target].filter(Boolean).join(" ")}` : "",
        `\nIn hand (${live.length}):`, ...(live.length ? live.map(taskLine) : ["- nothing"]),
        `\nLately finished (${past.length} shown):`, ...(past.length ? past.map(taskLine) : ["- nothing in the last 24 hours"]),
        `\nNotes (${floor.notes.length}):`, ...(floor.notes.length ? floor.notes.map((n) => `- ${new Date(n.at).toISOString().slice(0, 16).replace("T", " ")} UTC${n.by ? `, ${n.by}` : ""}: ${n.text}`) : ["- none"]),
      ].filter(Boolean).join("\n");
    },
    add_project(input) {
      const floor = registry.add(input);
      return [
        `Built floor ${registry.floors.length}: ${floor.name} (${floor.id}), with ${floor.team.length + 1} desks: the Lead and ${teamLine(floor)}.`,
        `See it at ${url}/#${floor.id}. Work done in ${floor.folders[0]} shows there within a few seconds, as long as that PC is running the office (agent_office/open.cmd).`,
        "", filesText(floor),
      ].join("\n");
    },
    update_project({ project: which, ...changes }) {
      const floor = registry.update(which, changes);
      return `Changed ${floor.name} (${floor.id}). Team: ${teamLine(floor)}. Folders: ${floor.folders.join(", ") || "none"}. Furniture: ${decorLine(floor)}.${changes.team ? " The team changed, so call team_files for role files to match." : ""}`;
    },
    remove_project({ project: which, confirm }) {
      const floor = registry.remove(which, confirm);
      return `Removed the floor ${floor.name} (${floor.id}). The project's own files, in ${floor.folders.join(", ") || "its folder"}, were not touched.`;
    },
    post_note({ project: which, text, by }) {
      const floor = registry.note(which, text, by);
      return `Pinned to the board on ${floor.name}: "${floor.notes.at(-1).text}"`;
    },
    team_files({ project: which }) {
      return filesText(registry.find(which));
    },
  };

  function answer(message) {
    const { id, method, params } = message ?? {};
    const reply = (result) => ({ jsonrpc: "2.0", id, result });
    const fault = (code, text) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message: text } });
    if (message?.jsonrpc !== "2.0" || typeof method !== "string") return fault(-32600, "not a JSON-RPC 2.0 request");
    if (id === undefined) return null; // a notification: nothing to say back
    if (method === "initialize") {
      return reply({
        protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "bodian-hub", title: "Bodian Building", version },
        instructions: `Bodian Building is one office building with a floor for each project and its AI team; people watch it at ${url}. Use list_projects to see every floor, add_project when the owner asks to add a project (pass your working directory as folder, then write the team files it returns), and post_note to leave the owner a short message on a floor's board.`,
      });
    }
    if (method === "ping") return reply({});
    if (method === "tools/list") return reply({ tools: TOOLS });
    if (method === "tools/call") {
      const name = params?.name;
      if (!Object.hasOwn(call, name)) return fault(-32602, `unknown tool: ${clip(String(name).slice(0, 40), 40)}`);
      const input = params.arguments;
      try {
        if (input !== undefined && (input === null || typeof input !== "object" || Array.isArray(input))) throw new Refused("arguments must be an object");
        checkSize(input ?? {});
        return reply({ content: [{ type: "text", text: call[name](input ?? {}) }] });
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        return reply({ content: [{ type: "text", text: error.message }], isError: true });
      }
    }
    return fault(-32601, `unknown method: ${clip(method.slice(0, 40), 40)}`);
  }

  // Returns what to send back: `body` is null when there is nothing to say (202).
  function handle(payload) {
    if (Array.isArray(payload)) {
      const replies = payload.slice(0, 20).map(answer).filter(Boolean);
      return replies.length ? replies : null;
    }
    return answer(payload);
  }

  return { handle, tools: TOOLS };
}

module.exports = { createMcp, teamFiles };
