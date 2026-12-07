// The furniture a project can choose for its own floor, and where it goes. Only data and arithmetic: props.js draws it,
// the page places it, and the hub uses the same code to refuse what does not fit.
//
// A project names things and what they should stand near, never a position: teams change and desks move, and the
// furniture finds a new free spot by itself.

// w along the wall, d out from it, h up, in metres. `wall` hangs on a wall with its middle at `y`. `text` can be written on.
export const PROPS = {
  sofa: { w: 1.9, d: 0.85, h: 0.8, color: "teal", what: "a two-seat sofa" },
  armchair: { w: 0.9, d: 0.9, h: 0.85, color: "orange", what: "an armchair" },
  beanbag: { w: 0.9, d: 0.9, h: 0.6, color: "purple", what: "a beanbag" },
  "coffee-table": { w: 1.1, d: 0.7, h: 0.42, color: "brown", what: "a low table with magazines" },
  plant: { w: 0.7, d: 0.7, h: 1.2, color: "white", what: "a potted plant" },
  tree: { w: 1, d: 1, h: 2, color: "brown", what: "a small indoor tree" },
  lamp: { w: 0.5, d: 0.5, h: 1.7, color: "yellow", what: "a standing lamp" },
  bookshelf: { w: 1.5, d: 0.45, h: 1.75, color: "brown", what: "a full bookshelf" },
  "filing-cabinet": { w: 0.55, d: 0.6, h: 1.2, color: "grey", what: "a filing cabinet" },
  boxes: { w: 1, d: 0.8, h: 0.95, color: "brown", what: "a stack of parcels" },
  workbench: { w: 1.7, d: 0.75, h: 1.05, color: "orange", what: "a workbench with tools" },
  printer: { w: 0.75, d: 0.6, h: 1.05, color: "grey", what: "an office printer" },
  "water-cooler": { w: 0.45, d: 0.45, h: 1.35, color: "blue", what: "a water cooler" },
  fridge: { w: 0.75, d: 0.7, h: 1.7, color: "red", what: "a round-cornered fridge" },
  "vending-machine": { w: 1, d: 0.8, h: 1.9, color: "blue", what: "a vending machine with snacks" },
  "arcade-machine": { w: 0.75, d: 0.85, h: 1.8, color: "purple", what: "an arcade machine" },
  "table-tennis": { w: 2.4, d: 1.4, h: 0.95, color: "green", what: "a table tennis table" },
  "fish-tank": { w: 1.2, d: 0.5, h: 1.3, color: "orange", what: "a fish tank on a stand" },
  "trophy-cabinet": { w: 1.1, d: 0.45, h: 1.6, color: "brown", what: "a glass cabinet with trophies" },
  globe: { w: 0.6, d: 0.6, h: 1.1, color: "brown", what: "a globe on a stand" },
  telescope: { w: 0.9, d: 0.9, h: 1.4, color: "blue", what: "a telescope on a tripod" },
  cat: { w: 0.6, d: 0.45, h: 0.45, color: "orange", what: "a cat on a cushion" },
  "clothes-rail": { w: 1.5, d: 0.55, h: 1.6, color: "pink", what: "a rail of clothes" },
  "washing-machine": { w: 0.95, d: 0.9, h: 1.15, color: "white", what: "a washing machine" },
  "server-rack": { w: 0.9, d: 0.75, h: 1.7, color: "black", what: "a server rack with lights" },
  cauldron: { w: 2, d: 2, h: 1.2, color: "purple", what: "a bubbling cauldron on a rug" },
  planter: { w: 1.6, d: 0.5, h: 0.95, color: "brown", what: "a long wooden planter full of herbs and flowers" },
  "solar-panel": { w: 1.6, d: 0.9, h: 1.25, color: "brown", what: "a tilted solar panel on a wooden stand" },
  "wind-turbine": { w: 0.9, d: 0.6, h: 1.9, color: "white", what: "a small white wind turbine in a bed of grass" },
  "ant-farm": { w: 1.2, d: 0.45, h: 1.35, color: "brown", what: "a glass ant farm with tunnels, on a stand" },
  beehive: { w: 0.8, d: 0.7, h: 1.3, color: "yellow", what: "a stack of beehive boxes with a few bees" },
  hammock: { w: 2.2, d: 0.9, h: 1.25, color: "green", what: "a rope hammock between two posts" },
  "mushroom-lamp": { w: 0.7, d: 0.7, h: 1.35, color: "red", what: "a big spotted mushroom that glows" },
  "log-pile": { w: 1.3, d: 0.6, h: 0.75, color: "brown", what: "a neat pile of logs" },
  poster: { wall: true, w: 0.9, h: 1.2, y: 2.05, color: "orange", text: true, what: "a wall poster with a few words" },
  "neon-sign": { wall: true, w: 2.1, h: 0.6, y: 2.45, color: "pink", text: true, what: "a glowing sign with a few words" },
  banner: { wall: true, w: 0.65, h: 1.5, y: 2.05, color: "red", text: true, what: "a long hanging banner with one short word" },
  painting: { wall: true, w: 1.2, h: 0.85, y: 2.1, color: "blue", what: "a framed landscape" },
  "wall-screen": { wall: true, w: 1.8, h: 1.05, y: 2.1, color: "blue", what: "a big screen with charts" },
  "living-wall": { wall: true, w: 2.7, h: 1.5, y: 2.05, color: "brown", what: "a wall garden in a wooden frame" },
  "hanging-plants": { wall: true, w: 1.3, h: 0.95, y: 2.2, color: "brown", what: "a wall shelf with trailing plants" },
  "honeycomb-shelf": { wall: true, w: 1.3, h: 1.05, y: 2.1, color: "yellow", what: "a honeycomb shelf with jars of honey" },
  dartboard: { wall: true, w: 0.75, h: 0.75, y: 1.95, color: "red", what: "a dartboard" },
};
export const COLORS = {
  red: 0xc4573a, orange: 0xe8743b, yellow: 0xf0c34a, green: 0x5e9e57, teal: 0x2f9c93, blue: 0x2f6fde, purple: 0x7a5cc8,
  pink: 0xe0589a, brown: 0x8c5a3c, black: 0x33363e, white: 0xfffaf0, grey: 0x9aa0a8,
};
export const MAX_DECOR = 16;
export const MAX_TEXT = 18;
export const PLACES = ["lead", "door", "back", "front", "left", "right"];

// What an open floor has when its project has chosen nothing. The cauldron needs a small team's space.
const USUAL = {
  laundry: [{ prop: "washing-machine", near: "back" }], witches: [{ prop: "cauldron", near: "front" }], hub: [{ prop: "server-rack", near: "back" }],
  antfarm: [{ prop: "ant-farm", near: "back" }], beehive: [{ prop: "beehive", near: "front" }, { prop: "honeycomb-shelf", near: "left" }],
  treehouse: [{ prop: "hammock", near: "front" }], burrow: [{ prop: "mushroom-lamp", near: "front" }, { prop: "log-pile", near: "left" }],
};
export function decorOf(floor) {
  if (floor.decor) return floor.decor;
  const open = floor.team.length <= (floor.theme === "witches" ? 7 : 9) && !floor.team.some((m) => m.dept);
  return open && Object.hasOwn(USUAL, floor.theme) ? USUAL[floor.theme] : [];
}

// The furniture every floor has. The room is built from this list too, so what is drawn is what is kept free.
export function fixedOf(layout) {
  const { w: W, d: D } = layout.room;
  if (!layout.depts.length) {
    return { plants: [[6.4, -4.4, 1.1], [-6.35, -4.4, 1.15], [-6.4, 4.3, 1], [2.5, -4.5, 0.7]], shelf: [-1.35, -4.68], bar: [-6.55, -0.65, 0], clock: -1.35, windows: [0.4, 5.1] };
  }
  const past = layout.lead.x + layout.lead.w / 2;
  const windows = [];
  for (let x = past + 3.4; x < W / 2 - 1.5; x += 5.6) windows.push(x);
  return {
    plants: [[W / 2 - 0.6, -D / 2 + 0.6, 1.1], [-W / 2 + 0.6, D / 2 - 0.6, 1], [W / 2 - 0.6, D / 2 - 0.6, 1]],
    shelf: null, bar: [-W / 2 + 9.4, D / 2 - 1.5, -Math.PI / 2], clock: past + 0.9, windows,
  };
}

const box = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

function taken(layout) {
  const { w: W, d: D } = layout.room;
  const fixed = fixedOf(layout);
  const out = [];
  for (const [key, [x, z]] of Object.entries(layout.seats)) {
    // The desk, the chair behind it, and the label that hangs in front.
    out.push({ x0: x - 1.2, x1: x + 1.2, z0: z - 1, z1: z + 1.45 });
    if (key.startsWith("visitor-")) out.push({ x0: x - 1.35, x1: x - 0.55, z0: Math.min(z, layout.aisle), z1: Math.max(z, layout.aisle) });
  }
  out.push({ x0: -W / 2, x1: W / 2, z0: layout.aisle - 0.5, z1: layout.aisle + 0.5 }); // the way in from the door
  const [doorX, doorZ] = layout.door;
  out.push(box(doorX + 0.5, doorZ, 1.6, 1.6));
  out.push(box(layout.leadRug.x, layout.leadRug.z, layout.leadRug.w, layout.leadRug.d));
  for (const [x, z, s] of fixed.plants) out.push(box(x, z, 0.8 * s, 0.8 * s));
  if (fixed.shelf) out.push(box(fixed.shelf[0], fixed.shelf[1], 1.55, 0.6));
  const turned = fixed.bar[2] !== 0;
  out.push(box(fixed.bar[0], fixed.bar[1], turned ? 1.8 : 0.85, turned ? 0.85 : 1.8));
  if (!layout.depts.length) out.push({ x0: 1.95, x1: 5.8, z0: -5, z1: -1.5 }); // QA's corner, behind glass
  if (layout.glass) out.push(box(layout.glass[0], layout.glass[1] + 0.45, 3.1, 3.3));
  // The low partitions round a department.
  for (const z of layout.depts) {
    for (const side of [-1, 1]) out.push(box(z.x + side * (z.w / 2 - 0.05), z.z, 0.16, z.d));
    if (!z.back) out.push(box(z.x, z.z - z.d / 2 + 0.05, z.w, 0.16));
  }
  return out;
}

// The camera looks from the front right, so something tall hides what is behind it, up to this far along each axis.
// A face is at about 0.9 when somebody sits.
const shadow = (h) => Math.max(0, h - 0.9) * 1.15;
function hides(x, z, w, d, h, seats) {
  const reach = shadow(h);
  for (let s = 0.2; s <= reach; s += 0.2) for (const [sx, sz] of seats) if (Math.abs(x - s - sx) < w / 2 + 0.4 && Math.abs(z - s - (sz - 0.42)) < d / 2 + 0.4) return true;
  return false;
}

// Whether it stands in front of the Lead's whiteboard, whose writing starts 1.4 up the back wall.
function coversBoard(layout, x, z, w, d, h) {
  const s = z - d / 2 + layout.room.d / 2;
  return h - s / 1.15 > 1.4 && Math.abs(x - s - layout.leadRug.x) < w / 2 + 1.5;
}

// Where "near" is: one of PLACES, a department's name, or a role. Null when there is no such thing on this floor.
export function spotOf(layout, near) {
  const { w: W, d: D } = layout.room;
  const want = String(near ?? "").trim().toLowerCase();
  const sides = { back: [0.4, -D / 2], front: [-3, D / 2 - 1.2], left: [-W / 2, 0], right: [W / 2, 0], door: [layout.door[0], layout.door[1]], lead: layout.seats.lead };
  if (Object.hasOwn(sides, want)) return sides[want];
  const dept = layout.depts.find((d) => d.key === want);
  if (dept) return [dept.x, dept.z];
  return Object.hasOwn(layout.seats, want) ? layout.seats[want] : null;
}

// An exact spot somebody dragged a thing to: [x, z] in metres from the middle of the room. The thing goes to the free
// spot nearest to it, so a spot that is taken, or outside a room that has since shrunk, still works.
export const MAX_AT = 30;
export const atOf = (item) => (Array.isArray(item?.at) && item.at.length === 2 && item.at.every((n) => Number.isFinite(n) && Math.abs(n) <= MAX_AT) ? item.at : null);

// Auto arrange: what each kind of thing is usually near, so a room reads as tidy groups. Pinned spots are let go.
const SEATS = ["sofa", "armchair", "beanbag", "coffee-table", "hammock"];
const GAMES = ["arcade-machine", "table-tennis", "dartboard", "telescope", "globe"];
const KITCHEN = ["fridge", "vending-machine", "water-cooler"];
export function arrange(decor) {
  let green = 0;
  return decor.map((item) => {
    const { at, near, ...rest } = item;
    let place = "back";
    if (SEATS.includes(item.prop)) place = "front";
    else if (GAMES.includes(item.prop) || KITCHEN.includes(item.prop)) place = "right";
    else if (["plant", "tree", "planter", "mushroom-lamp", "lamp"].includes(item.prop)) place = ["left", "front", "right"][green++ % 3];
    else if (item.prop === "cat") place = "lead";
    else if (PROPS[item.prop]?.wall) place = item.prop === "neon-sign" || item.prop === "poster" ? "back" : "left";
    else if (["cauldron", "beehive", "log-pile", "boxes", "workbench"].includes(item.prop)) place = "left";
    return { ...rest, near: place };
  });
}

// Returns { placed: [{ prop, color, text, x, y, z, turn, index }], left: [the items there was no room for] }.
// `index` is where it is in `decor`.
// `turn` is 0 for a back to the back wall and a quarter for a back to the left wall.
export function placeDecor(layout, decor) {
  const { w: W, d: D } = layout.room;
  const fixed = fixedOf(layout);
  const full = taken(layout);
  const seats = Object.values(layout.seats);
  // The parts of each wall that are in use: [from, to], along x on the back wall and along z on the left one.
  const back = [[layout.leadRug.x - 1.6, layout.leadRug.x + 1.6], [fixed.clock - 0.45, fixed.clock + 0.45], ...fixed.windows.map((x) => [x - 1.15, x + 1.15])];
  const side = [[layout.door[1] - 0.8, layout.door[1] + 0.8]];
  const placed = [];
  const left = [];

  for (const [index, item] of decor.entries()) {
    const def = Object.hasOwn(PROPS, item.prop) ? PROPS[item.prop] : null;
    if (!def) continue;
    const goal = atOf(item) ?? spotOf(layout, item.near);
    let best = null;
    const offer = (spot, cost) => { if (!best || cost < best.cost - 1e-9) best = { ...spot, cost }; };
    const far = (x, z) => (goal ? Math.hypot(x - goal[0], z - goal[1]) : 0);

    if (def.wall) {
      const half = def.w / 2 + 0.1;
      const clear = (used, at) => used.every(([a, b]) => at + half <= a || at - half >= b);
      for (let x = -W / 2 + half; x <= W / 2 - half; x += 0.1) if (clear(back, x)) offer({ x, z: -D / 2 + 0.05, turn: 0 }, far(x, -D / 2) + (goal ? 0 : Math.abs(x) * 0.05));
      for (let z = -D / 2 + half + 0.2; z <= D / 2 - half; z += 0.1) if (clear(side, z)) offer({ x: -W / 2 + 0.05, z, turn: Math.PI / 2 }, far(-W / 2, z) + (goal ? 0 : 1 + Math.abs(z) * 0.05));
      if (best) (best.turn ? side : back).push(best.turn ? [best.z - half, best.z + half] : [best.x - half, best.x + half]);
    } else {
      for (const turn of [0, Math.PI / 2]) {
        const [w, d] = turn ? [def.d, def.w] : [def.w, def.d];
        for (let x = -W / 2 + w / 2 + 0.08; x <= W / 2 - w / 2 - 0.05; x += 0.15) {
          // Only against the left wall is there a reason to turn.
          if (turn && x > -W / 2 + w / 2 + 0.1) break;
          for (let z = -D / 2 + d / 2 + 0.08; z <= D / 2 - d / 2 - 0.05; z += 0.15) {
            const wall = Math.min(z - d / 2 + D / 2, x - w / 2 + W / 2);
            // Tall things belong against a wall; the rest only a little.
            // The whiteboard is covered only when there is nowhere else.
            const cost = far(x, z) + wall * (def.h > 1.1 ? 0.35 : 0.12) + (coversBoard(layout, x, z, w, d, def.h) ? 50 : 0);
            if (best && cost >= best.cost - 1e-9) continue; // before the slow checks
            const here = box(x, z, w + 0.12, d + 0.12);
            if (full.some((b) => hit(here, b)) || hides(x, z, w, d, def.h, seats)) continue;
            offer({ x, z, turn }, cost);
          }
        }
      }
      if (best) {
        const [w, d] = best.turn ? [def.d, def.w] : [def.w, def.d];
        full.push(box(best.x, best.z, w + 0.12, d + 0.12));
      }
    }
    if (best) placed.push({ prop: item.prop, color: COLORS[item.color] ?? COLORS[def.color], text: def.text ? item.text ?? "" : "", x: best.x, y: def.wall ? def.y : 0, z: best.z, turn: best.turn, index });
    else left.push(item);
  }
  return { placed, left };
}
