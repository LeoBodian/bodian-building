// How a floor looks and where its desks stand. Which floors there are, and who is on each team, comes from the server.
// Only data and a few small functions, so the page, the room and the test can all read it.

const wood = ["#dba76c", "#d49e62", "#e0af76", "#d8a368"];
export const THEMES = {
  // A clean laundry: white, green and light wood. The room's light is warm, so white walls need a
  // little cool light of their own (back wall, left wall) to look white.
  laundry: {
    wall: 0xf2f6f3, side: 0xf2f6f3, glow: [0x3c5a74, 0x627a8c], band: 0x2f9a6c, sideBand: 0x278a60, rug: 0x23905f, door: 0x23905f, glassRug: 0xd3e4cf, boards: ["#e2c79c", "#dbbe91", "#e8cfa7", "#dec297"],
    tones: [0xa8d8b4, 0xdcc9a0, 0xc3e4b4, 0xf1f3ea, 0x8cc7a4, 0xc9ad83, 0xbfdccb, 0xe6dcc3],
  },
  witches: { wall: 0xd8c8e4, side: 0xc7b4d8, band: 0x6a4a94, sideBand: 0x5d4085, rug: 0x6a3fa0, boards: ["#b98a63", "#b0805a", "#c0926c", "#b5855f"] },
  hub: { wall: 0xdde6f0, side: 0xcbd7e4, band: 0x2f4b7c, sideBand: 0x294270, rug: 0x2f6fde, boards: ["#c9b08c", "#c2a783", "#d0b894", "#c6ad88"] },
  garden: { wall: 0xe6eed2, side: 0xd6e0bd, band: 0x5e9e57, sideBand: 0x528c4c, rug: 0x3f7d4a, boards: wood },
  harbour: { wall: 0xd6ecee, side: 0xc2dfe2, band: 0x1f8a8a, sideBand: 0x1a7878, rug: 0x2aa3d9, boards: ["#cfae84", "#c7a57a", "#d6b68d", "#cbaa80"] },
  sunset: { wall: 0xfbe0cf, side: 0xf3cfba, band: 0xe8743b, sideBand: 0xd4662f, rug: 0xe0589a, boards: wood },
  // Sand and soil behind glass, with busy little tunnels.
  antfarm: { wall: 0xf3e3c3, side: 0xe9d4ab, band: 0xa8743f, sideBand: 0x96663a, rug: 0xc98a4b, door: 0x7a4b2e, boards: ["#d9b98a", "#d1af7f", "#e0c295", "#d5b485"], tones: [0xe8cf9f, 0xd2a86f, 0xf1e0bd, 0xbf9461, 0xe2c08c, 0xcfb58e, 0xf5e8cc, 0xb88a58] },
  // Honey, wax and a little black and yellow.
  beehive: { wall: 0xfff1c9, side: 0xfbe6ad, band: 0xe0a21b, sideBand: 0xcc9218, rug: 0x3a3330, door: 0xe0a21b, glassRug: 0xf6dc8f, boards: ["#e8c27a", "#e2b96d", "#edca86", "#e5bd73"], tones: [0xf7d774, 0xf0c34a, 0xfbe6a2, 0xe9b949, 0xf5dc95, 0xe6c46a, 0xfff0c2, 0xd9a73b] },
  // Leaves and planks, high in the branches.
  treehouse: { wall: 0xeaf3dc, side: 0xdbe9c8, band: 0x6f9e4a, sideBand: 0x618c41, rug: 0x8c5a3c, door: 0x6f4a2e, boards: ["#b98a5e", "#b08155", "#c19468", "#b5865a"], tones: [0xb7d69a, 0xd6bf94, 0x9cc77d, 0xe4d4b0, 0xc9e2b0, 0xb99a72, 0xa9cf8c, 0xd9caa4] },
  // Warm earth and moss, deep and cosy.
  burrow: { wall: 0xe9d8c4, side: 0xdcc7af, band: 0x7a5a3f, sideBand: 0x6c4f37, rug: 0x5e7d4a, door: 0x5a3e2b, boards: ["#a97c58", "#a0734f", "#b28663", "#a57854"], tones: [0xc9b294, 0xa8c48f, 0xd9c4a8, 0x9db885, 0xc0a17f, 0xb8cfa2, 0xe3d3bd, 0x8fae78] },
  slate: { wall: 0xe4e2de, side: 0xd3d0cb, band: 0x5b6472, sideBand: 0x4f5764, rug: 0x3f4a5a, boards: ["#b9a183", "#b1987a", "#c0a98c", "#b59d7f"] },
};
// The floor colours of the departments: the theme's own eight, if it has them.
export const tonesOf = (theme) => THEMES[theme]?.tones ?? TONES;
const SPARE = ["garden", "harbour", "sunset", "slate", "antfarm", "beehive", "treehouse", "burrow"];

// A floor that names no theme, or one this page does not have, always gets the same one of the spare ones.
export function themeOf(floor) {
  if (Object.hasOwn(THEMES, floor.theme)) return floor.theme;
  return SPARE[[...floor.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % SPARE.length];
}

// A floor without departments: one open room of 14 by 10, and nine desks besides the Lead's.
// Labels hang in front of the desks. The front row is set so its heads come up between the labels of the row behind.
const LEAD = [-4.4, -2.75];
const DESKS = [[-1.55, -2.75], [1.05, -2.75], [4.5, -2.75], [-4.6, 0.35], [-1.6, 0.35], [1.4, 0.35], [4.4, 0.35], [-3.85, 3.75], [-0.85, 3.75]];
const GLASS = 2; // the corner behind glass, kept for QA
const VISITORS = { "visitor-0": [2.15, 3.75], "visitor-1": [5.15, 3.75] };

function openFloor(team) {
  const free = DESKS.filter((_, i) => i !== GLASS);
  if (!team.some((m) => m.role === "qa")) free.push(DESKS[GLASS]);
  const seats = { lead: LEAD };
  for (const { role } of team) seats[role] = role === "qa" ? DESKS[GLASS] : free.shift();
  return {
    room: { w: 14, d: 10 }, door: [-6.7, 2], aisle: 2, depts: [], glass: null,
    lead: { x: -4.1, z: -2.75, w: 3.9, d: 3.1 }, visitors: { x: 3.65, z: 3.75, w: 6.6, d: 1.6 },
    leadRug: { x: -4.1, z: -2.75, w: 3.6, d: 2.8 }, seats: { ...seats, ...VISITORS },
  };
}

// A floor whose roles name departments: an area for each, side by side and in rows, worked out from the team. A desk
// has a cell of 3 by 3.4 and a zone is as many cells as its team needs; the Lead has a zone at the back left, the
// visitors one at the front left, and the door is in the aisle between the last row and the visitors.
export const TONES = [0x8fb8de, 0xe9a3a3, 0xa6d49f, 0xf0c987, 0xc4a8e3, 0x7fcfc4, 0xf2a981, 0xb9bec5]; // a floor colour for each department
const CELL = [3, 3.4];
const ROW_GAP = 2.6; // the aisle between two rows of zones, where the signs hang and visitors walk
const SIDE_GAP = 0.3;
const MARGIN = 0.25;
const LEAD_WIDTH = 4.4;
const QUALITY = /^(quality|qa|test)/i;

// Roles with the same department, however it is spelled, share a zone. Without a department a role joins Quality
// if it is QA and there is such a zone, and otherwise a zone called Team. QA sits first, in the corner of its zone.
function groupsOf(team) {
  const quality = team.find((m) => m.dept && QUALITY.test(m.dept))?.dept;
  const groups = [];
  for (const member of team) {
    const name = member.dept || (member.role === "qa" && quality) || "Team";
    const key = name.trim().toLowerCase();
    let group = groups.find((g) => g.key === key);
    if (!group) groups.push(group = { key, name, members: [] });
    group.members[member.role === "qa" ? "unshift" : "push"](member);
  }
  return groups;
}

// Fills rows from the back, starting a new one when the next zone would pass `limit`.
function pack(zones, limit) {
  const rows = [[]];
  let width = 0;
  for (const zone of zones) {
    const row = rows.at(-1);
    const next = row.length ? width + SIDE_GAP + zone.w : zone.w;
    if (row.length && next > limit) { rows.push([zone]); width = zone.w; } else { row.push(zone); width = next; }
  }
  const widths = rows.map((row) => row.reduce((sum, z) => sum + z.w, 0) + SIDE_GAP * (row.length - 1));
  const depths = rows.map((row) => Math.max(...row.map((z) => z.d)));
  const w = Math.max(14, Math.max(...widths) + 2 * MARGIN);
  const d = Math.max(10, MARGIN + depths.reduce((sum, x) => sum + x + ROW_GAP, 0) + 2.65 + MARGIN);
  return { rows, widths, depths, w, d };
}

function departments(team) {
  const groups = groupsOf(team);
  let best = null;
  // Several shapes of zone and row width are tried, and the one that makes the smallest, squarest room wins.
  for (const most of [2, 3, 4, 5]) {
    const zones = [{ lead: true, w: LEAD_WIDTH, d: 2.65 }, ...groups.map((group) => {
      const n = group.members.length;
      const rows = Math.ceil(n / most);
      const cols = Math.ceil(n / rows);
      return { group, cols, rows, w: Math.max(3.6, cols * CELL[0] + 0.6), d: 2.65 + CELL[1] * (rows - 1) };
    })];
    for (let limit = 10; limit <= 50; limit += 1) {
      const plan = pack(zones, limit);
      const aspect = plan.w / plan.d;
      const cost = (plan.w + plan.d) / 24 + Math.max(0, aspect - 1.8) * 0.5 + Math.max(0, 1.2 - aspect) * 0.5;
      if (!best || cost < best.cost - 1e-9) best = { ...plan, cost };
    }
  }
  const { rows, widths, depths, w, d } = best;
  const seats = {};
  const depts = [];
  let z0 = -d / 2 + MARGIN;
  let lead = null;
  rows.forEach((row, r) => {
    // What is left of the width is shared out between the zones of the row.
    const extra = (w - 2 * MARGIN - widths[r]) / row.length;
    let x0 = -w / 2 + MARGIN;
    for (const zone of row) {
      const box = { x: x0 + (zone.w + extra) / 2, z: z0 + depths[r] / 2, w: zone.w + extra, d: depths[r] };
      x0 += box.w + SIDE_GAP;
      if (zone.lead) {
        lead = box;
        seats.lead = [box.x - 0.3, z0 + 1.15 + (box.d - 2.65) / 2];
        continue;
      }
      const top = z0 + 1.15 + (box.d - (2.65 + CELL[1] * (zone.rows - 1))) / 2;
      zone.group.members.forEach(({ role }, i) => {
        const cols = zone.cols;
        seats[role] = [box.x + ((i % cols) - (cols - 1) / 2) * CELL[0], top + Math.floor(i / cols) * CELL[1]];
      });
      depts.push({ key: zone.group.key, name: zone.group.name, tone: depts.length % TONES.length, ...box, roles: zone.group.members.map((m) => m.role), back: r === 0 });
    }
    z0 += depths[r] + ROW_GAP;
  });
  // The visitors have a strip of their own at the front, and the aisle runs in front of the last row.
  const strip = d / 2 - MARGIN - 2.65;
  const aisle = strip - ROW_GAP / 2;
  const front = -w / 2 + MARGIN;
  seats["visitor-0"] = [front + 1.8, strip + 1.15];
  seats["visitor-1"] = [front + 4.8, strip + 1.15];
  const visitors = { x: front + 3.3, z: strip + 1.325, w: 6.6, d: 2.65 };
  const qa = depts.find((dept) => dept.roles.includes("qa"));
  return { room: { w, d }, door: [-w / 2 + 0.3, aisle], aisle, depts, lead, visitors, glass: qa ? seats.qa : null, leadRug: { ...lead, w: lead.w - 0.5, d: lead.d - 0.4 }, seats };
}

// Everything about where things stand on a floor: its room, its seats by role, and its departments if it has any.
export function layoutOf(team) {
  // The open room has nine desks. A bigger team that names no departments gets one area, called Team.
  return team.length > 9 || team.some((m) => m.dept) ? departments(team) : openFloor(team);
}

// Where everybody on a team sits, in the order the team lists them.
export function seatsOf(team) {
  return layoutOf(team).seats;
}

// What people can wear on top of their role's own outfit: one name each, so a floor can choose. people.js draws them.
// "own" is the role's own outfit: its hat, glasses, headphones and the rest.
export const PIECES = {
  own: "the role's own outfit", "witch-hat": "a big witch's hat", "house-scarf": "a purple and gold scarf", apron: "a shop apron",
  towel: "a towel over the shoulder", bandana: "a knotted bandana", vest: "a bright safety vest", "hard-hat": "a hard hat",
  badge: "a badge on a lanyard", antennae: "a headband with antennae", "miner-lamp": "a miner's helmet with a lamp",
  "beekeeper-hat": "a beekeeper's hat and veil", "bee-stripes": "a black and yellow striped jumper", "leaf-crown": "a crown of leaves",
  "explorer-hat": "a wide explorer's hat", neckerchief: "a scout's neckerchief", "knit-scarf": "a knitted scarf",
  "bobble-hat": "a knitted bobble hat", "bunny-ears": "a headband with long ears",
};
export const MAX_WEAR = 4;
// Pieces that sit on the head, and roles whose own outfit already has something there: a floor's usual outfit never
// puts one on top of the other. Somebody who chooses both gets both.
const HEAD = new Set(["witch-hat", "bandana", "hard-hat", "antennae", "miner-lamp", "beekeeper-hat", "leaf-crown", "explorer-hat", "bobble-hat", "bunny-ears"]);
const HEADGEAR = new Set(["billing", "chat", "ui", "firmware", "developer", "artist", "rules", "3d", "tester", "sound", "designer", "art-director", "vfx", "level", "ai", "release", "netcode"]);
// What a company's people wear, by the floor's theme. Not everybody gets the big piece: the roles in `some` do, the
// Lead has its own, and the rest get the small one. Visitors are not staff.
const USUAL_WEAR = {
  witches: { lead: "witch-hat", some: ["designer", "assistant"], piece: "witch-hat", rest: "house-scarf", none: ["rules"] },
  laundry: { some: ["billing", "chat", "ui"], piece: "apron", rest: "towel", more: { ops: "bandana", reviewer: "bandana" } },
  hub: { lead: "hard-hat", some: ["ops", "developer", "ui"], piece: "vest", rest: "badge", more: { ops: "hard-hat" } },
  antfarm: { lead: "miner-lamp", some: ["qa", "assistant", "ops", "writer", "reviewer", "data", "marketing"], piece: "antennae", rest: "neckerchief" },
  beehive: { lead: "beekeeper-hat", some: ["designer", "writer", "ui", "developer", "artist", "billing"], piece: "bee-stripes", rest: "antennae" },
  treehouse: { lead: "explorer-hat", some: ["qa", "assistant", "ops", "writer", "reviewer", "data"], piece: "leaf-crown", rest: "neckerchief" },
  burrow: { lead: "bobble-hat", some: ["writer", "developer", "ui", "assistant", "designer"], piece: "knit-scarf", rest: "bunny-ears" },
};
// The pieces someone wears: what was chosen for them, or else what their floor's theme gives that role.
export function wearOf(theme, role, chosen) {
  if (Array.isArray(chosen)) return chosen.filter((p) => Object.hasOwn(PIECES, p));
  if (role === "visitor" || !Object.hasOwn(USUAL_WEAR, theme)) return ["own"];
  const rule = USUAL_WEAR[theme];
  if (rule.none?.includes(role)) return ["own"];
  const first = role === "lead" ? rule.lead : rule.some.includes(role) ? rule.piece : rule.rest;
  const out = ["own"];
  for (const piece of [first, rule.more?.[role]]) if (piece && !(HEAD.has(piece) && HEADGEAR.has(role)) && !out.includes(piece)) out.push(piece);
  if (out.length === 1 && role !== "lead" && first !== rule.rest && !HEAD.has(rule.rest)) out.push(rule.rest);
  return out;
}
