// The room. Draws whatever app.js says each desk is doing; it decides nothing about the work itself.
import * as THREE from "./vendor/three.module.js";
import { fixedOf, placeDecor } from "./decor.js";
import { THEMES, layoutOf, tonesOf } from "./floors.js";
import { createPerson, mesh, paint, personOf, softBox } from "./people.js";
import { createProp } from "./props.js";

export const MODEL_COLORS = { opus: "#7a5cc8", sonnet: "#d9691e", haiku: "#1f8f83", fable: "#cf3f6c", deepseek: "#2f6fde", codex: "#3f4650", gemini: "#c99a12", unknown: "#777c85" };

const BUBBLES = { edit: ["✎", "#e07b1f"], shell: [">_", "#2f8f5b"], read: ["≡", "#2f7fd0"], search: ["⌕", "#7a5cc8"], delegate: ["➜", "#cf3f6c"], other: ["•", "#777c85"], ask: ["?", "#d09b12"] };
const SIGNS = { "needs-owner": ["!", "#d09b12"], stalled: ["?", "#777c85"], failed: ["✕", "#c23b3b"], timeout: ["⧗", "#c23b3b"], lost: ["✕", "#c23b3b"], unstarted: ["✕", "#c23b3b"], done: ["✓", "#2f8f5b"], think: ["…", "#5b6472"] };

const discs = new Map();
function disc(text, color) {
  const id = text + color;
  if (!discs.has(id)) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#fffaf0";
    g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.fillStyle = "#fff";
    g.font = `800 ${text.length > 1 ? 50 : 72}px "Segoe UI", "Segoe UI Symbol", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 64, 68);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    discs.set(id, new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  }
  return discs.get(id);
}

function canvasTexture(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, texture, g: canvas.getContext("2d") };
}

const cylinder = (top, bottom, h, n = 18) => new THREE.CylinderGeometry(top, bottom, h, n);

function floorTexture(tones, w, d) {
  const { texture, g } = canvasTexture(1024, 1024);
  for (let row = 0; row < 16; row += 1) {
    for (let col = -1; col < 4; col += 1) {
      g.fillStyle = tones[(row * 7 + col * 3 + 8) % 4];
      g.fillRect(col * 300 + (row % 3) * 100, row * 64, 298, 62);
    }
  }
  // The boards keep their size on a bigger floor.
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(w / 14, d / 10);
  return texture;
}

function buildRoom(room, { theme, layout, decor }) {
  const look = THEMES[theme];
  const fixed = fixedOf(layout);
  const add = (g, m, x, y, z, parent = room) => mesh(g, m, x, y, z, parent);
  const { w: W, d: D } = layout.room;
  const open = !layout.depts.length;
  const [doorX, doorZ] = layout.door;

  const gap = add(softBox(W + 0.5, 0.35, D + 0.5, 0.08), 0x9b6238, 0, -0.2, 0);
  gap.castShadow = false;
  const floor = add(new THREE.PlaneGeometry(W, D), new THREE.MeshLambertMaterial({ map: floorTexture(look.boards, W, D) }), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const wall = (color, i) => (look.glow ? paint(color, { emissive: look.glow[i] }) : color);
  add(softBox(W + 0.5, 3.2, 0.25, 0.03), wall(look.wall, 0), 0, 1.6, -D / 2 - 0.12);
  add(softBox(0.25, 3.2, D + 0.5, 0.03), wall(look.side, 1), -W / 2 - 0.12, 1.6, 0);
  add(softBox(W, 0.16, 0.05, 0.01), 0xb5764a, 0, 0.08, -D / 2 + 0.03);
  add(softBox(0.05, 0.16, D, 0.01), 0xb5764a, -W / 2 + 0.03, 0.08, 0);
  // A painted band along the walls gives the room its colour.
  add(softBox(W, 0.9, 0.02, 0.005), look.band, 0, 0.6, -D / 2 + 0.02).castShadow = false;
  add(softBox(0.02, 0.9, D, 0.005), look.sideBand, -W / 2 + 0.02, 0.6, 0).castShadow = false;

  const sky = new THREE.MeshBasicMaterial({ color: 0xbfe6f2 });
  // Windows in the back wall: two on an open floor, a row of them past the Lead's board on a floor with departments.
  for (const x of fixed.windows) {
    const z = -D / 2;
    add(softBox(2.0, 1.35, 0.1, 0.03), 0xfffaf0, x, 2.05, z + 0.03);
    add(new THREE.PlaneGeometry(1.8, 1.15), sky, x, 2.05, z + 0.09).castShadow = false;
    add(softBox(0.05, 1.15, 0.04, 0.01), 0xfffaf0, x, 2.05, z + 0.1);
    add(softBox(2.2, 0.08, 0.24, 0.02), 0xfffaf0, x, 1.35, z + 0.12);
  }

  // Door, on the left wall; visitors come and go through it.
  add(softBox(0.1, 2.3, 1.3, 0.03), 0x8c5a3c, doorX - 0.26, 1.15, doorZ);
  add(softBox(0.08, 2.1, 1.1, 0.03), look.door ?? 0xc4573a, doorX - 0.22, 1.06, doorZ);
  add(new THREE.SphereGeometry(0.06, 12, 10), 0xf0c987, doorX - 0.14, 1.02, doorZ + 0.38);
  const mat = add(softBox(0.9, 0.03, 1.3, 0.01), 0x4f6b66, doorX + 0.4, 0.015, doorZ);
  mat.castShadow = false;

  // The Lead's corner: rug and whiteboard.
  const lead = layout.leadRug;
  add(softBox(lead.w + 0.3, 0.03, lead.d + 0.3, 0.01), 0xf0c987, lead.x, 0.015, lead.z).castShadow = false;
  add(softBox(lead.w, 0.03, lead.d, 0.01), look.rug, lead.x, 0.025, lead.z).castShadow = false;
  const board = canvasTexture(768, 384);
  add(softBox(3.0, 1.56, 0.08, 0.03), 0xb9bec5, lead.x, 2.12, -D / 2 + 0.04);
  add(new THREE.PlaneGeometry(2.86, 1.43), new THREE.MeshBasicMaterial({ map: board.texture }), lead.x, 2.12, -D / 2 + 0.1).castShadow = false;

  // QA sits behind glass: they judge work they did not write.
  const glass = new THREE.MeshLambertMaterial({ color: 0xbfe6f2, transparent: true, opacity: 0.28, depthWrite: false });
  if (open) {
    add(softBox(0.06, 1.25, 3.1, 0.02), glass, 2.05, 0.63, -3.4).castShadow = false;
    add(softBox(0.1, 0.06, 3.1, 0.02), 0xffffff, 2.05, 1.28, -3.4);
    add(softBox(0.1, 1.28, 0.1, 0.02), 0xffffff, 2.05, 0.64, -1.85);
    add(softBox(3.6, 0.03, 2.8, 0.01), look.glassRug ?? 0x8db4c9, 3.95, 0.015, -2.95).castShadow = false;
  } else if (layout.glass) {
    // Inside its department the glass room is a corner of two panes round QA's cell, on a blue rug.
    const [gx, gz] = layout.glass;
    add(softBox(3.0, 0.03, 3.2, 0.01), look.glassRug ?? 0x8db4c9, gx, 0.035, gz + 0.45).castShadow = false;
    add(softBox(0.06, 1.25, 3.2, 0.02), glass, gx - 1.5, 0.63, gz + 0.45).castShadow = false;
    add(softBox(3.0, 1.25, 0.06, 0.02), glass, gx, 0.63, gz - 1.15).castShadow = false;
    add(softBox(0.1, 0.06, 3.2, 0.02), 0xffffff, gx - 1.5, 1.28, gz + 0.45);
    add(softBox(3.0, 0.06, 0.1, 0.02), 0xffffff, gx, 1.28, gz - 1.15);
    add(softBox(0.1, 1.28, 0.1, 0.02), 0xffffff, gx - 1.5, 0.64, gz + 2.05);
    add(softBox(0.1, 1.28, 0.1, 0.02), 0xffffff, gx - 1.5, 0.64, gz - 1.15);
  }

  // Clock, showing the real time.
  const clock = new THREE.Group();
  clock.position.set(fixed.clock, 2.5, -D / 2 + 0.07);
  room.add(clock);
  add(cylinder(0.33, 0.33, 0.07, 28), 0x2b2d33, 0, 0, 0, clock).rotation.x = Math.PI / 2;
  add(cylinder(0.28, 0.28, 0.08, 28), 0xfffaf0, 0, 0, 0.005, clock).rotation.x = Math.PI / 2;
  const hands = [[0.15, 0.035], [0.23, 0.022]].map(([length, width]) => {
    const g = softBox(width, length, 0.015, 0.004).clone();
    g.translate(0, length / 2, 0);
    return add(g, 0x2b2d33, 0, 0, 0.055, clock);
  });

  // Bookshelf between the Lead and the window.
  if (fixed.shelf) {
    const shelf = new THREE.Group();
    shelf.position.set(fixed.shelf[0], 0, fixed.shelf[1]);
    room.add(shelf);
    add(softBox(1.5, 1.75, 0.42, 0.03), 0x8c5a3c, 0, 0.875, 0, shelf);
    const books = [0xc4573a, 0x2f6fde, 0x5e9e57, 0xf0c987, 0x7a5cc8, 0xe0589a, 0xfffaf0];
    for (let row = 0; row < 3; row += 1) {
      add(softBox(1.36, 0.46, 0.06, 0.01), 0x5f3a26, 0, 0.36 + row * 0.54, 0.2, shelf);
      for (let i = 0, x = -0.6; x < 0.55; i += 1) {
        const w = 0.08 + ((i * 5 + row * 3) % 4) * 0.02;
        const h = 0.28 + ((i * 3 + row) % 4) * 0.035;
        if ((i + row * 2) % 7 !== 5) add(softBox(w, h, 0.2, 0.01), books[(i * 2 + row * 3) % 7], x + w / 2, 0.14 + row * 0.54 + h / 2, 0.2, shelf);
        x += w + 0.015;
      }
    }
  }

  const plant = (x, z, s) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    room.add(g);
    add(cylinder(0.27, 0.19, 0.42), 0xfffaf0, 0, 0.21, 0, g);
    for (let i = 0; i < 9; i += 1) {
      const leaf = add(new THREE.SphereGeometry(1, 10, 8), i % 2 ? 0x5e9e57 : 0x3f7d4a, Math.cos(i * 2.4) * 0.2, 0.75 + (i % 3) * 0.17, Math.sin(i * 2.4) * 0.2, g);
      leaf.scale.set(0.11, 0.38, 0.05);
      leaf.rotation.set(Math.sin(i * 2.4) * 0.6, -i * 2.4, -Math.cos(i * 2.4) * 0.6);
    }
  };
  // Coffee corner: under the wall band on the left, or at the front among the visitors.
  const bar = new THREE.Group();
  room.add(bar);
  for (const at of fixed.plants) plant(...at);
  bar.position.set(fixed.bar[0], 0, fixed.bar[1]);
  bar.rotation.y = fixed.bar[2];
  add(softBox(0.75, 0.9, 1.7, 0.03), 0xfffaf0, 0, 0.45, 0, bar);
  add(softBox(0.82, 0.07, 1.78, 0.02), 0x8c5a3c, 0, 0.93, 0, bar);
  add(softBox(0.42, 0.55, 0.42, 0.04), 0x2b2d33, -0.05, 1.23, -0.45, bar);
  add(softBox(0.05, 0.1, 0.2, 0.01), 0xe8553f, 0.17, 1.35, -0.45, bar);
  for (const [z, c] of [[0.1, 0xe0589a], [0.3, 0xf0c987], [0.5, 0x2aa3d9]]) add(cylinder(0.065, 0.055, 0.13), c, 0.05, 1.03, z, bar);

  if (!open) buildZones(room, layout, tonesOf(theme));
  // What the project chose for its floor.
  const textures = [floor.material.map, board.texture];
  const props = [];
  for (const item of placeDecor(layout, decor).placed) {
    const prop = createProp(item);
    prop.group.position.set(item.x, item.y, item.z);
    prop.group.rotation.y = item.turn;
    room.add(prop.group);
    textures.push(...prop.textures);
    props.push({ group: prop.group, index: item.index });
  }
  return { board, hands, sky, textures, props };
}

// The areas of a floor with departments: a rug in the department's colour with a darker edge, and low partitions at
// its sides and, away from the wall, at its back. The visitors get a grey one. The names are signs on the page.
function buildZones(room, { depts, visitors }, tones) {
  const tone = (color, k) => new THREE.Color(color).multiplyScalar(k).getHex();
  for (const z of [...depts, { ...visitors, tone: -1 }]) {
    const color = z.tone < 0 ? 0xc9c4ba : tones[z.tone];
    mesh(softBox(z.w - 0.1, 0.03, z.d - 0.1, 0.01), tone(color, 0.78), z.x, 0.015, z.z, room).castShadow = false;
    mesh(softBox(z.w - 0.4, 0.03, z.d - 0.4, 0.01), color, z.x, 0.03, z.z, room).castShadow = false;
    if (z.tone < 0) continue;
    const wall = tone(color, 0.62);
    for (const side of [-1, 1]) mesh(softBox(0.1, 0.5, z.d - 0.1, 0.02), wall, z.x + side * (z.w / 2 - 0.05), 0.25, z.z, room);
    if (!z.back) mesh(softBox(z.w - 0.1, 0.5, 0.1, 0.02), wall, z.x, 0.25, z.z - z.d / 2 + 0.05, room);
  }
}

function buildDesk(room, key, [x, z], team, theme, leadLook) {
  const role = key.startsWith("visitor-") ? "visitor" : key;
  const look = personOf(role, role === "lead" ? leadLook : team.find((m) => m.role === role));
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  room.add(g);
  const add = (geo, m, px, py, pz, parent = g) => mesh(geo, m, px, py, pz, parent);
  const lead = role === "lead";
  const wide = lead ? 2.1 : 1.65;

  add(softBox(wide, 0.07, 0.82, 0.03), lead ? 0x7a4b2e : 0xf0cf9c, 0, 0.74, 0.35);
  for (const side of [-1, 1]) add(softBox(0.08, 0.72, 0.7, 0.02), lead ? 0x5f3a26 : 0xfffaf0, side * (wide / 2 - 0.1), 0.36, 0.35);
  add(softBox(wide - 0.2, 0.4, 0.04, 0.01), lead ? 0x6b4128 : look.shirt, 0, 0.5, 0.68);

  const chair = new THREE.Group();
  chair.position.set(0, 0, -0.42);
  g.add(chair);
  add(softBox(0.56, 0.1, 0.52, 0.04), 0x3f4a5a, 0, 0.36, 0, chair);
  add(softBox(0.54, 0.62, 0.09, 0.04), lead ? 0x7a2f2f : 0x3f4a5a, 0, 0.82, -0.3, chair);
  add(cylinder(0.04, 0.04, 0.28, 8), 0x8a8f98, 0, 0.18, 0, chair);
  for (let i = 0; i < 5; i += 1) {
    const foot = add(softBox(0.3, 0.05, 0.06, 0.015), 0x2b2d33, Math.cos(i * 1.257) * 0.14, 0.05, Math.sin(i * 1.257) * 0.14, chair);
    foot.rotation.y = -i * 1.257;
  }

  // The camera is at front right, so the screen stands at the left and never hides the face. Its back carries the
  // colour of the model at work; its glow lights the desk.
  const glow = new THREE.MeshBasicMaterial({ color: 0x1b1f27 });
  const monitors = role === "ops" ? [[-0.5, 0.62], [0.12, 0.2]] : [[-0.42, 0.42]];
  for (const [mx, turn] of monitors) {
    const m = new THREE.Group();
    m.position.set(mx, 0.78, 0.5);
    m.rotation.y = Math.PI + turn * -1;
    g.add(m);
    const low = mx > 0;
    add(softBox(0.26, 0.03, 0.18, 0.01), 0x2b2d33, 0, 0.015, 0, m);
    add(softBox(0.05, 0.16, 0.04, 0.01), 0x2b2d33, 0, 0.08, 0, m);
    add(softBox(low ? 0.4 : 0.62, low ? 0.26 : 0.4, 0.05, 0.02), 0x33363e, 0, low ? 0.25 : 0.33, 0, m);
    add(new THREE.PlaneGeometry(low ? 0.35 : 0.56, low ? 0.21 : 0.34), glow, 0, low ? 0.25 : 0.33, 0.03, m).castShadow = false;
    const badge = add(new THREE.CircleGeometry(low ? 0.05 : 0.085, 24), glow, 0, low ? 0.25 : 0.33, -0.03, m);
    badge.rotation.y = Math.PI;
    badge.castShadow = false;
  }
  add(softBox(0.46, 0.025, 0.16, 0.01), 0xfffaf0, 0.02, 0.785, 0.1);
  add(softBox(0.32, 0.05, 0.42, 0.015), 0x8a8f98, wide / 2 - 0.26, 0.79, 0.42);
  const paper = add(softBox(0.27, 0.06, 0.36, 0.01), 0xfff8e7, wide / 2 - 0.26, 0.84, 0.42);
  if (role === "firmware") {
    add(softBox(0.2, 0.02, 0.13, 0.005), 0x2f7d46, 0.2, 0.79, 0.58);
    add(softBox(0.06, 0.03, 0.06, 0.005), 0x2b2d33, 0.2, 0.805, 0.58);
  }
  if (role === "billing") for (let i = 0; i < 4; i += 1) add(cylinder(0.055, 0.055, 0.025, 16), i % 2 ? 0xf0c34a : 0xd9a21b, 0.24, 0.79 + i * 0.026, 0.6);
  if (role === "ui") [0xe0589a, 0xf0c34a, 0x2aa3d9].forEach((c, i) => add(softBox(0.09, 0.015, 0.13, 0.004), c, 0.1 + i * 0.1, 0.785, 0.6));
  if (role === "assistant") [0x2f6fde, 0xc4573a, 0xf0c34a].forEach((c, i) => add(softBox(0.22, 0.04, 0.16, 0.008), c, 0.2, 0.795 + i * 0.04, 0.58));
  if (role === "artist") {
    add(softBox(0.13, 0.13, 0.13, 0.015), 0xe8743b, 0.14, 0.845, 0.58).rotation.y = 0.5;
    add(new THREE.ConeGeometry(0.075, 0.16, 20), 0x2aa3d9, 0.32, 0.855, 0.6);
  }
  if (role === "developer") {
    add(cylinder(0.055, 0.045, 0.13, 18), 0xfffaf0, 0.16, 0.84, 0.58);
    add(softBox(0.13, 0.1, 0.1, 0.02), 0xf2a93b, 0.34, 0.83, 0.6).rotation.y = 0.4;
  }
  if (role === "rules") {
    // Four cards fanned out, one of each colour.
    [0xc7333d, 0x3366b8, 0x458c4d, 0xd6a11f].forEach((c, i) => { add(softBox(0.12, 0.012, 0.18, 0.004), c, 0.06 + i * 0.09, 0.785 + i * 0.008, 0.58).rotation.y = 0.35 - i * 0.23; });
  }
  if (role === "3d") {
    add(cylinder(0.08, 0.1, 0.04, 20), 0x2b2d33, 0.22, 0.795, 0.58);
    add(new THREE.IcosahedronGeometry(0.1), new THREE.MeshLambertMaterial({ color: 0x35d0c8, flatShading: true }), 0.22, 0.92, 0.58);
  }
  if (role === "chat") {
    const plane = add(new THREE.ConeGeometry(0.07, 0.22, 3), 0xffffff, 0.22, 0.83, 0.58);
    plane.rotation.set(Math.PI / 2, 0, 0.6);
  }

  const person = createPerson(role, look, theme);
  g.add(person.root);
  const sign = new THREE.Sprite(SIGNS ? disc(...SIGNS.think) : undefined);
  sign.scale.setScalar(0.42);
  sign.visible = false;
  sign.renderOrder = 5;
  g.add(sign);
  return {
    key, role, group: g, chair, person, glow, paper, sign, seat: new THREE.Vector3(0, 0, -0.42), tray: new THREE.Vector3(x + wide / 2 - 0.26, 0.95, z + 0.42),
    view: null, path: null, here: role !== "visitor", spin: 0,
  };
}

const POSE = { idle: "idle", away: "idle", offline: "idle", assigned: "ready", stalled: "wait", done: "cheer", failed: "slump", timeout: "slump", lost: "slump", unstarted: "idle", cancelled: "idle", thinking: "think", supervising: "watch", "needs-owner": "hail" };
const KIND_POSE = { edit: "type", shell: "type", read: "read", search: "read", delegate: "type", think: "think", other: "type", ask: "hail" };
const STANDING = new Set(["watch", "hail"]);

// The camera looks from the same corner at every floor: these are its sideways and upward directions.
const AT = new THREE.Vector3(0, 0.75, 0);
const EYE = new THREE.Vector3(17, 15.5, 17);
const FORWARD = AT.clone().sub(EYE).normalize();
const RIGHT = new THREE.Vector3().crossVectors(FORWARD, new THREE.Vector3(0, 1, 0)).normalize();
const UP = new THREE.Vector3().crossVectors(RIGHT, FORWARD);

// building() says whether Builder mode is on: then a thing in the room can be picked and dragged.
export function createScene(canvas, { onFrame, onPick, onFocus = () => {}, building = () => false, onPickProp = () => {}, onDropProp = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0xb98a63, 2.1));
  const sun = new THREE.DirectionalLight(0xffe3b8, 2.3);
  sun.position.set(3, 13, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const shade = (k) => {
    Object.assign(sun.shadow.camera, { left: -11 * k, right: 11 * k, top: 10 * k, bottom: -10 * k, near: 1, far: 34 * k });
    sun.shadow.camera.updateProjectionMatrix();
  };
  shade(1);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 5;
  scene.add(sun);

  // A floor is built the first time it is looked at, and again if its team or colours change. Only the one being
  // looked at is shown.
  const floors = new Map();
  let floor = null;
  let minute = -1;
  function build(plan) {
    const old = floors.get(plan.id);
    if (old?.key === plan.key) return Object.assign(old, { level: plan.level });
    if (old) {
      old.group.removeFromParent();
      for (const texture of old.room.textures) texture.dispose();
      // Builder mode draws a floor again on every change; what is shared is uploaded again when next drawn.
      old.group.traverse((o) => o.geometry?.dispose());
    }
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    const layout = layoutOf(plan.team);
    const desks = new Map(Object.entries(layout.seats).map(([key, at]) => [key, buildDesk(group, key, at, plan.team, plan.theme, plan.lead)]));
    // A bigger room is seen from further away, so that all of it fits; the 14 by 10 room is the measure.
    const k = Math.max(1, (layout.room.w + layout.room.d) / 24);
    floors.set(plan.id, { id: plan.id, key: plan.key, level: plan.level, group, layout, k, room: buildRoom(group, { ...plan, layout }), desks });
    minute = -1; // so the new room's clock is set
    return floors.get(plan.id);
  }
  const flying = []; // folders and bubbles on their way somewhere
  let still = false;
  let zoom = 1;
  const pan = new THREE.Vector2();
  const size = { w: 1, h: 1 };
  let focused = null; // the department the camera went to, if any
  const reach = () => Math.max(1, floor?.k ?? 1);

  function frame() {
    const rect = canvas.getBoundingClientRect();
    size.w = Math.max(1, rect.width);
    size.h = Math.max(1, rect.height);
    renderer.setSize(size.w, size.h, false);
    const aspect = size.w / size.h;
    const height = (Math.max(14, 18.2 / aspect) * reach()) / zoom;
    Object.assign(camera, { left: (-height * aspect) / 2, right: (height * aspect) / 2, top: height / 2, bottom: -height / 2 });
    camera.position.set(17, 15.5, 17);
    camera.lookAt(0, 0.75, 0);
    camera.updateProjectionMatrix();
    camera.translateX(pan.x);
    camera.translateY(pan.y);
    camera.updateMatrixWorld();
  }
  new ResizeObserver(frame).observe(canvas);

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom = Math.min(2.6 * reach(), Math.max(0.85, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    frame();
  }, { passive: false });
  let drag = null;
  const ray = new THREE.Raycaster();
  const aim = (e) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / size.w) * 2 - 1, 1 - ((e.clientY - rect.top) / size.h) * 2), camera);
    return ray;
  };
  const nearest = (list, groupOf) => list.map((x) => ({ x, at: ray.intersectObject(groupOf(x), true)[0]?.distance ?? Infinity })).sort((a, b) => a.at - b.at)[0];
  // Where the pointer meets the level a thing stands at: the floor, or the height a wall thing hangs.
  const levelOf = (group) => ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -group.position.y - floor.group.position.y), new THREE.Vector3());
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
    if (!building() || !floor) return;
    aim(e);
    const hit = nearest(floor.room.props, (p) => p.group);
    const point = hit?.at < Infinity ? levelOf(hit.x.group) : null;
    if (point) Object.assign(drag, { prop: hit.x, off: [hit.x.group.position.x - point.x, hit.x.group.position.z - point.z] });
  });
  canvas.addEventListener("pointermove", (e) => {
    canvas.style.cursor = building() ? (drag?.prop ? "grabbing" : "grab") : "";
    if (!drag) return;
    const unit = (camera.right - camera.left) / size.w;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4 || drag.moved) {
      if (drag.prop) {
        aim(e);
        const point = levelOf(drag.prop.group);
        if (point) drag.prop.group.position.set(point.x + drag.off[0], drag.prop.group.position.y, point.z + drag.off[1]);
        drag.moved = true;
        return;
      }
      pan.x = Math.min(6 * reach(), Math.max(-6 * reach(), pan.x - (e.clientX - drag.x) * unit));
      pan.y = Math.min(5 * reach(), Math.max(-5 * reach(), pan.y + (e.clientY - drag.y) * unit));
      Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true });
      frame();
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    const was = drag;
    drag = null;
    if (!was || !floor) return;
    // A dropped thing goes where the hub would put it, nearest to where it was let go.
    if (was.prop && was.moved) return onDropProp(was.prop.index, was.prop.group.position.x, was.prop.group.position.z);
    if (was.moved) return;
    if (was.prop) return onPickProp(was.prop.index);
    aim(e);
    const hit = nearest([...floor.desks.values()], (d) => d.group);
    if (hit.at < Infinity) onPick(hit.x.key);
  });
  const home = () => { zoom = 1; pan.set(0, 0); focused = null; onFocus(null); frame(); };
  canvas.addEventListener("dblclick", home);

  // Takes the camera to one department, or back to the whole floor when it is already there.
  function focus(key) {
    const dept = floor?.layout.depts.find((d) => d.key === key);
    if (!dept || focused === key) return home();
    const corners = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [0, 1.6].map((y) => new THREE.Vector3(dept.x + (sx * dept.w) / 2, y, dept.z + (sz * dept.d) / 2).sub(AT))));
    const [r, u] = [RIGHT, UP].map((axis) => corners.map((c) => c.dot(axis)));
    const [wide, high] = [Math.max(...r) - Math.min(...r), Math.max(...u) - Math.min(...u)];
    const aspect = size.w / size.h;
    const base = Math.max(14, 18.2 / aspect) * reach();
    zoom = Math.min(3.2 * reach(), Math.max(0.85, Math.min((base * aspect) / (wide * 1.15 + 1), base / (high * 1.15 + 2.6))));
    pan.set((Math.max(...r) + Math.min(...r)) / 2, (Math.max(...u) + Math.min(...u)) / 2);
    focused = key;
    onFocus(key);
    frame();
  }

  function drawBoard(counts) {
    const { g, canvas: c, texture } = floor.room.board;
    g.fillStyle = "#fbfaf5";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#2f4b7c";
    g.font = "700 52px 'Segoe Print', 'Comic Sans MS', sans-serif";
    g.textAlign = "left";
    g.fillText("Last 24 hours", 40, 78);
    g.fillRect(40, 96, 350, 5);
    [["working now", counts.active, "#d9691e"], ["finished", counts.done, "#2f8f5b"], ["problems", counts.problems, "#c23b3b"]].forEach(([label, n, color], i) => {
      g.textAlign = "center";
      g.fillStyle = color;
      g.font = "700 130px 'Segoe Print', 'Comic Sans MS', sans-serif";
      g.fillText(String(n), 135 + i * 250, 252);
      g.font = "600 36px 'Segoe Print', 'Comic Sans MS', sans-serif";
      g.fillText(label, 135 + i * 250, 326);
    });
    texture.needsUpdate = true;
  }

  function bubble(key, kind) {
    const desk = floor.desks.get(key);
    if (still || !desk || flying.length > 24) return;
    const sprite = new THREE.Sprite(disc(...(BUBBLES[kind] ?? BUBBLES.other)));
    sprite.renderOrder = 6;
    floor.group.add(sprite);
    const waiting = flying.filter((f) => f.key === key).length;
    const from = desk.group.position.clone().add(new THREE.Vector3(0.1, 1.55, -0.3));
    flying.push({ key, object: sprite, t: -waiting * 0.28, span: 1.7, step: (k) => {
      sprite.position.copy(from).add(new THREE.Vector3(Math.sin(k * 7) * 0.12 + k * 0.5, k * 1.5, 0));
      const pop = k < 0.15 ? k / 0.15 : (k > 0.85 ? (1 - k) / 0.15 : 1);
      sprite.scale.setScalar(Math.max(0.001, 0.46 * pop));
    } });
  }

  function folder(fromKey, toKey, color, result) {
    const [from, to] = [floor.desks.get(fromKey), floor.desks.get(toKey)];
    if (still || !from || !to) return;
    const g = new THREE.Group();
    mesh(softBox(0.46, 0.06, 0.6, 0.015), 0xffdf8e, 0, 0, 0, g);
    mesh(softBox(0.4, 0.05, 0.52, 0.01), 0xffffff, 0, 0.04, 0, g);
    mesh(softBox(0.2, 0.08, 0.14, 0.01), paint(new THREE.Color(color).getHex()), 0.1, 0.02, -0.34, g);
    if (result) {
      const mark = new THREE.Sprite(disc(...SIGNS[result]));
      mark.position.y = 0.45;
      mark.scale.setScalar(0.42);
      g.add(mark);
    }
    floor.group.add(g);
    const middle = from.tray.clone().lerp(to.tray, 0.5).setY(3.4);
    const curve = new THREE.QuadraticBezierCurve3(from.tray.clone(), middle, to.tray.clone());
    flying.push({ object: g, t: 0, span: 1.7, step: (k) => {
      const e = k * k * (3 - 2 * k);
      curve.getPoint(e, g.position);
      g.rotation.set(Math.sin(e * Math.PI) * 0.5, e * Math.PI * 2, 0);
    } });
  }

  function route(desk, coming) {
    const seat = desk.group.position.clone().add(desk.seat);
    const { door, aisle } = floor.layout;
    const points = [new THREE.Vector3(door[0], 0, door[1]), new THREE.Vector3(door[0] + 0.7, 0, aisle), new THREE.Vector3(seat.x - 0.95, 0, aisle), new THREE.Vector3(seat.x - 0.95, 0, seat.z), seat];
    desk.path = { points: coming ? points : points.reverse(), leg: 0, coming };
    desk.person.root.position.copy(desk.path.points[0]).sub(desk.group.position);
    desk.here = true;
  }

  // Going up, the next floor comes down into view; going down, it comes up.
  function show(plan) {
    const from = floor;
    for (const f of flying.splice(0)) f.object.removeFromParent();
    if (from) from.group.visible = false;
    floor = build(plan);
    if (focused || (from && from.k !== floor.k)) { zoom = 1; pan.set(0, 0); focused = null; onFocus(null); }
    shade(floor.k);
    frame();
    floor.group.visible = true;
    floor.group.position.y = from && from.id !== floor.id && !still ? Math.sign(floor.level - from.level) * 7 : 0;
  }

  function update(view) {
    still = view.still;
    if (floor?.id !== view.floor.id || floor.key !== view.floor.key) show(view.floor);
    drawBoard(view.counts);
    for (const desk of floor.desks.values()) {
      const next = view.desks.find((d) => d.key === desk.key) ?? null;
      if (view.first) desk.path = null;
      if (desk.role === "visitor") {
        if (next && !desk.view) { if (still || view.first) desk.here = true; else route(desk, true); }
        if (!next && desk.view) { if (still || view.first) desk.here = false; else route(desk, false); }
      }
      if (!view.first && next?.status === "done" && desk.view && desk.view.status !== "done") desk.spin = 1;
      desk.view = next;
      const lit = next && ["working", "thinking", "assigned", "stalled", "supervising", "needs-owner"].includes(next.status);
      desk.glow.color.set(lit ? MODEL_COLORS[next.family] : "#1b1f27");
      desk.paper.scale.y = next?.task ? 1.6 : 0.5;
      const sign = next && (SIGNS[next.status] ?? (next.status === "thinking" || next.kind === "think" ? SIGNS.think : null));
      desk.sign.visible = Boolean(sign);
      if (sign) desk.sign.material = disc(...sign);
    }
    for (const f of view.folders) folder(f.from, f.to, MODEL_COLORS[f.family], f.result);
    for (const b of view.bubbles) bubble(b.key, b.kind);
  }

  function animateDesk(desk, t, dt) {
    const { person, view } = desk;
    person.root.visible = desk.here;
    if (!desk.here) return;
    if (desk.path) {
      const goal = desk.path.points[desk.path.leg + 1].clone().sub(desk.group.position);
      const way = goal.clone().sub(person.root.position);
      const step = dt * 2.6;
      if (way.length() <= step) {
        person.root.position.copy(goal);
        desk.path.leg += 1;
        if (desk.path.leg >= desk.path.points.length - 1) { desk.here = desk.path.coming; desk.path = null; }
      } else {
        person.root.position.addScaledVector(way.normalize(), step);
        person.root.rotation.y = Math.atan2(way.x, way.z);
      }
      person.animate("walk", "", t, dt, still);
      desk.sign.visible = false;
      return;
    }
    const status = view?.status ?? "idle";
    const pose = status === "working" ? (KIND_POSE[view.kind] ?? "type") : (POSE[status] ?? "idle");
    const stand = STANDING.has(pose);
    // The Lead gets up to watch the floor, beside the desk where they can be seen.
    const x = stand ? (desk.role === "lead" ? 1.4 : 0.95) : 0;
    const ease = still ? 1 : 1 - Math.exp(-dt * 5);
    person.root.position.x += (x - person.root.position.x) * ease;
    person.root.position.z += ((stand ? 0.1 : desk.seat.z) - person.root.position.z) * ease;
    person.root.position.y = 0;
    desk.spin = Math.max(0, desk.spin - dt / 1.1);
    const spin = still ? 0 : (1 - Math.cos(desk.spin * Math.PI)) * Math.PI;
    person.root.rotation.y = spin + (stand ? 0.5 : 0);
    desk.chair.rotation.y = spin;
    person.animate(pose, view?.kind, t, dt, still);
    desk.sign.position.set(person.root.position.x + 0.42, 1.78 + (still ? 0 : Math.sin(t * 3) * 0.04), person.root.position.z);
  }

  const anchor = new THREE.Vector3();
  function place() {
    const spots = {};
    for (const desk of floor.desks.values()) {
      anchor.copy(desk.group.position).add(floor.group.position).add(new THREE.Vector3(0, 0.62, 0.72)).project(camera);
      spots[desk.key] = { x: ((anchor.x + 1) / 2) * size.w, y: ((1 - anchor.y) / 2) * size.h };
    }
    // The signs of the departments hang over the back edge of each one, at the left.
    for (const dept of floor.layout.depts) {
      anchor.set(dept.x - dept.w / 2 + 0.9, 0.9, dept.z - dept.d / 2 + 0.1).add(floor.group.position).project(camera);
      spots[`dept:${dept.key}`] = { x: ((anchor.x + 1) / 2) * size.w, y: ((1 - anchor.y) / 2) * size.h };
    }
    spots.scale = size.w / (camera.right - camera.left);
    spots.width = size.w;
    return spots;
  }

  let last = performance.now();
  function tick(now) {
    // The first frame can be stamped before `last`; a negative step would throw everybody out of the room for good.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    // With motion off nothing moves between updates, so a slow refresh is enough.
    if (floor && (!still || now - last > 500)) {
      last = now;
      floor.group.position.y *= still ? 0 : Math.exp(-dt * 7);
      const clock = new Date();
      if (clock.getMinutes() !== minute) {
        minute = clock.getMinutes();
        const hour = clock.getHours() + minute / 60;
        for (const { room } of floors.values()) {
          room.hands[0].rotation.z = -(hour / 12) * Math.PI * 2;
          room.hands[1].rotation.z = -(minute / 60) * Math.PI * 2;
          room.sky.color.set(hour < 5.5 || hour > 19 ? "#2d3561" : (hour < 7 || hour > 17 ? "#f6b27a" : "#aee0f2"));
        }
      }
      for (const desk of floor.desks.values()) animateDesk(desk, now / 1000, dt);
      for (let i = flying.length - 1; i >= 0; i -= 1) {
        const f = flying[i];
        f.t += dt;
        f.object.visible = f.t >= 0;
        if (f.t >= f.span || still) {
          f.object.removeFromParent();
          flying.splice(i, 1);
        } else if (f.t >= 0) f.step(f.t / f.span);
      }
      renderer.render(scene, camera);
      onFrame(place());
    }
    requestAnimationFrame(tick); // the browser stops calling this while the tab is hidden
  }
  frame();
  requestAnimationFrame(tick);
  return { update, focus };
}
