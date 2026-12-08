// The building's list of floors: one project each, with its team. Kept in one JSON file, rewritten whole on a change.
//
// Everything that comes in is checked and cut to size here, so nothing else has to distrust a floor. A folder is where
// the project lives on somebody's PC; it is used to find that project's transcripts and is never part of the page.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { clip } = require("./core");
const { COLORS, MAX_DECOR, MAX_TEXT, PLACES, PROPS, atOf, decorOf, placeDecor, spotOf } = require("./public/decor.js");
const { MAX_WEAR, PIECES, layoutOf } = require("./public/floors.js");

const MODELS = ["deepseek", "sonnet", "opus", "haiku", "fable", "codex", "gemini"];
const MAX = { floors: 24, team: 18, folders: 4, notes: 20, dept: 24 };
const ROLE = /^[a-z0-9][a-z0-9-]{0,19}$/;

// A mistake in what was asked for. Its message is written for whoever asked, and is safe to send back.
class Refused extends Error {}

const slug = (text) => String(text ?? "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/, "");
const title = (role) => role.replace(/(^|-)([a-z])/g, (_, dash, letter) => (dash ? " " : "") + letter.toUpperCase());

// How somebody looks, as chosen in the page's builder: three colours and the pieces they wear. Each part is optional;
// what is left out comes from the role and the floor's theme. `kept` is for what is read back: a part this version
// does not take is left out instead of refused.
const HEX = /^#[0-9a-f]{6}$/i;
const LOOK = ["shirt", "hair", "skin", "wear"];
// Only for a message: whatever came in, without asking it to turn itself into text, which can throw.
const named = (value) => (typeof value === "string" ? clip(value, 30) : typeof value === "number" ? String(value) : (Array.isArray(value) ? "a list" : typeof value === "object" ? "an object" : `a ${typeof value}`));
function cleanLook(look, who, kept = false) {
  if (look === undefined || look === null) return undefined;
  const refuse = (why) => { if (!kept) throw new Refused(`${who}: ${why}`); };
  if (typeof look !== "object" || Array.isArray(look)) { refuse("look must be an object, such as { \"shirt\": \"#2f6fde\", \"wear\": [\"own\", \"vest\"] }"); return undefined; }
  const odd = Object.keys(look).find((key) => !LOOK.includes(key));
  if (odd !== undefined) refuse(`a look has only ${LOOK.join(", ")}, not "${clip(odd, 30)}"`);
  const out = {};
  for (const part of ["shirt", "hair", "skin"]) {
    if (look[part] === undefined) continue;
    if (typeof look[part] === "string" && HEX.test(look[part])) out[part] = look[part].toLowerCase();
    else refuse(`${part} must be a colour such as #2f6fde`);
  }
  if (look.wear !== undefined) {
    const list = Array.isArray(look.wear) ? look.wear : null;
    if (!list || list.length > MAX_WEAR) refuse(`wear must be a list of up to ${MAX_WEAR} of: ${Object.keys(PIECES).join(", ")}`);
    else {
      const wear = [];
      for (const piece of list) {
        if (typeof piece === "string" && Object.hasOwn(PIECES, piece)) { if (!wear.includes(piece)) wear.push(piece); } else refuse(`there is no piece called "${named(piece)}". The pieces are: ${Object.keys(PIECES).join(", ")}`);
      }
      // A list of pieces this version has never heard of means the usual outfit, not none at all.
      if (wear.length || !list.length) out.wear = wear;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanTeam(team, kept = false) {
  if (!Array.isArray(team)) throw new Refused("team must be a list of roles, such as [{ \"role\": \"developer\", \"job\": \"The server\", \"model\": \"deepseek\" }]");
  if (team.length > MAX.team) throw new Refused(`a floor has ${MAX.team} desks besides the Lead's; this team has ${team.length} roles`);
  const seen = new Set();
  return team.map((member) => {
    const role = slug(member?.role);
    if (!ROLE.test(role)) throw new Refused(`"${clip(member?.role, 30)}" is not a role name: use a short word such as developer, ui or qa`);
    if (role === "lead" || role.startsWith("visitor")) throw new Refused(`every floor already has a Lead and desks for visitors; leave ${role} out of the team`);
    if (seen.has(role)) throw new Refused(`the role ${role} is in the team twice`);
    seen.add(role);
    const model = String(member.model ?? "deepseek").toLowerCase();
    if (!MODELS.includes(model)) throw new Refused(`${role}: model must be one of ${MODELS.join(", ")}`);
    // A department is optional: a floor whose roles name none is laid out as one open room.
    const dept = clip(member.dept, MAX.dept);
    const look = cleanLook(member.look, role, kept);
    return { role, name: clip(member.name, 24) || title(role), job: clip(member.job, 90), model, ...(dept ? { dept } : {}), ...(look ? { look } : {}) };
  });
}

function cleanFolders(folders) {
  if (!Array.isArray(folders)) throw new Refused("folders must be a list of paths");
  const out = [];
  for (const folder of folders) {
    const text = typeof folder === "string" && folder.length <= 300 ? folder.trim().replaceAll("\\", "/").replace(/\/+$/, "") : "";
    // An absolute path on Windows or elsewhere, with nothing in it that could not be part of one.
    if (!/^([a-z]:)?\/[^\u0000-\u001f"<>|?*]{1,250}$/i.test(text)) throw new Refused("a folder must be the full path of the project on the PC, such as C:/code/my-project");
    if (!out.some((f) => f.toLowerCase() === text.toLowerCase())) out.push(text);
  }
  if (out.length > MAX.folders) throw new Refused(`a floor can be in ${MAX.folders} folders at most`);
  return out;
}

// The furniture a project chose, as a list of names. `floor` is the floor it is for, with its new team and theme.
// Something chosen earlier may have nowhere to stand after the team changed: it is kept, and comes back when it fits.
const short = (text) => typeof text === "string" && text.length <= 100;
function cleanDecor(decor, floor) {
  const before = floor.decor ?? [];
  if (!Array.isArray(decor)) throw new Refused("decor must be a list of things, such as [{ \"prop\": \"sofa\", \"near\": \"lead\", \"color\": \"teal\" }]");
  if (decor.length > MAX_DECOR) throw new Refused(`a floor can have ${MAX_DECOR} things at most; this list has ${decor.length}`);
  const layout = layoutOf(floor.team);
  // As the team was sent: a role's name or a long department name means the role or department it became.
  const placeOf = (near) => {
    const want = near.trim().toLowerCase();
    const named = floor.team.find((m) => m.name.toLowerCase() === want)?.role;
    const found = [want, clip(near, MAX.dept).toLowerCase(), named, slug(near)].find((name) => name && spotOf(layout, name));
    // Something that stood by a role that has left may stay in the list.
    return found ?? before.find((i) => i.near === want)?.near;
  };
  const list = decor.map((item) => {
    // Masking a very long text takes long, and nothing here is long.
    for (const word of ["prop", "near", "color", "text"]) if (item?.[word] != null && !short(item[word])) throw new Refused(`${word} must be text of at most 100 characters`);
    const prop = String(item?.prop ?? "").trim().toLowerCase();
    if (!Object.hasOwn(PROPS, prop)) throw new Refused(`there is no prop called "${clip(item?.prop, 30)}". The props are: ${Object.keys(PROPS).join(", ")}`);
    const color = String(item.color ?? "").trim().toLowerCase();
    if (color && !Object.hasOwn(COLORS, color)) throw new Refused(`${prop}: color must be one of ${Object.keys(COLORS).join(", ")}`);
    const near = item.near?.trim() ? placeOf(item.near) : "";
    if (near === undefined) throw new Refused(`${prop}: there is nothing called "${clip(item.near, 40)}" on this floor. near can be ${[...PLACES, ...layout.depts.map((d) => d.key), ...floor.team.map((m) => m.role)].join(", ")}`);
    const text = PROPS[prop].text ? clip(item.text, MAX_TEXT) : "";
    if (item.at !== undefined && !atOf(item)) throw new Refused(`${prop}: at must be [x, z], two numbers of metres from the middle of the room, each at most ${MAX_AT_M}`);
    const at = item.at === undefined ? null : spot(item.at);
    return { prop, ...(near ? { near } : {}), ...(color ? { color } : {}), ...(text ? { text } : {}), ...(at ? { at } : {}) };
  });
  const { left } = placeDecor(layout, list);
  if (left.length) throw new Refused(`nothing was changed: there is no room on this floor for ${left.map((i) => i.prop).join(", ")}. Leave out something, or choose smaller things`);
  return list;
}

const MAX_AT_M = 30;
const spot = (at) => at.map((n) => Math.round(n * 100) / 100);

// What is read back from a file or from the hub was checked when it was chosen, so a thing this version does not know is
// only left out.
const known = (list, name) => typeof name === "string" && Object.hasOwn(list, name);
const keptDecor = (decor) => decor.slice(0, MAX_DECOR).filter((i) => known(PROPS, i?.prop)).map((i) => ({
  prop: i.prop, ...(i.near && short(i.near) ? { near: clip(i.near, 40) } : {}), ...(known(COLORS, i.color) ? { color: i.color } : {}),
  ...(PROPS[i.prop].text && i.text && short(i.text) ? { text: clip(i.text, MAX_TEXT) } : {}), ...(atOf(i) ? { at: spot(i.at) } : {}),
}));
// The Lead is not in the team, but can have a look of its own.
function cleanLead(lead, kept = false) {
  if (lead === undefined || lead === null) return undefined;
  const shape = "lead must be an object, such as { \"look\": { \"shirt\": \"#2f6fde\" } }, or {} for the usual look";
  if (typeof lead !== "object" || Array.isArray(lead)) { if (kept) return undefined; throw new Refused(shape); }
  if (!kept && Object.keys(lead).some((key) => key !== "look")) throw new Refused(shape);
  const look = cleanLook(lead.look, "lead", kept);
  return look ? { look } : undefined;
}

// What stands on a floor now, and what has no room there at the moment.
const furniture = (floor) => placeDecor(layoutOf(floor.team), decorOf(floor));

class Registry {
  constructor(file = "", seed = []) {
    this.file = file;
    this.floors = [];
    this.version = 0; // goes up on every change, so others know to look again
    let saved = null;
    try { saved = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* a new building */ }
    this.replace(Array.isArray(saved) ? saved : seed);
  }

  // Takes a whole list, as read from the file, the seed or the hub this PC reports to. A floor that does not pass
  // the checks is left out instead of stopping the building.
  replace(list) {
    const floors = [];
    for (const raw of Array.isArray(list) ? list.slice(0, MAX.floors) : []) {
      try {
        const id = slug(raw?.id);
        if (!id || floors.some((f) => f.id === id)) continue;
        floors.push({
          id, name: clip(raw.name, 40) || id, about: clip(raw.about, 200), theme: slug(raw.theme), folders: cleanFolders(raw.folders ?? []), team: cleanTeam(raw.team ?? [], true),
          notes: (Array.isArray(raw.notes) ? raw.notes : []).slice(-MAX.notes).map((n) => ({ at: Number(n?.at) || 0, by: clip(n?.by, 30), text: clip(n?.text, 280) })).filter((n) => n.text),
          createdAt: Number(raw.createdAt) || 0, ...(Array.isArray(raw.decor) ? { decor: keptDecor(raw.decor) } : {}),
        });
        const lead = cleanLead(raw.lead, true);
        if (lead) floors.at(-1).lead = lead;
        // Whatever is wrong with one floor costs that floor, never the list: the file may have been edited by hand, and a
        // hub may send what this version cannot read, even something that throws when it is turned into text.
      } catch { /* left out */ }
    }
    if (JSON.stringify(floors) === JSON.stringify(this.floors)) return false;
    this.floors = floors;
    this.version += 1;
    return true;
  }

  save() {
    this.version += 1;
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.floors, null, 2));
    fs.renameSync(`${this.file}.tmp`, this.file);
  }

  // By id, or by name as a person would say it.
  find(which) {
    const want = slug(which);
    const floor = this.floors.find((f) => f.id === want) ?? this.floors.find((f) => slug(f.name) === want);
    if (!floor) throw new Refused(`there is no floor called "${clip(which, 40)}". The floors are: ${this.floors.map((f) => f.id).join(", ") || "none yet"}`);
    return floor;
  }

  add({ name, about, theme, folder, team = [], decor }, now = Date.now()) {
    const shown = clip(name, 40);
    const id = slug(shown);
    if (!id) throw new Refused("a project needs a name with letters or digits in it");
    if (this.floors.some((f) => f.id === id)) throw new Refused(`there is already a floor called ${id}; use update_project to change it`);
    if (this.floors.length >= MAX.floors) throw new Refused(`the building is full: ${MAX.floors} floors`);
    const floor = { id, name: shown, about: clip(about, 200), theme: slug(theme), folders: cleanFolders(folder ? [folder] : []), team: cleanTeam(team), notes: [], createdAt: now };
    if (decor !== undefined) floor.decor = cleanDecor(decor, floor);
    this.floors.push(floor);
    this.save();
    return floor;
  }

  update(which, { name, about, theme, team, decor, lead, add_folder: more, remove_folder: less }) {
    const floor = this.find(which);
    const next = { ...floor };
    if (name !== undefined) next.name = clip(name, 40) || floor.name;
    if (about !== undefined) next.about = clip(about, 200);
    if (theme !== undefined) next.theme = slug(theme);
    if (team !== undefined) next.team = cleanTeam(team);
    if (decor !== undefined) next.decor = cleanDecor(decor, next);
    if (lead !== undefined) {
      const look = cleanLead(lead);
      if (look) next.lead = look;
      else delete next.lead;
    }
    if (more !== undefined) next.folders = cleanFolders([...floor.folders, more]);
    if (less !== undefined) {
      const [gone] = cleanFolders([less]);
      next.folders = next.folders.filter((f) => f.toLowerCase() !== gone.toLowerCase());
    }
    if (!next.lead) delete floor.lead;
    Object.assign(floor, next);
    this.save();
    return floor;
  }

  remove(which, confirm) {
    const floor = this.find(which);
    if (confirm !== floor.id) throw new Refused(`removing a floor cannot be undone. To go ahead, send confirm: "${floor.id}"`);
    this.floors = this.floors.filter((f) => f !== floor);
    this.save();
    return floor;
  }

  note(which, text, by, now = Date.now()) {
    const floor = this.find(which);
    const note = { at: now, by: clip(by, 30), text: clip(text, 280) };
    if (!note.text) throw new Refused("a note needs some text");
    floor.notes = [...floor.notes, note].slice(-MAX.notes);
    this.save();
    return floor;
  }
}

module.exports = { Registry, Refused, MODELS, MAX, furniture, slug };
