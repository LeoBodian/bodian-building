// The building: a column of floors to choose from. It draws what the server sends and decides nothing about the work.
// Text always goes in as text. One node is kept per floor, keyed by id, and only what differs is changed, so the column
// can be updated every second without flicker and without losing the keyboard's place.

const HELP = "To add a floor, ask Claude in that project to add it to the hub.";
const TONES = new Set(["busy", "warn", "bad", "off"]);
const FAMILIES = new Set(["opus", "sonnet", "haiku", "fable", "deepseek", "codex", "unknown"]);

// The app has a helper of the same shape; this one is local so the building has no imports of its own.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "data") Object.assign(node.dataset, value);
    else if (key === "attrs") for (const [name, text] of Object.entries(value)) node.setAttribute(name, text);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

export function createBuilding(root, { onPick, onJoin = () => {} } = {}) {
  const pick = typeof onPick === "function" ? onPick : () => {};
  // On a wide screen the DOM runs highest floor first, like the column the eye sees. When the building lies down it
  // runs ground floor first, so the keyboard travels left to right with the eye there too.
  const sideways = typeof matchMedia === "function" ? matchMedia("(max-width: 900px)") : null;
  let last = { next: [], current: "" };

  const roof = el("div", { className: "building-roof" },
    el("span", { className: "building-sign", textContent: "Bodian Building" }),
    el("span", { className: "building-antenna", attrs: { "aria-hidden": "true" } }));
  const list = el("div", { className: "building-floors" });
  const ground = el("div", { className: "building-ground", attrs: { "aria-hidden": "true" } },
    el("span", { className: "building-door" }));
  const help = el("p", { className: "building-help", textContent: HELP });
  // Joining from another PC starts here too: the page opens the sentence to give an AI.
  const join = el("button", { className: "building-join", textContent: "Join this hub", attrs: { type: "button", "aria-haspopup": "dialog" } });
  join.addEventListener("click", () => onJoin());
  help.append(" ", join);
  root.append(roof, list, ground, help);

  const floors = new Map(); // id -> the nodes for one floor

  function create(id) {
    const number = el("span", { className: "building-number" });
    const name = el("span", { className: "building-name" });
    const windows = el("span", { className: "building-windows", attrs: { "aria-hidden": "true" } });
    const text = el("span", { className: "building-text" });
    const button = el("button", { type: "button", className: "building-floor" }, number, name, windows, text);
    button.dataset.id = id;
    button.addEventListener("click", () => pick(id));
    const entry = { id, button, number, name, windows, text, cells: [], fresh: false };
    floors.set(id, entry);
    return entry;
  }

  // One small window per desk, reused by position so a model changing colour does not rebuild the row.
  function drawWindows(entry, windows) {
    for (let index = 0; index < windows.length; index += 1) {
      const desk = windows[index] ?? {};
      let cell = entry.cells[index];
      if (!cell) {
        cell = el("span", { className: "building-window" });
        entry.cells.push(cell);
        entry.windows.append(cell);
      }
      const lit = Boolean(desk.lit);
      if (lit) {
        const family = FAMILIES.has(desk.family) ? desk.family : "unknown";
        if (cell.dataset.model !== family) cell.dataset.model = family;
        cell.classList.add("lit");
      } else {
        cell.removeAttribute("data-model");
        cell.classList.remove("lit");
      }
      const title = typeof desk.name === "string" ? desk.name : "";
      if (cell.title !== title) cell.title = title;
    }
    for (let index = entry.cells.length - 1; index >= windows.length; index -= 1) {
      entry.cells[index].remove();
      entry.cells.splice(index, 1);
    }
  }

  function update(next = [], current = "") {
    last = { next, current };
    const active = document.activeElement;
    const focused = active?.classList?.contains("building-floor") ? active.dataset.id : "";
    const live = new Set();

    // The list arrives ground floor first; the numbers count from the ground, so they do not move when floors are added.
    next.forEach((floor, index) => {
      const entry = floors.get(floor.id) ?? create(floor.id);
      live.add(floor.id);
      const number = index + 1;
      const level = String(number);

      setText(entry.number, level);
      setText(entry.name, typeof floor.name === "string" ? floor.name : "");
      setText(entry.text, typeof floor.text === "string" ? floor.text : "");

      const tone = TONES.has(floor.tone) ? floor.tone : "";
      if (entry.text.dataset.tone !== tone) entry.text.dataset.tone = tone;
      entry.button.classList.toggle("off", tone === "off");

      const about = typeof floor.about === "string" ? floor.about : "";
      if (about) {
        if (entry.button.title !== about) entry.button.title = about;
      } else if (entry.button.hasAttribute("title")) {
        entry.button.removeAttribute("title");
      }

      const pressed = String(floor.id === current);
      if (entry.button.getAttribute("aria-pressed") !== pressed) entry.button.setAttribute("aria-pressed", pressed);

      const fresh = Boolean(floor.fresh);
      if (entry.fresh !== fresh) {
        entry.fresh = fresh;
        entry.button.classList.toggle("fresh", fresh);
      }

      drawWindows(entry, Array.isArray(floor.windows) ? floor.windows : []);
    });

    for (const [id, entry] of floors) {
      if (!live.has(id)) {
        entry.button.remove();
        floors.delete(id);
      }
    }

    // Only a button in the wrong place is moved, so an untouched column is never rebuilt.
    const buttons = [];
    if (sideways?.matches) {
      for (const floor of next) buttons.push(floors.get(floor.id).button);
    } else {
      for (let index = next.length - 1; index >= 0; index -= 1) buttons.push(floors.get(next[index].id).button);
    }
    buttons.forEach((button, index) => {
      const at = list.children[index];
      if (at !== button) list.insertBefore(button, at ?? null);
    });

    // Moving a node can drop its focus; give it back to the floor the keyboard was on, without scrolling the column.
    if (focused) {
      const entry = floors.get(focused);
      if (entry && document.activeElement !== entry.button) entry.button.focus({ preventScroll: true });
    }
  }

  sideways?.addEventListener?.("change", () => update(last.next, last.current));

  return { update };
}
