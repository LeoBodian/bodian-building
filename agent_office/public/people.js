// The people in the office: how each role looks, and how a body sits, types, reads, celebrates and walks.
import * as THREE from "./vendor/three.module.js";

export const ROLES = {
  lead: { name: "Lead", job: "Plans the work, hands it out, checks it", shirt: 0x2f4b7c, hair: 0x3a2a20, skin: 0xe8b48c, usual: "opus" },
  billing: { name: "Billing", job: "Orders, payments and refunds", shirt: 0xd9a21b, hair: 0x1f1b1a, skin: 0xc98d62, usual: "deepseek" },
  chat: { name: "Chat", job: "The chat bot", shirt: 0x2aa3d9, hair: 0x6b3f22, skin: 0xf0c5a0, usual: "deepseek" },
  ui: { name: "UI", job: "Pages, layouts, translations", shirt: 0xe0589a, hair: 0x2b1c2e, skin: 0xd9a077, usual: "deepseek" },
  firmware: { name: "Firmware", job: "Code for the devices", shirt: 0x6b8e23, hair: 0xa8552b, skin: 0xe8b48c, usual: "deepseek" },
  developer: { name: "Developer", job: "The server, accounts and scripts", shirt: 0x3b3f46, hair: 0x8a4b24, skin: 0xf0c5a0, usual: "deepseek" },
  ops: { name: "Ops", job: "Deploys, backups, logs", shirt: 0x5b5f97, hair: 0x24201f, skin: 0xa86f4a, usual: "deepseek" },
  qa: { name: "QA", job: "Independent checks before anything ships", shirt: 0xb23a48, hair: 0x8f8a86, skin: 0xf0c5a0, usual: "opus" },
  assistant: { name: "Assistant", job: "Reads, finds and drafts for the Lead", shirt: 0x3aa17e, hair: 0x5a2f1c, skin: 0xe8b48c, usual: "deepseek" },
  artist: { name: "Artist", job: "3D models, made in Blender", shirt: 0xe8743b, hair: 0x2a2320, skin: 0xc98d62, usual: "sonnet" },
  rules: { name: "Rules", job: "The game's rules, numbers and balance", shirt: 0x6a3fa0, hair: 0xb5532a, skin: 0xf0c5a0, usual: "deepseek" },
  "3d": { name: "3D", job: "Camera, shaders, animation", shirt: 0x1f8a8a, hair: 0x2b1c2e, skin: 0xa86f4a, usual: "deepseek" },
  tester: { name: "Tester", job: "Plays the build and finds what breaks", shirt: 0xc0443c, hair: 0x2a2320, skin: 0xd9a077, usual: "deepseek" },
  sound: { name: "Sound", job: "Music, effects and the mix", shirt: 0xb0409a, hair: 0x1f1b1a, skin: 0xc98d62, usual: "deepseek" },
  designer: { name: "Designer", job: "Game design: cards, rules on paper, feel", shirt: 0x4f8fc0, hair: 0x8a4b24, skin: 0xf0c5a0, usual: "sonnet" },
  writer: { name: "Writer", job: "Story, dialogue and card text", shirt: 0x8a6e4b, hair: 0xa8552b, skin: 0xe8b48c, usual: "sonnet" },
  "art-director": { name: "Art Director", job: "Keeps the look of the game together", shirt: 0x4a4e57, hair: 0x8f8a86, skin: 0xa86f4a, usual: "sonnet" },
  vfx: { name: "VFX", job: "Spell effects, particles and shaders", shirt: 0x2a8fb8, hair: 0x2b1c2e, skin: 0xe8b48c, usual: "deepseek" },
  level: { name: "Level", job: "Maps, encounters and pacing", shirt: 0xd9a21b, hair: 0x3a2a20, skin: 0xc98d62, usual: "deepseek" },
  ai: { name: "AI", job: "Enemy behaviour and the bot", shirt: 0x2f8a6e, hair: 0x24201f, skin: 0xf0c5a0, usual: "deepseek" },
  release: { name: "Release", job: "Builds, store pages and shipping", shirt: 0x2f4b7c, hair: 0x6b3f22, skin: 0xd9a077, usual: "deepseek" },
  marketing: { name: "Marketing", job: "Trailers, posts and the store page", shirt: 0xe0589a, hair: 0x1f1b1a, skin: 0xe8b48c, usual: "deepseek" },
  netcode: { name: "Netcode", job: "Online play, sync and servers", shirt: 0x5b6bb0, hair: 0x5a2f1c, skin: 0xc98d62, usual: "deepseek" },
  reviewer: { name: "Reviewer", job: "Second opinions from other models", shirt: 0x5a6b7a, hair: 0x3a2a20, skin: 0xe8b48c, usual: "codex" },
  data: { name: "Data", job: "Numbers, tables and balance sheets", shirt: 0x3f9c9c, hair: 0x2b1c2e, skin: 0xa86f4a, usual: "deepseek" },
  visitor: { name: "Visitor", job: "A general helper brought in for one task", shirt: 0x6e7681, hair: 0x4a3426, skin: 0xd9a077, usual: "" },
};

// A floor can have a role nobody has drawn yet. It gets a look of its own that is the same every time, and what
// the floor's team says about a role (its name, its job, its usual model) wins over what is written here.
const SHIRTS = [0x4f8fc0, 0xc06c84, 0x6c9a4f, 0xd08a3c, 0x8a6fc0, 0x3f9c9c, 0xb5654a, 0x7d8a3a];
const HAIRS = [0x3a2a20, 0x1f1b1a, 0x6b3f22, 0x8a4b24, 0xa8552b, 0x2b1c2e];
const SKINS = [0xe8b48c, 0xc98d62, 0xf0c5a0, 0xd9a077, 0xa86f4a];
export function personOf(role, member = {}) {
  const n = [...role].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 1000003, 7);
  const drawn = ROLES[role] ?? { name: role, job: "", usual: "", shirt: SHIRTS[n % SHIRTS.length], hair: HAIRS[(n >> 3) % HAIRS.length], skin: SKINS[(n >> 5) % SKINS.length] };
  return { ...drawn, name: member.name || drawn.name, job: member.job || drawn.job, usual: member.model || drawn.usual, dept: member.dept || "" };
}

const cache = new Map();
export function paint(color, options = {}) {
  const id = `${color}|${JSON.stringify(options)}`;
  if (!cache.has(id)) cache.set(id, new THREE.MeshLambertMaterial({ color, ...options }));
  return cache.get(id);
}

export function mesh(geometry, material, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geometry, typeof material === "number" ? paint(material) : material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// A box with softened edges; everything in the room is built from these so it reads as toy-like, not as crates.
const boxes = new Map();
export function softBox(w, h, d, r = 0.04) {
  const id = [w, h, d, r].join();
  if (!boxes.has(id)) {
    const b = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    const shape = new THREE.Shape();
    const [x, y] = [w / 2 - b, h / 2 - b];
    shape.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    boxes.set(id, g);
  }
  return boxes.get(id);
}

const pivot = (parent, x, y, z) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

const SPHERE = new THREE.SphereGeometry(1, 24, 18);
const ball = (parent, material, r, x, y, z, sy = 1) => {
  const m = mesh(SPHERE, material, x, y, z, parent);
  m.scale.set(r, r * sy, r);
  return m;
};
const limb = (parent, material, r, length) => mesh(new THREE.CapsuleGeometry(r, length, 4, 10), material, 0, -length / 2, 0, parent);

// A big witch's hat.
function witchHat(head, color, band) {
  const hat = pivot(head, 0, 0.15, -0.03);
  hat.rotation.x = -0.14;
  mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.03, 28), color, 0, 0, 0, hat);
  mesh(new THREE.CylinderGeometry(0.262, 0.275, 0.07, 24), band, 0, 0.045, 0, hat);
  mesh(new THREE.CylinderGeometry(0.12, 0.26, 0.28, 24), color, 0, 0.21, 0, hat);
  mesh(new THREE.ConeGeometry(0.12, 0.26, 20), color, 0.045, 0.445, 0, hat).rotation.z = -0.35;
}

function badge(body, color) {
  for (const side of [-1, 1]) mesh(softBox(0.02, 0.24, 0.015, 0.005), 0xfffaf0, side * 0.055, 0.33, 0.225, body).rotation.z = side * 0.28;
  mesh(softBox(0.1, 0.13, 0.02, 0.01), 0xfffaf0, 0, 0.17, 0.235, body);
  mesh(softBox(0.07, 0.035, 0.022, 0.005), color, 0, 0.2, 0.238, body);
}

// What a company's people wear on top of their role's own outfit, by the floor's theme. Not everybody gets the big
// piece: a role that is not named here gets the small one. Visitors are not staff.
const HATS = { lead: [0x3a2560, 0xc4573a], designer: [0x24506e, 0xf0c34a], assistant: [0x2c5a45, 0xf0c34a] };
const WEAR = {
  witches(role, head, body) {
    if (role === "rules") return; // has a hat of its own
    if (Object.hasOwn(HATS, role)) { witchHat(head, ...HATS[role]); return; }
    // The house scarf: purple and gold.
    for (let i = 0; i < 12; i += 1) {
      mesh(new THREE.TorusGeometry(0.185, 0.055, 8, 4, Math.PI / 6), i % 2 ? 0xf0c34a : 0x6a3fa0, 0, 0.46, 0, body).rotation.set(Math.PI / 2, 0, (i * Math.PI) / 6);
    }
    [0x6a3fa0, 0xf0c34a, 0x6a3fa0].forEach((color, i) => mesh(softBox(0.1, 0.08, 0.04, 0.01), color, 0.1, 0.38 - i * 0.075, 0.24, body));
  },
  laundry(role, head, body) {
    if (["billing", "chat", "ui"].includes(role)) {
      // The shop's apron.
      wrap(body, 0x17855a, 0.16, 0.34, -1.25, 2.5);
      for (const side of [-1, 1]) mesh(softBox(0.04, 0.2, 0.02, 0.008), 0x17855a, side * 0.12, 0.4, 0.17, body).rotation.x = -0.6;
      wrap(body, 0xfffaf0, 0.15, 0.1, -0.45, 0.9, 0.012);
      return;
    }
    // A clean towel over the shoulder, on the side that shows.
    const towel = pivot(body, 0.17, 0.42, 0.02);
    towel.rotation.z = -0.4;
    mesh(softBox(0.17, 0.05, 0.4, 0.02), 0xfffaf0, 0, 0.03, 0, towel);
    for (const z of [-0.2, 0.2]) mesh(softBox(0.17, 0.27, 0.05, 0.02), 0xfffaf0, 0, -0.09, z, towel);
    mesh(softBox(0.175, 0.045, 0.056, 0.01), 0x17855a, 0, -0.16, 0.2, towel);
    if (role === "ops" || role === "reviewer") {
      // A bandana, knotted at the back.
      const cloth = mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x17855a, 0, 0.05, -0.02, head);
      cloth.rotation.x = -0.22;
      for (const x of [-0.06, 0.06]) mesh(softBox(0.06, 0.15, 0.03, 0.01), 0x17855a, x, 0.0, -0.33, head).rotation.z = x * 6;
      for (const [x, y, z] of [[0, 0.22, 0.2], [0.16, 0.23, 0.1], [-0.16, 0.23, 0.1], [0.08, 0.33, 0], [0.24, 0.16, -0.06]]) ball(head, 0xfffaf0, 0.028, x, y, z);
    }
  },
  hub(role, head, body, look) {
    if (role === "lead") { hardHat(head, 0xfffaf0); return; }
    if (!["ops", "developer", "ui"].includes(role)) { badge(body, look.shirt); return; }
    // The people who build the building: a bright vest, open at the front.
    wrap(body, 0xf2762e, 0.2, 0.36, 0.22, Math.PI * 2 - 0.44);
    for (const y of [0.13, 0.25]) wrap(body, 0xf4f1c6, y, 0.045, 0.22, Math.PI * 2 - 0.44, 0.008);
    if (role === "ops") hardHat(head);
  },
};

// Cloth round the body: from `start`, with 0 at the front, for `turn`.
function wrap(body, color, y, h, start, turn, out = 0) {
  const cloth = mesh(new THREE.CylinderGeometry(0.25 + out, 0.25 + out, h, 24, 1, true, start, turn), paint(color, { side: THREE.DoubleSide }), 0, y, 0, body);
  cloth.scale.set(1.06, 1, 0.98);
}

function hardHat(head, color = 0xf2c21b) {
  mesh(new THREE.SphereGeometry(0.29, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), color, 0, 0.06, -0.01, head);
  mesh(new THREE.TorusGeometry(0.285, 0.028, 8, 20, Math.PI), color, 0, 0.06, -0.01, head).rotation.y = Math.PI / 2;
  mesh(softBox(0.32, 0.025, 0.18, 0.01), color, 0, 0.08, 0.3, head);
}

function dress(role, head, body, look) {
  const dark = 0x2b2d33;
  const torus = (r, tube, arc, material, x, y, z, parent) => mesh(new THREE.TorusGeometry(r, tube, 8, 24, arc), material, x, y, z, parent);
  if (role === "lead") {
    mesh(softBox(0.07, 0.24, 0.03, 0.01), 0xc4573a, 0, 0.3, 0.232, body);
    mesh(softBox(0.22, 0.07, 0.06, 0.02), 0xffffff, 0, 0.43, 0.17, body);
  } else if (role === "billing") {
    const visor = mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.05, 24, 1, false, -1.2, 2.4), 0x3f9d5a, 0, 0.1, 0.05, head);
    visor.rotation.x = 0.18;
    torus(0.275, 0.025, Math.PI * 2, 0x2f7d46, 0, 0.1, 0, head).rotation.x = Math.PI / 2;
  } else if (role === "chat") {
    torus(0.29, 0.025, Math.PI, 0xf5f5f5, 0, 0.02, 0, head);
    for (const x of [-0.29, 0.29]) mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16), dark, x, 0, 0, head).rotation.z = Math.PI / 2;
    mesh(softBox(0.03, 0.03, 0.2, 0.01), dark, 0.27, -0.1, 0.12, head).rotation.x = 0.4;
  } else if (role === "ui") {
    const beret = ball(head, 0x7a2f8f, 0.27, 0.05, 0.2, -0.02, 0.4);
    beret.rotation.z = -0.28;
    ball(head, 0x7a2f8f, 0.035, 0.09, 0.32, -0.02);
  } else if (role === "firmware") {
    torus(0.275, 0.022, Math.PI * 2, 0x5a4636, 0, 0.13, 0, head).rotation.x = Math.PI / 2 + 0.1;
    for (const x of [-0.09, 0.09]) mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 18), 0xf2a93b, x, 0.13, 0.26, head).rotation.x = Math.PI / 2;
  } else if (role === "developer") {
    mesh(new THREE.SphereGeometry(0.285, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x2f8f5b, 0, 0.06, -0.01, head);
    mesh(softBox(0.28, 0.025, 0.2, 0.012), 0x2f8f5b, 0, 0.09, 0.3, head);
  } else if (role === "ops") {
    const hood = torus(0.23, 0.07, Math.PI * 2, look.shirt, 0, 0.45, -0.02, body);
    hood.rotation.x = Math.PI / 2 - 0.25;
    for (const x of [-0.06, 0.06]) mesh(softBox(0.018, 0.15, 0.018, 0.005), 0xffffff, x, 0.33, 0.235, body);
  } else if (role === "qa") {
    for (const x of [-0.095, 0.095]) torus(0.07, 0.013, Math.PI * 2, dark, x, 0, 0.255, head);
    mesh(softBox(0.06, 0.014, 0.014, 0.004), dark, 0, 0.01, 0.265, head);
  } else if (role === "assistant") {
    ball(head, look.hair, 0.12, 0, 0.3, -0.08);
    for (const x of [-0.045, 0.045]) ball(body, 0xf0c34a, 0.045, x, 0.42, 0.2, 0.75);
  } else if (role === "artist") {
    torus(0.28, 0.035, Math.PI * 2, 0xf0c34a, 0, 0.12, -0.01, head).rotation.x = Math.PI / 2 + 0.15;
    ball(head, look.hair, 0.1, 0, 0.02, -0.33, 1.5);
    mesh(softBox(0.32, 0.34, 0.05, 0.02), 0xfffaf0, 0, 0.18, 0.21, body);
  } else if (role === "rules") {
    witchHat(head, 0x3a2560, 0xf0c34a);
  } else if (role === "3d") {
    // A headset pushed up on the forehead.
    torus(0.28, 0.025, Math.PI * 2, dark, 0, 0.13, 0, head).rotation.x = Math.PI / 2 + 0.1;
    mesh(softBox(0.36, 0.15, 0.13, 0.04), 0xf5f5f5, 0, 0.16, 0.27, head).rotation.x = -0.25;
    mesh(softBox(0.28, 0.07, 0.02, 0.008), 0x35d0c8, 0, 0.175, 0.34, head).rotation.x = -0.25;
  } else if (role === "tester") {
    // Bug antennae on a headband.
    torus(0.28, 0.02, Math.PI * 2, dark, 0, 0.13, 0, head).rotation.x = Math.PI / 2 + 0.1;
    for (const x of [-0.1, 0.1]) {
      mesh(softBox(0.02, 0.2, 0.02, 0.005), dark, x, 0.34, 0.1, head).rotation.z = -x * 1.6;
      ball(head, 0xe0453a, 0.05, x * 1.5, 0.45, 0.1);
    }
  } else if (role === "sound") {
    // Big headphones over both ears.
    torus(0.29, 0.03, Math.PI, dark, 0, 0.02, 0, head);
    for (const x of [-0.3, 0.3]) mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 18), 0xf06bb6, x, -0.02, 0, head).rotation.z = Math.PI / 2;
  } else if (role === "designer") {
    ball(head, 0x4f8fc0, 0.285, 0, 0.06, -0.02, 0.6);
    ball(head, 0xfffaf0, 0.05, 0, 0.27, -0.02);
  } else if (role === "writer") {
    // A pencil behind the ear and round glasses.
    mesh(softBox(0.025, 0.2, 0.025, 0.005), 0xf0c34a, 0.29, 0.1, 0, head).rotation.z = -0.4;
    for (const x of [-0.095, 0.095]) torus(0.07, 0.012, Math.PI * 2, 0x8a6e4b, x, 0, 0.255, head);
  } else if (role === "art-director") {
    // A wide-brimmed hat.
    mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.025, 28), 0x2b2d33, 0, 0.17, -0.02, head);
    mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.17, 24), 0x2b2d33, 0, 0.26, -0.02, head);
    mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.04, 24), 0xc4573a, 0, 0.2, -0.02, head);
  } else if (role === "vfx") {
    // Goggles pushed up on the forehead, with glowing lenses.
    torus(0.28, 0.025, Math.PI * 2, dark, 0, 0.13, 0, head).rotation.x = Math.PI / 2 + 0.1;
    const lens = new THREE.MeshBasicMaterial({ color: 0x63e6ff });
    for (const x of [-0.1, 0.1]) mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 18), lens, x, 0.17, 0.27, head).rotation.x = Math.PI / 2 - 0.25;
  } else if (role === "level") {
    hardHat(head); // for the one who builds the maps
  } else if (role === "ai") {
    // An antenna with a glowing tip.
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), dark, 0, 0.4, -0.02, head);
    ball(head, 0x35d0c8, 0.055, 0, 0.53, -0.02);
  } else if (role === "release") {
    // A captain's cap.
    mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.14, 24), 0xfffaf0, 0, 0.18, -0.02, head);
    mesh(softBox(0.34, 0.025, 0.18, 0.01), dark, 0, 0.12, 0.3, head);
    mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12), 0xf0c34a, 0, 0.19, 0.29, head).rotation.x = Math.PI / 2;
  } else if (role === "marketing") {
    // Sunglasses.
    for (const x of [-0.095, 0.095]) mesh(softBox(0.14, 0.09, 0.02, 0.012), dark, x, 0.01, 0.262, head);
    mesh(softBox(0.06, 0.014, 0.014, 0.004), dark, 0, 0.03, 0.265, head);
  } else if (role === "netcode") {
    // Two aerials, like rabbit ears.
    for (const x of [-0.1, 0.1]) {
      mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8), dark, x * 1.7, 0.38, -0.02, head).rotation.z = -x * 2;
      ball(head, 0x7ed957, 0.045, x * 2.5, 0.53, -0.02);
    }
  } else if (role === "reviewer") {
    // A monocle on a chain.
    torus(0.085, 0.014, Math.PI * 2, 0xd9a21b, 0.095, 0, 0.26, head);
    mesh(softBox(0.012, 0.3, 0.012, 0.003), 0xd9a21b, 0.17, -0.2, 0.25, head).rotation.z = 0.2;
  } else if (role === "data") {
    // Three bars of a chart on the shirt.
    [0.05, 0.1, 0.07].forEach((h, i) => mesh(softBox(0.03, h, 0.02, 0.005), [0x2aa3d9, 0xf0c34a, 0xe0589a][i], -0.05 + i * 0.05, 0.14 + h / 2, 0.236, body));
  } else if (role === "visitor") {
    for (const x of [-0.12, 0.12]) mesh(softBox(0.08, 0.42, 0.02, 0.008), 0xd5e04d, x, 0.24, 0.222, body);
    mesh(softBox(0.34, 0.38, 0.16, 0.05), 0xc7683f, 0, 0.26, -0.29, body);
  } else {
    // A role with no outfit of its own wears a staff badge on a lanyard.
    badge(body, look.hair);
  }
}

// Local space: feet on y = 0, facing +z.
export function createPerson(role, look = personOf(role), theme = "") {
  const root = new THREE.Group();
  const hips = pivot(root, 0, 0.5, 0);
  const body = pivot(hips, 0, 0, 0);
  const torso = mesh(new THREE.CapsuleGeometry(0.225, 0.2, 8, 20), look.shirt, 0, 0.23, 0, body);
  torso.scale.set(1.08, 1, 0.95);
  const head = pivot(body, 0, 0.74, 0);
  ball(head, look.skin, 0.27, 0, 0, 0, 0.96);
  const hair = mesh(new THREE.SphereGeometry(0.29, 24, 14, 0, Math.PI * 2, 0, 1.45), look.hair, 0, 0.02, -0.025, head);
  hair.rotation.x = -0.38;
  for (const x of [-0.27, 0.27]) ball(head, look.skin, 0.05, x, -0.02, 0);
  const eyes = [-0.095, 0.095].map((x) => ball(head, 0x221d1d, 0.03, x, 0.0, 0.25, 1.3));
  const cheek = paint(0xe58f77, { transparent: true, opacity: 0.55 });
  for (const x of [-0.155, 0.155]) ball(head, cheek, 0.036, x, -0.075, 0.215).castShadow = false;
  const smile = mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 12, Math.PI), 0x7a3b30, 0, -0.085, 0.25, head);
  smile.rotation.z = Math.PI;

  const arms = [-1, 1].map((side) => {
    const shoulder = pivot(body, side * 0.265, 0.38, 0);
    limb(shoulder, look.shirt, 0.075, 0.17);
    const elbow = pivot(shoulder, 0, -0.19, 0);
    limb(elbow, look.skin, 0.058, 0.15);
    ball(elbow, look.skin, 0.075, 0, -0.2, 0);
    return { shoulder, elbow, side };
  });
  const legs = [-1, 1].map((side) => {
    const hip = pivot(hips, side * 0.12, 0, 0);
    limb(hip, 0x3b4257, 0.095, 0.2);
    const knee = pivot(hip, 0, -0.23, 0);
    limb(knee, 0x3b4257, 0.08, 0.16);
    mesh(softBox(0.15, 0.09, 0.26, 0.035), 0xf5efe3, 0, -0.22, 0.05, knee);
    return { hip, knee, side };
  });
  dress(role, head, body, look);
  if (role !== "visitor" && Object.hasOwn(WEAR, theme)) WEAR[theme](role, head, body, look);

  const mug = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.11, 14), 0xfff3dc, 0, 0, 0, mug);
  mug.position.set(0, -0.22, 0.08);
  mug.visible = false;
  arms[1].elbow.add(mug);

  // Every pose is a set of joint angles; the body eases towards it, so changing state never snaps.
  const now = {};
  const joints = {
    lean: (v) => { body.rotation.x = v; }, sway: (v) => { body.rotation.z = v; }, twist: (v) => { body.rotation.y = v; },
    nod: (v) => { head.rotation.x = v; }, turn: (v) => { head.rotation.y = v; }, tilt: (v) => { head.rotation.z = v; },
    ls: (v) => { arms[0].shoulder.rotation.x = v; }, rs: (v) => { arms[1].shoulder.rotation.x = v; },
    lo: (v) => { arms[0].shoulder.rotation.z = -v; }, ro: (v) => { arms[1].shoulder.rotation.z = v; },
    le: (v) => { arms[0].elbow.rotation.x = v; }, re: (v) => { arms[1].elbow.rotation.x = v; },
    li: (v) => { arms[0].elbow.rotation.z = v; }, ri: (v) => { arms[1].elbow.rotation.z = -v; },
    lh: (v) => { legs[0].hip.rotation.x = v; }, rh: (v) => { legs[1].hip.rotation.x = v; },
    lk: (v) => { legs[0].knee.rotation.x = v; }, rk: (v) => { legs[1].knee.rotation.x = v; },
    up: (v) => { hips.position.y = 0.5 + v; },
  };
  const SIT = { lh: -1.5, rh: -1.5, lk: 1.45, rk: 1.45 };
  const REST = { ls: -0.55, rs: -0.55, le: -0.75, re: -0.75, li: 0.2, ri: 0.2 };
  const seed = [...role].reduce((sum, c) => sum + c.charCodeAt(0), 0);

  const POSES = {
    idle: (t) => {
      const sip = (t + seed) % 17 < 2.6;
      return { ...SIT, ...REST, lean: -0.08, turn: Math.sin(t * 0.35) * 0.35, mug: sip, ...(sip ? { rs: -1.1, re: -1.95, ri: 0.55, nod: -0.12 } : {}) };
    },
    type: (t, s) => {
      const burst = s === "shell" ? Math.max(0, Math.sin(t * 1.3)) : 1;
      return { ...SIT, lean: s === "shell" ? 0.2 : 0.12, nod: 0.12, turn: -0.12 + Math.sin(t * 0.8) * 0.08, li: 0.2, ri: 0.2, ls: -0.72, rs: -0.72, le: -0.78 + Math.sin(t * 17) * 0.17 * burst, re: -0.78 - Math.sin(t * 17) * 0.17 * burst };
    },
    read: (t) => ({ ...SIT, ...REST, lean: 0.16, nod: 0.08 + Math.sin(t * 0.7) * 0.06, turn: Math.sin(t * 1.8) * 0.26, ls: -0.8, le: -0.9, rs: -0.75 + Math.sin(t * 3) * 0.05 }),
    think: (t) => ({ ...SIT, ...REST, lean: 0.06, nod: -0.06, tilt: 0.14 + Math.sin(t * 0.9) * 0.05, turn: 0.2, rs: -1.05, re: -2.0, ri: 0.42 }),
    ready: (t) => ({ ...SIT, ...REST, lean: 0.05, turn: -0.4, rs: -2.7, re: -0.2, ro: 0.15 + Math.sin(t * 6) * 0.12 }),
    cheer: (t) => ({ ...SIT, lean: -0.05, nod: -0.15, ls: -2.75, rs: -2.75, lo: 0.3 + Math.sin(t * 9) * 0.15, ro: 0.3 - Math.sin(t * 9) * 0.15, le: -0.2, re: -0.2, up: Math.abs(Math.sin(t * 6)) * 0.09 }),
    slump: (t) => ({ ...SIT, lean: 0.62, nod: 0.55 + Math.sin(t) * 0.02, ls: -1.35, rs: -1.35, le: -0.4, re: -0.4, li: 0.6, ri: 0.6 }),
    wait: () => ({ ...SIT, ...REST, lean: 0.02, tilt: 0.2, nod: 0.05 }),
    watch: (t) => ({ lean: -0.03, turn: Math.sin(t * 0.5) * 0.6, ls: -0.75, rs: -0.75, le: -1.5, re: -1.5, li: 1.0, ri: 1.0 }),
    hail: (t) => ({ nod: -0.1, rs: -2.8, re: -0.15, ro: 0.15 + Math.sin(t * 7) * 0.25 }),
    walk: (t) => { const s = Math.sin(t * 9); return { lh: s * 0.6, rh: -s * 0.6, lk: Math.max(0, -s) * 0.7, rk: Math.max(0, s) * 0.7, ls: -s * 0.5, rs: s * 0.5, le: -0.4, re: -0.4, up: Math.abs(s) * 0.03 }; },
  };

  return {
    root, role,
    animate(pose, style, t, dt, still) {
      const time = still ? 1 : t;
      const want = (POSES[pose] ?? POSES.idle)(time + seed * 0.37, style);
      const ease = still ? 1 : 1 - Math.exp(-dt * (pose === "walk" ? 20 : 9));
      for (const [name, set] of Object.entries(joints)) {
        now[name] = (now[name] ?? want[name] ?? 0) + ((want[name] ?? 0) - (now[name] ?? want[name] ?? 0)) * ease;
        set(now[name]);
      }
      mug.visible = want.mug === true;
      const breath = still ? 0 : Math.sin(t * 1.9 + seed) * 0.012;
      torso.scale.y = 1 + breath;
      const blink = !still && (t + seed * 0.7) % 4.1 < 0.13;
      for (const eye of eyes) eye.scale.y = blink || pose === "slump" ? 0.006 : 0.039;
      smile.visible = pose !== "slump" && pose !== "wait";
    },
  };
}
