// Builder mode: change how the people on a floor look and where its furniture stands, then save it to the hub.
// Nothing here shows until the Builder button is pressed, so the office looks the same as ever.
//
// Saving is a call to the hub's own update_project tool, with the hub's token: the same checks as when Claude changes
// a floor. The token is asked for once and kept in this browser only.
import { COLORS, MAX_DECOR, MAX_TEXT, PLACES, PROPS, arrange, decorOf, placeDecor } from "./decor.js";
import { MAX_WEAR, PIECES, layoutOf, themeOf, wearOf } from "./floors.js";
import { personOf } from "./people.js";

const KEY = "bodian-hub-token";
const MODELS = { deepseek: "DeepSeek", sonnet: "Sonnet", opus: "Opus", haiku: "Haiku", fable: "Fable", codex: "Codex", gemini: "Gemini" };
const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
const words = (name) => name.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase());

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { data, on, ...rest } = props;
  Object.assign(node, rest);
  if (data) Object.assign(node.dataset, data);
  for (const [type, fn] of Object.entries(on ?? {})) node.addEventListener(type, fn);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const field = (label, input) => el("label", { className: "field" }, el("span", { textContent: label }), input);
function choice(options, value, onPick) {
  const select = el("select", { on: { change: () => onPick(select.value) } }, ...options.map(([v, text]) => el("option", { value: v, textContent: text })));
  select.value = value;
  return select;
}

// side: the panel it draws in. button: the one in the header. demo: changes stay in the page. onChange: the room has to
// be drawn again from plan().
export function createBuilder({ side, button, demo, onChange }) {
  let on = false;
  let floor = null; // the floor as the hub has it
  let draft = null; // { team, decor, lead }, as changed here
  let saved = ""; // the draft as it was when last in step with the hub
  let tab = "people";
  let picked = "lead"; // the person being changed
  let item = -1; // the thing picked in the room
  let message = null; // { text, tone }
  let saving = false;
  let pending = 0;

  const copy = (f) => ({ team: structuredClone(f.team), decor: structuredClone(decorOf(f)), lead: structuredClone(f.lead ?? {}) });
  const dirty = () => Boolean(draft) && JSON.stringify(draft) !== saved;
  const start = (f) => { floor = f; draft = copy(f); saved = JSON.stringify(draft); item = -1; if (picked !== "lead" && !f.team.some((m) => m.role === picked)) picked = "lead"; };
  // The room is drawn again at most once a frame, however fast a colour is dragged.
  const redrawRoom = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(onChange); };
  // A change to the draft. Only a change of shape redraws the panel: redrawing while somebody types would lose the cursor.
  function change(fn, panel = false) {
    fn(draft);
    message = null;
    redrawRoom();
    if (panel) draw();
    else footer();
  }

  function toggle(want = !on) {
    if (!want && dirty() && !confirm("Leave Builder mode? Your changes on this floor have not been saved.")) return;
    on = want;
    button.setAttribute("aria-pressed", String(on));
    document.body.classList.toggle("builder-on", on);
    if (on && floor) start(floor);
    message = null;
    if (on) draw();
    onChange();
  }
  button.addEventListener("click", () => toggle());

  // ---- People -------------------------------------------------------------------------------------------------------
  const memberOf = (role) => (role === "lead" ? draft.lead : draft.team.find((m) => m.role === role));
  function person() {
    const role = picked;
    const member = memberOf(role) ?? {};
    const look = member.look ?? {};
    const drawn = personOf(role, member);
    const setLook = (fn) => change((d) => {
      const target = role === "lead" ? d.lead : d.team.find((m) => m.role === role);
      const next = { ...(target.look ?? {}) };
      fn(next);
      if (Object.keys(next).length) target.look = next;
      else delete target.look;
    });
    const nodes = [el("h3", { textContent: role === "lead" ? "Lead" : drawn.name })];
    if (role !== "lead") {
      nodes.push(field("Name on the desk", el("input", { type: "text", maxLength: 24, value: member.name ?? "", on: { input: (e) => change((d) => { d.team.find((m) => m.role === role).name = e.target.value; }) } })));
      nodes.push(field("Job", el("input", { type: "text", maxLength: 90, value: member.job ?? "", on: { input: (e) => change((d) => { d.team.find((m) => m.role === role).job = e.target.value; }) } })));
      nodes.push(field("Usually on", choice(Object.entries(MODELS), member.model ?? "deepseek", (v) => change((d) => { d.team.find((m) => m.role === role).model = v; }))));
    }
    const colour = (part, label) => field(label, el("input", { type: "color", value: hex(drawn[part]), on: { input: (e) => setLook((l) => { l[part] = e.target.value; }) } }));
    nodes.push(el("div", { className: "colours" }, colour("shirt", "Shirt"), colour("hair", "Hair"), colour("skin", "Skin")));
    if (look.shirt || look.hair || look.skin) nodes.push(el("button", { type: "button", className: "link-button", textContent: "Usual colours", on: { click: () => { setLook((l) => { delete l.shirt; delete l.hair; delete l.skin; }); draw(); } } }));
    const worn = wearOf(themeOf(floor), role, look.wear);
    const full = worn.length >= MAX_WEAR;
    nodes.push(el("h4", {}, "Wears", el("span", { textContent: `up to ${MAX_WEAR}` })));
    nodes.push(el("div", { className: "pieces" }, ...Object.entries(PIECES).map(([name, what]) => {
      const box = el("input", { type: "checkbox", checked: worn.includes(name), disabled: full && !worn.includes(name) });
      box.addEventListener("change", () => {
        setLook((l) => { l.wear = box.checked ? [...worn, name] : worn.filter((p) => p !== name); });
        draw();
      });
      return el("label", { className: "piece", title: what }, box, el("span", { textContent: name === "own" ? "Own outfit" : words(name) }));
    })));
    if (look.wear) nodes.push(el("button", { type: "button", className: "link-button", textContent: "What the theme gives this role", on: { click: () => { setLook((l) => { delete l.wear; }); draw(); } } }));
    return nodes;
  }
  function people() {
    const roles = ["lead", ...draft.team.map((m) => m.role)];
    const list = el("div", { className: "who-list" }, ...roles.map((role) => el("button", {
      type: "button", className: `who ${role === picked ? "on" : ""}`, textContent: role === "lead" ? "Lead" : personOf(role, memberOf(role)).name,
      on: { click: () => { picked = role; draw(); } },
    })));
    return [el("p", { className: "hint", textContent: "Pick a person here or click them in the room." }), list, ...person()];
  }

  // ---- Furniture ----------------------------------------------------------------------------------------------------
  function furniture() {
    const layout = layoutOf(draft.team);
    const { left } = placeDecor(layout, draft.decor);
    const nearby = [["", "Anywhere"], ...PLACES.map((p) => [p, `Near the ${p === "lead" ? "Lead" : p}`]), ...layout.depts.map((d) => [d.key, `Near ${d.name}`]),
      ...draft.team.map((m) => [m.role, `Near ${m.name}`])];
    const add = choice([["", "Add something..."], ...Object.entries(PROPS).map(([name, p]) => [name, `${words(name)}: ${p.what}`])], "", (prop) => {
      if (!prop) return;
      change((d) => { d.decor.push({ prop }); }, true);
      item = draft.decor.length - 1;
      draw();
    });
    add.disabled = draft.decor.length >= MAX_DECOR;
    const nodes = [
      el("p", { className: "hint", textContent: "Drag a thing in the room to move it. It goes to the nearest free spot, so nobody is hidden." }),
      el("div", { className: "row" }, add, el("button", { type: "button", textContent: "Auto arrange", title: "Tidy everything into groups: seats at the front, games and the kitchen at the right, tall things at the back", on: { click: () => { change((d) => { d.decor = arrange(d.decor); }, true); } } })),
    ];
    if (left.length) nodes.push(el("p", { className: "trouble", textContent: `No room for ${left.map((i) => words(i.prop)).join(", ")}. Take something out, or the hub will not save it.` }));
    if (!draft.decor.length) nodes.push(el("p", { className: "empty", textContent: "Nothing on this floor yet." }));
    draft.decor.forEach((thing, i) => {
      const def = PROPS[thing.prop];
      const set = (fn, panel = false) => change((d) => fn(d.decor[i]), panel);
      const row = el("div", { className: `thing ${i === item ? "on" : ""}`, data: { thing: String(i) } },
        el("div", { className: "thing-head" }, el("b", { textContent: words(thing.prop) }),
          el("button", { type: "button", className: "link-button", textContent: "Remove", on: { click: () => { change((d) => { d.decor.splice(i, 1); }, true); item = -1; } } })),
        el("div", { className: "row" },
          choice([["", "Its colour"], ...Object.keys(COLORS).map((c) => [c, words(c)])], thing.color ?? "", (v) => set((t) => { if (v) t.color = v; else delete t.color; })),
          thing.at ? el("button", { type: "button", textContent: "Let it move", title: "It stays where you dropped it until you let it move", on: { click: () => set((t) => { delete t.at; }, true) } })
            : choice(nearby, thing.near ?? "", (v) => set((t) => { if (v) t.near = v; else delete t.near; }))),
        def?.text ? field("Words on it", el("input", { type: "text", maxLength: MAX_TEXT, value: thing.text ?? "", on: { input: (e) => set((t) => { t.text = e.target.value; }) } })) : null,
        thing.at ? el("p", { className: "hint", textContent: "Pinned where you dropped it." }) : null);
      nodes.push(row);
    });
    return nodes;
  }

  // ---- Saving -------------------------------------------------------------------------------------------------------
  async function save() {
    if (demo || saving) return;
    const token = localStorage.getItem(KEY) || side.querySelector("[data-token]")?.value.trim();
    if (!token) { message = { text: "Type the hub's token first. It is in the file data/token on the server.", tone: "bad" }; return footer(); }
    saving = true;
    message = { text: "Saving..." };
    footer();
    try {
      const res = await fetch("/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "update_project", arguments: { project: floor.id, team: draft.team, decor: draft.decor, lead: draft.lead } } }),
      });
      if (res.status === 401) {
        localStorage.removeItem(KEY);
        message = { text: "The hub did not take that token. Check it and try again.", tone: "bad" };
      } else {
        const reply = await res.json().catch(() => null);
        const result = reply?.result;
        if (!res.ok || !result) message = { text: `The hub answered ${res.status}. Nothing was saved.`, tone: "bad" };
        else if (result.isError) message = { text: result.content?.[0]?.text ?? "The hub refused it.", tone: "bad" };
        else {
          localStorage.setItem(KEY, token);
          saved = JSON.stringify(draft);
          message = { text: "Saved. Everybody sees it within a few seconds.", tone: "good" };
        }
      }
    } catch {
      message = { text: "Could not reach the hub. Nothing was saved.", tone: "bad" };
    } finally { saving = false; }
    draw();
  }

  function footer() {
    const foot = side.querySelector(".builder-foot");
    if (!foot) return;
    const nodes = [];
    if (demo) nodes.push(el("p", { className: "hint", textContent: "This is the demo: changes stay in this page." }));
    else if (!localStorage.getItem(KEY)) nodes.push(field("Hub token", el("input", { type: "password", autocomplete: "off", data: { token: "1" }, placeholder: "From data/token on the server" })));
    nodes.push(el("div", { className: "row" },
      el("button", { type: "button", className: "primary", textContent: saving ? "Saving..." : "Save", disabled: demo || saving || !dirty(), on: { click: save } }),
      el("button", { type: "button", textContent: "Undo changes", disabled: saving || !dirty(), on: { click: () => { draft = JSON.parse(saved); message = null; draw(); redrawRoom(); } } }),
      el("button", { type: "button", textContent: "Done", on: { click: () => toggle(false) } })));
    if (!demo && localStorage.getItem(KEY)) nodes.push(el("button", { type: "button", className: "link-button", textContent: "Forget the token on this browser", on: { click: () => { localStorage.removeItem(KEY); footer(); } } }));
    if (message) nodes.push(el("p", { className: `message ${message.tone ?? ""}`, role: "status", textContent: message.text }));
    const typed = foot.querySelector("[data-token]")?.value;
    foot.replaceChildren(...nodes);
    refill(typed);
  }
  // A token being typed survives the panel being drawn again; once it is kept, there is no field for it.
  function refill(typed) {
    const input = side.querySelector("[data-token]");
    if (typed && input) input.value = typed;
  }

  function draw() {
    if (!on || !draft) return;
    const tabs = el("div", { className: "tabs", role: "tablist" }, ...[["people", "People"], ["furniture", "Furniture"]].map(([key, text]) => el("button", {
      type: "button", role: "tab", textContent: text, ariaSelected: String(tab === key), className: tab === key ? "on" : "", on: { click: () => { tab = key; draw(); } },
    })));
    const typed = side.querySelector("[data-token]")?.value;
    side.replaceChildren(el("div", { className: "builder" },
      el("h2", {}, `Builder: ${floor.name}`), tabs,
      el("div", { className: "builder-body" }, ...(tab === "people" ? people() : furniture())),
      el("div", { className: "builder-foot" })));
    footer();
    refill(typed);
    side.querySelector(".thing.on")?.scrollIntoView({ block: "nearest" });
  }

  return {
    get on() { return on; },
    // The floor as the page should draw it: the draft while building it, else as the hub has it.
    plan(f) {
      if (!on || !draft || f.id !== floor?.id) return { team: f.team, decor: decorOf(f), lead: f.lead };
      return { team: draft.team, decor: draft.decor, lead: draft.lead };
    },
    // Before going to another floor: false keeps the page where it is.
    canLeave: () => !on || !dirty() || confirm(`Leave ${floor.name}? Your changes there have not been saved.`),
    // The hub's floor came again, as it does every few seconds. Another floor starts afresh. The same one takes what
    // changed on the hub, unless there are changes here that are not saved yet: those are kept.
    sync(f) {
      if (!f) { if (on) { on = false; button.setAttribute("aria-pressed", "false"); document.body.classList.remove("builder-on"); } floor = null; return; }
      if (f.id !== floor?.id) {
        start(f);
        if (on) { draw(); redrawRoom(); }
        return;
      }
      const before = JSON.stringify(copy(floor));
      floor = f;
      if (!on || dirty() || JSON.stringify(copy(f)) === before) return;
      draft = copy(f);
      saved = JSON.stringify(draft);
      draw();
      redrawRoom();
    },
    pickPerson(key) { if (!on || key.startsWith("visitor")) return; picked = key; tab = "people"; draw(); },
    pickItem(i) { if (!on) return; item = i; tab = "furniture"; draw(); },
    move(i, x, z) {
      if (!on || !draft.decor[i]) return;
      item = i;
      tab = "furniture";
      change((d) => { d.decor[i].at = [Math.round(x * 100) / 100, Math.round(z * 100) / 100]; }, true);
    },
  };
}
