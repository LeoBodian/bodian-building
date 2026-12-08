// Turns the server's state into the building, the floor being looked at, its labels and its task board.
// All text goes in as text, never as HTML.
import { personOf } from "./people.js";
import { layoutOf, themeOf, tonesOf } from "./floors.js";
import { createBuilding } from "./building.js";
import { createScene } from "./scene.js";
import { createBuilder } from "./builder.js";
import { demoState } from "./demo.js";

const $ = (id) => document.getElementById(id);
const demo = new URLSearchParams(location.search).has("demo");
const MODELS = { opus: "Opus", sonnet: "Sonnet", haiku: "Haiku", fable: "Fable", deepseek: "DeepSeek", codex: "Codex" };
const ACTIVE = new Set(["assigned", "working", "stalled"]);
const TINY = 28; // pixels to a unit of floor, below which labels shrink to dots
const BAD = new Set(["failed", "timeout", "lost", "unstarted"]);
const STATE = {
  assigned: ["Just handed over", ""], working: ["Working", ""], stalled: ["No signal", "warn"], done: ["Finished", "good"], failed: ["Failed", "bad"],
  timeout: ["Ran out of time", "bad"], lost: ["Lost contact", "bad"], cancelled: ["Stopped", ""], unstarted: ["Could not start", "bad"],
};
const LEAD_STATE = {
  working: "Working", thinking: "Thinking", supervising: "Waiting for the team", idle: "Ready for you", away: "Quiet for a while",
  offline: "No session found", "needs-owner": "Needs your answer",
};
const LEAD_AT_WORK = new Set(["working", "thinking", "supervising", "needs-owner"]);
const VERB = { edit: "Editing", read: "Reading", search: "Searching", shell: "Running", delegate: "Handing out work", think: "Thinking", ask: "Asking you", other: "Using" };
const ENGINE = { worker: "DeepSeek worker", subagent: "Claude subagent" };
const NOBODY = {
  lead: { status: "offline", model: { family: "unknown", name: "Model unknown", confirmed: false }, doing: null, lastAt: 0, activity: [] },
  tasks: [], counts: { active: 0, done: 0, problems: 0 }, lastEventAt: 0,
};

let floor = location.hash.slice(1); // the id of the floor being looked at
let state = null; // the whole building, as the server sent it
let def = null; // that floor: its name, its team, its notes
let layout = layoutOf([]); // where its desks, areas and door are
let desks = {}; // its seats, by role
let snapshot = NOBODY; // the work on it
let first = true;
let selected = null; // { desk } or { task }
let office = null;
const known = new Map(); // task id -> { status, steps already shown }
const seats = new Map(); // visiting task id -> hot desk

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { data, ...rest } = props;
  Object.assign(node, rest);
  if (data) Object.assign(node.dataset, data);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  return s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const day = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
// A status this page has never heard of, from a newer office somewhere, must not break it.
const stateOf = (status) => STATE[status] ?? [String(status), ""];
const hasDesk = (role) => role !== "visitor" && Object.hasOwn(desks, role);
// Who sits at a desk on this floor: the team says the name, the job and the usual model.
// In Builder mode the team is the one being changed, so a new name shows at once.
const team = () => (def ? builder.plan(def).team : []);
const who = (role) => personOf(hasDesk(role) ? role : "visitor", team().find((m) => m.role === role));
const visitorName = (task) => (task.agentType === "general-purpose" ? "Visitor" : task.agentType);
// The department a role sits in on this floor, as the layout placed it; empty on a floor without any.
const deptName = (role) => layout.depts.find((d) => d.roles.includes(role))?.name ?? "";
const roleName = (task) => (hasDesk(task.role) ? `${who(task.role).name}${deptName(task.role) ? ` (${deptName(task.role)})` : ""}` : `Visitor (${task.agentType})`);
const modelName = (model) => (model.confirmed || model.family === "unknown" ? model.name : `${model.name} (requested)`);
function doingText(doing) {
  if (!doing) return "";
  const verb = VERB[doing.kind] ?? "Using";
  if (doing.kind === "shell") return doing.target || "Running a command";
  if (doing.kind === "other") return `Using ${doing.tool}`;
  return doing.target ? `${verb} ${doing.target.split("/").pop()}` : verb;
}

// Which task a desk shows: the newest one in hand, else the last one for a while after it ended.
function deskViews(now) {
  const views = [];
  const { lead, tasks } = snapshot;
  views.push({ key: "lead", role: "lead", status: lead.status, kind: lead.doing?.kind, family: lead.model.family, model: lead.model, doing: lead.doing, task: null });
  const recent = (t) => ACTIVE.has(t.status) || now - t.endedAt < (BAD.has(t.status) ? 10 * 60e3 : 45e3);
  for (const { role } of def.team) {
    const mine = tasks.filter((t) => t.role === role);
    const active = mine.filter((t) => ACTIVE.has(t.status));
    const task = active[0] ?? mine.filter(recent).sort((a, b) => b.endedAt - a.endedAt)[0] ?? null;
    views.push({ key: role, role, status: task?.status ?? "idle", kind: task?.doing?.kind, family: task?.model.family ?? "unknown", model: task?.model, doing: task?.doing, task, more: Math.max(0, active.length - 1) });
  }
  const visiting = tasks.filter((t) => !hasDesk(t.role) && recent(t));
  for (const id of seats.keys()) if (!visiting.some((t) => t.id === id)) seats.delete(id);
  for (const task of visiting) {
    const free = [0, 1].find((n) => ![...seats.values()].includes(`visitor-${n}`));
    if (!seats.has(task.id) && free !== undefined) seats.set(task.id, `visitor-${free}`);
    const key = seats.get(task.id);
    if (key) views.push({ key, role: "visitor", status: task.status, kind: task.doing?.kind, family: task.model.family, model: task.model, doing: task.doing, task });
  }
  return views;
}

// What changed since the last snapshot, as things to animate. Opening the page never replays the past.
function changes(views) {
  const folders = [];
  const bubbles = [];
  for (const task of snapshot.tasks) {
    const key = views.find((v) => v.task?.id === task.id)?.key;
    // A hand-off first shows as the Lead's call, then under the worker's own id; that is one folder, not two.
    const before = known.get(task.id) ?? (task.startedAt > 0 ? [...known.values()].find((k) => k.waiting && k.title === task.title && k.role === task.role) : undefined);
    const finished = task.activity.filter((a) => a.ok !== null).map((a) => a.id);
    if (!first && key) {
      if (!before && ACTIVE.has(task.status)) folders.push({ from: "lead", to: key, family: task.model.family });
      if (before && ACTIVE.has(before.status) && !ACTIVE.has(task.status)) folders.push({ from: key, to: "lead", family: task.model.family, result: task.status === "done" ? "done" : "failed" });
      const fresh = finished.filter((id) => !before?.steps.has(id)).slice(-3);
      for (const id of fresh) bubbles.push({ key, kind: task.activity.find((a) => a.id === id).kind });
    }
    if (before?.waiting) before.waiting = false;
    known.set(task.id, { status: task.status, steps: new Set(finished), title: task.title, role: task.role, waiting: task.status === "assigned" });
  }
  const steps = new Set(snapshot.lead.activity.filter((a) => a.ok !== null).map((a) => a.id));
  if (!first) for (const a of snapshot.lead.activity.filter((x) => steps.has(x.id) && !known.get("lead")?.steps.has(x.id)).slice(-3)) bubbles.push({ key: "lead", kind: a.kind });
  known.set("lead", { status: "", steps });
  return { folders, bubbles };
}

const leadText = (lead = snapshot.lead) => (lead.doing ? doingText(lead.doing) : LEAD_STATE[lead.status] ?? String(lead.status));

// The departments of a floor: a sign over each area, and a strip of buttons that take the camera to one.
const signs = new Map();
const chips = new Map();
function drawDepts() {
  const list = layout.depts;
  $("depts").hidden = !list.length;
  $("office").classList.toggle("big", list.length > 1);
  for (const map of [signs, chips]) {
    for (const [key, node] of map) if (!list.some((d) => d.key === key)) { node.remove(); map.delete(key); }
  }
  for (const dept of list) {
    const hex = `#${tonesOf(themeOf(def))[dept.tone].toString(16).padStart(6, "0")}`;
    let sign = signs.get(dept.key);
    let chip = chips.get(dept.key);
    if (!sign) {
      sign = el("span", { className: "dept-sign" });
      signs.set(dept.key, sign);
      $("labels").append(sign);
      chip = el("button", { type: "button", className: "chip", data: { focus: `dept-${dept.key}` } }, el("i"), el("b"), el("span"));
      chip.addEventListener("click", () => office?.focus(dept.key));
      chips.set(dept.key, chip);
      $("depts").append(chip);
    }
    const working = dept.roles.filter((role) => snapshot.tasks.some((t) => t.role === role && ACTIVE.has(t.status))).length;
    sign.textContent = dept.name;
    sign.style.setProperty("--tone", hex);
    chip.style.setProperty("--tone", hex);
    chip.children[1].textContent = dept.name;
    chip.children[2].textContent = working ? `${working} working` : "idle";
    chip.className = `chip ${working ? "busy" : ""}`;
    chip.title = `${dept.name}: ${dept.roles.length} role${dept.roles.length === 1 ? "" : "s"}. Click to zoom to this area; click again to see the whole floor`;
  }
}

const labels = new Map();
function drawLabels(views, now) {
  for (const [key, node] of labels) if (!views.some((v) => v.key === key)) { node.remove(); labels.delete(key); }
  for (const v of views) {
    let node = labels.get(v.key);
    if (!node) {
      node = el("button", { type: "button", className: "label" }, el("b"), el("span", { className: "model" }), el("span", { className: "now" }));
      node.addEventListener("click", () => (builder.on ? builder.pickPerson(v.key) : select({ desk: v.key })));
      labels.set(v.key, node);
      $("labels").append(node);
    }
    const [name, model, doing] = node.children;
    const person = who(v.role);
    name.textContent = (v.role === "visitor" ? visitorName(v.task) : person.name) + (v.more ? ` (+${v.more} more)` : "");
    model.textContent = v.model && v.model.family !== "unknown" ? MODELS[v.model.family] ?? "" : (v.task ? "Model unknown" : "");
    model.hidden = !model.textContent;
    let text = "";
    let tone = "";
    if (v.role === "lead") text = leadText();
    else if (!v.task) text = MODELS[person.usual] ? `Free (${MODELS[person.usual]})` : "Free";
    else if (v.status === "working") text = doingText(v.doing);
    else if (v.status === "stalled") text = `No signal for ${span(now - v.task.lastAt)}`;
    else text = stateOf(v.status)[0];
    if (v.task) tone = stateOf(v.status)[1];
    if (v.status === "needs-owner") tone = "warn";
    doing.textContent = text;
    node.title = [v.task?.title ?? person.job, deptName(v.role)].filter(Boolean).join(" - ");
    node.dataset.model = v.model?.family ?? "";
    node.className = `label ${tone} ${v.task || v.role === "lead" ? "" : "quiet"}`;
  }
}

function card(task, now) {
  const [word, tone] = stateOf(task.status);
  const live = ACTIVE.has(task.status);
  const node = el("button", { type: "button", className: "card", data: { model: task.model.family, focus: `task-${task.id}` } },
    el("strong", { textContent: task.title }),
    el("span", { className: "who" }, `${roleName(task)}, on `, el("em", { textContent: modelName(task.model) })),
    el("span", { className: "foot" },
      el("span", { className: `state ${tone}`, textContent: task.status === "working" ? doingText(task.doing) : word }),
      el("span", { textContent: live ? span(now - task.startedAt) : `took ${span(task.endedAt - task.startedAt)}` })));
  node.addEventListener("click", () => select({ task: task.id }));
  return node;
}

function section(title, tasks, empty, now) {
  return [el("h2", {}, title, el("span", { textContent: String(tasks.length) })), ...(tasks.length ? tasks.map((t) => card(t, now)) : [el("p", { className: "empty", textContent: empty })])];
}

// The floor's name, what it is, and whether anybody is telling us about it.
function floorHead() {
  let trouble = "";
  if (!def.state) trouble = "No computer is reporting this floor yet. Open the office (open.cmd) on the PC that has this project.";
  else if (def.offline) trouble = "The PC that works on this floor has stopped sending. This is its last picture.";
  return [
    el("div", { className: "floor-head" }, el("h2", { textContent: def.name }), def.about ? el("p", { textContent: def.about }) : null),
    trouble ? el("p", { className: "trouble", textContent: trouble }) : null,
  ];
}

function notes() {
  if (!def.notes.length) return [];
  return [el("h2", {}, "On the board", el("span", { textContent: String(def.notes.length) })), el("ul", { className: "notes" }, ...def.notes.toReversed().slice(0, 6).map((n) => (
    el("li", {}, el("p", { textContent: n.text }), el("span", { textContent: [n.by, day(n.at)].filter(Boolean).join(", ") }))
  )))];
}

function board(now) {
  const { tasks } = snapshot;
  const of = (...states) => tasks.filter((t) => states.includes(t.status));
  return [
    ...floorHead(),
    ...notes(),
    ...section("Being worked on", of("working", "stalled"), "Nobody has a task right now.", now),
    ...section("Just handed over", of("assigned"), "Nothing waiting to start.", now),
    ...section("Finished in the last 24 hours", tasks.filter((t) => !ACTIVE.has(t.status)).sort((a, b) => b.endedAt - a.endedAt), "No finished tasks yet.", now),
    el("p", { className: "note", textContent: "Shows Claude Code and its DeepSeek workers, on every PC that has the office open. Agents in other tools, such as Copilot, keep no log this page can read, so they do not appear." }),
  ];
}

function steps(activity) {
  if (!activity.length) return [];
  return [el("h3", { textContent: "Latest steps" }), el("ol", { className: "steps" }, ...activity.toReversed().map((a) => {
    const [word, tone] = a.ok === null ? ["now", ""] : (a.ok ? ["ok", "good"] : ["error", "bad"]);
    return el("li", {}, el("time", { textContent: clock(a.at) }), el("span", { textContent: a.target ? `${a.tool}: ${a.target}` : a.tool }), el("span", { className: `state ${tone}`, textContent: word }));
  }))];
}

function detail(views, now) {
  const view = selected.desk ? views.find((v) => v.key === selected.desk) : null;
  const task = selected.task ? snapshot.tasks.find((t) => t.id === selected.task) : view?.task;
  const role = task?.role ?? view?.role;
  if (!role) return null;
  const back = el("button", { type: "button", className: "back", textContent: "Back to all tasks", data: { focus: "back" } });
  back.addEventListener("click", () => select(null));
  const facts = (rows) => el("dl", { className: "facts" }, ...rows.filter((r) => r[1] !== undefined && r[1] !== "").flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", {}, v)]));
  const person = who(role);
  if (role === "lead") {
    const { lead } = snapshot;
    return [back, el("div", { className: "detail", data: { model: lead.model.family } }, el("h2", { textContent: "Lead" }), el("p", { textContent: person.job }),
      facts([["State", LEAD_STATE[lead.status] ?? lead.status], ["Model", el("em", { textContent: lead.model.name })], ["Doing", doingText(lead.doing)], ["Last seen", lead.lastAt ? clock(lead.lastAt) : "never"]]), ...steps(lead.activity))];
  }
  if (!task) {
    const past = snapshot.tasks.filter((t) => t.role === role);
    return [back, el("div", { className: "detail" }, el("h2", { textContent: person.name }), el("p", { textContent: person.job }),
      facts([["Department", deptName(role)], ["State", "Free"], ["Usually on", MODELS[person.usual] ?? ""]])), ...section("Earlier tasks", past, "None in the last 24 hours.", now)];
  }
  const d = task.details ?? {};
  return [back, el("div", { className: "detail", data: { model: task.model.family } }, el("h2", { textContent: task.title }),
    facts([
      ["Sent to", roleName(task)], ["Department", deptName(role)], ["Model", el("em", { textContent: modelName(task.model) })], ["Runs as", ENGINE[task.engine]], ["State", stateOf(task.status)[0]],
      ["Doing", doingText(task.doing)], ["Started", clock(task.startedAt)], [ACTIVE.has(task.status) ? "Running for" : "Took", span((task.endedAt ?? now) - task.startedAt)],
      ["Tool calls", String(task.toolCount)], ["Access", d.mode], ["Turns", d.turns && String(d.turns)],
      ["Tokens", d.tokensIn && `${d.tokensIn.toLocaleString()} in, ${d.tokensOut.toLocaleString()} out`], ["Refused tools", d.denied], ["Patch", d.patch],
    ]), ...steps(task.activity))];
}

function select(what) {
  selected = what;
  render();
  $("side").scrollTop = 0;
}

// What the building shows for each floor: a window for each desk, lit in the colour of the model at work there.
function buildingFloors(now) {
  return state.floors.map((f) => {
    const s = f.state ?? NOBODY;
    const windows = [{ name: "Lead", family: s.lead.model.family, lit: LEAD_AT_WORK.has(s.lead.status) }, ...f.team.map((m) => {
      const task = s.tasks.find((t) => t.role === m.role && ACTIVE.has(t.status));
      return { name: m.name, family: task?.model.family ?? "unknown", lit: Boolean(task) };
    })];
    let [text, tone] = [LEAD_STATE[s.lead.status] ?? "", ""];
    if (!f.state) [text, tone] = ["Nobody reporting yet", "off"];
    else if (f.offline) [text, tone] = ["Not sending", "off"];
    else if (s.lead.status === "needs-owner") [text, tone] = ["Needs your answer", "warn"];
    else if (s.counts.active) [text, tone] = [`${s.counts.active} working`, "busy"];
    return { id: f.id, name: f.name, about: f.about, windows, text, tone, fresh: now - f.createdAt < 20 * 1000 };
  });
}

let laidFor = "";
let drawnSide = "";
function render(update = { folders: [], bubbles: [] }) {
  if (!state) return;
  const now = Date.now();
  building.update(buildingFloors(now), floor);
  let nodes = [el("p", { className: "empty", textContent: "The building has no floors yet. Ask Claude in a project to add it to the hub." })];
  let views = [];
  if (def) {
    views = deskViews(now);
    if (update === "diff") update = changes(views);
    nodes = (selected && detail(views, now)) || board(now);
  }
  drawDepts();
  drawLabels(views, now);
  // Rebuild only when something reads differently, and keep keyboard focus on the same card.
  // Builder mode draws its own panel there.
  const wrap = el("div", {}, ...nodes.filter(Boolean));
  if (builder.on) drawnSide = "";
  else if (wrap.innerHTML !== drawnSide) {
    drawnSide = wrap.innerHTML;
    const focus = document.activeElement?.dataset?.focus;
    $("side").replaceChildren(...wrap.childNodes);
    if (focus) [...$("side").querySelectorAll("[data-focus]")].find((n) => n.dataset.focus === focus)?.focus({ preventScroll: true });
  }
  if (!def) return;
  $("last").textContent = snapshot.lastEventAt ? `${def.name}: last activity ${span(now - snapshot.lastEventAt)} ago. Lead: ${leadText()}` : `${def.name}: no activity in the last 24 hours`;
  const level = state.floors.indexOf(def);
  const plan = builder.plan(def);
  office?.update({
    desks: views, counts: snapshot.counts, still: !$("motion").checked, first, ...(update === "diff" ? {} : update),
    floor: { id: def.id, level, name: def.name, theme: themeOf(def), team: plan.team, decor: plan.decor, lead: plan.lead, key: JSON.stringify([def.name, def.theme, plan.team, plan.decor, plan.lead]) },
  });
  first = false;
}

// Arriving on a floor is like opening the page: it shows what is going on now and replays nothing.
function arrive(id) {
  floor = id;
  known.clear();
  seats.clear();
  selected = null;
  first = true;
  $("side").scrollTop = 0;
}

function goTo(id) {
  if (id === floor || !state?.floors.some((f) => f.id === id)) return;
  if (!builder.canLeave()) { history.replaceState(null, "", `#${floor}`); return; }
  history.replaceState(null, "", `#${id}`);
  arrive(id);
  receive(state);
}
addEventListener("hashchange", () => goTo(location.hash.slice(1)));
const building = createBuilding($("building"), { onPick: goTo, onJoin: () => openJoin() });
const builder = createBuilder({ side: $("side"), button: $("build"), demo, onChange: () => { drawnSide = ""; render(); } });

// "Join this hub": the one sentence to give an AI, with this page's own address. Text only. It belongs on the hub's own
// page: a PC that reports to a hub would give out its own address, and the state only says "ok" or "down", not the hub's
// address, so such a PC hides the buttons (see receive).
const joinBox = $("joinbox");
$("join-say").textContent = `Clone https://github.com/LeoBodian/bodian-building and follow SETUP.md in it to join the hub at ${location.origin}.`;
// Opened from the building's foot on a wide screen, and from the header on a narrow one, where the foot is hidden.
function openJoin() { $("join-note").textContent = ""; joinBox.showModal(); $("join-copy").focus(); }
$("join").addEventListener("click", openJoin);
$("join-close").addEventListener("click", () => joinBox.close());
$("join-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("join-say").textContent); $("join-note").textContent = "Copied"; } catch { $("join-note").textContent = "Select the sentence and copy it"; }
});

function receive(next) {
  state = next;
  // The floor in the address may not exist, and the one being looked at can be taken away.
  if (!state.floors.some((f) => f.id === floor)) arrive(state.floors[0]?.id ?? "");
  def = state.floors.find((f) => f.id === floor) ?? null;
  const shape = JSON.stringify(def?.team ?? []);
  if (shape !== laidFor) { laidFor = shape; layout = layoutOf(def?.team ?? []); }
  desks = layout.seats;
  snapshot = def?.state ?? NOBODY;
  builder.sync(def);
  document.body.classList.toggle("no-join", !demo && (Boolean(state.hub) || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)));
  if (!demo) {
    if (state.hub === "down") setLink("Live on this PC. The hub cannot be reached", "down");
    else if (def?.state && def.offline) setLink("This floor's PC is not sending", "down");
    else setLink(state.hub === "ok" ? "Live, and sending to the hub" : "Live", "live");
  }
  render("diff");
}

function setLink(text, kind) {
  $("link").textContent = text;
  $("link").className = `link ${kind}`;
}

$("legend").append(...Object.entries(MODELS).map(([family, name]) => el("li", { textContent: name, data: { model: family } })));
$("motion").checked = !matchMedia("(prefers-reduced-motion: reduce)").matches;
$("motion").addEventListener("change", () => render());

try {
  office = createScene($("room"), {
    onPick: (key) => { if (builder.on) builder.pickPerson(key); else if (labels.has(key)) select({ desk: key }); },
    building: () => builder.on,
    onPickProp: (index) => builder.pickItem(index),
    onDropProp: (index, x, z) => builder.move(index, x, z),
    onFocus: (key) => { for (const [id, chip] of chips) chip.setAttribute("aria-pressed", String(id === key)); },
    onFrame: (spots) => {
      for (const [key, node] of labels) if (spots[key]) node.style.transform = `translate(${Math.round(spots[key].x)}px, ${Math.round(spots[key].y)}px) translate(-50%, 0)`;
      // Zoomed out on a floor with departments the desks are too close for names: they shrink to dots.
      const tiny = layout.depts.length > 0 && spots.scale < TINY;
      $("labels").classList.toggle("tiny", tiny);
      // A sign stays inside the picture, however far to the right its department is.
      for (const [key, node] of signs) {
        const at = spots[`dept:${key}`];
        if (at) node.style.transform = `translate(${Math.round(Math.max(4, Math.min(at.x, spots.width - node.textContent.length * (tiny ? 6.4 : 8.4) - 32)))}px, ${Math.round(at.y)}px) translate(0, -100%)`;
      }
    },
  });
} catch (error) {
  console.warn("3D is not available here, showing the seating plan instead:", error.message);
  $("office").classList.add("flat");
}

if (demo) {
  $("demo").hidden = false;
  setLink("Demo", "");
  const started = Date.now() - Number(new URLSearchParams(location.search).get("at") || 0) * 1000;
  receive(demoState(started, Date.now()));
  setInterval(() => receive(demoState(started, Date.now())), 500);
} else {
  const stream = new EventSource("/api/stream");
  stream.addEventListener("error", () => setLink("Not connected. Is the office server running?", "down"));
  stream.addEventListener("message", (event) => receive(JSON.parse(event.data)));
  setInterval(() => render(), 1000);
}
