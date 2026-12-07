// The furniture a floor can choose for itself: one group per item, in the room's warm, toy-like shapes.
// The page only draws what it is given: this file has no state of its own and loads nothing.
import * as THREE from "./vendor/three.module.js";
import { mesh, paint, softBox } from "./people.js";

const FONT = '"Segoe UI", "Noto Sans", sans-serif';
const SPHERE = new THREE.SphereGeometry(1, 14, 10);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const LEAVES = [0x5e9e57, 0x3f7d4a, 0x7fb865, 0x2f8f5b];
const MINI = new THREE.SphereGeometry(1, 8, 6);

const cyl = (top, bottom, h, segments = 18) => new THREE.CylinderGeometry(top, bottom, h, segments);
const shade = (color, factor) => new THREE.Color(color).multiplyScalar(factor).getHex();
const css = (color) => `#${color.toString(16).padStart(6, "0")}`;

// softBox carries the shapes people read as furniture. Books, sheets and other flat detail are cheaper as plain
// boxes, which keeps even a full bookshelf well under the triangle budget.
const slabs = new Map();
function slab(w, h, d) {
  const id = [w, h, d].join();
  if (!slabs.has(id)) slabs.set(id, new THREE.BoxGeometry(w, h, d));
  return slabs.get(id);
}

function ball(g, material, r, x, y, z, sy = 1, geometry = SPHERE) {
  const m = mesh(geometry, material, x, y, z, g);
  m.scale.set(r, r * sy, r);
  return m;
}

function canvasOf(textures, w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  draw(g, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textures.push(texture);
  return texture;
}

function setFont(g, size, weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
}

// Shrink until the line fits. The brief promises at most 18 characters, but some scripts and wide capitals still need it.
function fitFont(g, text, maxWidth, maxSize, weight = 700) {
  let size = maxSize;
  for (; size > 9; size -= 2) {
    setFont(g, size, weight);
    if (g.measureText(text).width <= maxWidth) break;
  }
  setFont(g, size, weight);
  return size;
}

function breakText(g, text, maxWidth, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || g.measureText(next).width <= maxWidth) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length <= maxLines ? lines : null;
}

// A poster may break its text over two or three lines at spaces; everything else uses fitFont.
function layoutText(g, text, maxWidth, maxSize, maxLines, weight = 700) {
  let size = maxSize;
  let lines = [];
  for (; size > 10; size -= 2) {
    setFont(g, size, weight);
    if (!text) break;
    const attempt = breakText(g, text, maxWidth, maxLines);
    if (attempt && attempt.every((line) => g.measureText(line).width <= maxWidth)) {
      lines = attempt;
      break;
    }
    lines = attempt ?? [text];
  }
  setFont(g, size, weight);
  return { size, lines };
}

function star(g, x, y, r, points = 5) {
  g.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
  g.fill();
}

// Text on a pale field wants ink; text on a saturated cloth wants cream.
function ink(color) {
  const r = (color >> 16) & 255;
  const gr = (color >> 8) & 255;
  const b = color & 255;
  return 0.299 * r + 0.587 * gr + 0.114 * b > 150 ? 0x33291f : 0xfffaf0;
}

const BUILD = {
  sofa(g, c) {
    for (const [x, z] of [[-0.82, 0.32], [0.82, 0.32], [-0.82, -0.32], [0.82, -0.32]]) {
      mesh(cyl(0.045, 0.04, 0.18, 8), 0x5f3a26, x, 0.09, z, g);
    }
    mesh(softBox(1.9, 0.3, 0.85, 0.08), c, 0, 0.32, 0, g);
    mesh(softBox(1.9, 0.5, 0.22, 0.07), c, 0, 0.54, -0.31, g);
    for (const x of [-0.86, 0.86]) mesh(softBox(0.18, 0.42, 0.85, 0.06), c, x, 0.52, 0, g);
    for (const x of [-0.44, 0.44]) mesh(softBox(0.8, 0.16, 0.58, 0.05), shade(c, 0.9), x, 0.53, 0.04, g);
    for (const x of [-0.44, 0.44]) mesh(softBox(0.78, 0.34, 0.14, 0.05), shade(c, 0.94), x, 0.62, -0.17, g);
    mesh(softBox(0.24, 0.24, 0.1, 0.04), 0xf0c987, 0.56, 0.65, -0.2, g).rotation.z = -0.2;
  },

  armchair(g, c) {
    for (const [x, z] of [[-0.33, 0.3], [0.33, 0.3], [-0.33, -0.3], [0.33, -0.3]]) {
      mesh(cyl(0.035, 0.03, 0.2, 8), 0x5f3a26, x, 0.1, z, g);
    }
    mesh(softBox(0.78, 0.28, 0.78, 0.07), c, 0, 0.34, 0, g);
    mesh(softBox(0.78, 0.48, 0.2, 0.06), c, 0, 0.57, -0.34, g);
    for (const x of [-0.36, 0.36]) mesh(softBox(0.14, 0.32, 0.78, 0.05), c, x, 0.54, 0, g);
    mesh(softBox(0.56, 0.13, 0.55, 0.05), shade(c, 0.9), 0, 0.52, 0.04, g);
    mesh(softBox(0.5, 0.3, 0.12, 0.04), shade(c, 0.94), 0, 0.63, -0.2, g);
  },

  beanbag(g, c) {
    ball(g, c, 0.45, 0, 0.28, 0, 0.62);
    const fold = ball(g, shade(c, 0.88), 0.2, 0.16, 0.46, 0.14, 0.35, MINI);
    fold.rotation.z = -0.5;
    ball(g, shade(c, 0.82), 0.1, -0.2, 0.5, 0.14, 0.4, MINI);
  },

  "coffee-table"(g, c) {
    for (const [x, z] of [[-0.47, 0.28], [0.47, 0.28], [-0.47, -0.28], [0.47, -0.28]]) {
      mesh(cyl(0.03, 0.035, 0.27, 8), 0x5f3a26, x, 0.135, z, g);
    }
    mesh(softBox(1.1, 0.06, 0.7, 0.03), c, 0, 0.3, 0, g);
    for (const [color, x, y, z, turn] of [[0x2aa3d9, -0.22, 0.338, 0.04, 0.24], [0xe0589a, -0.2, 0.356, 0.05, -0.12]]) {
      mesh(slab(0.26, 0.014, 0.34), color, x, y, z, g).rotation.y = turn;
    }
    mesh(cyl(0.045, 0.04, 0.08, 14), 0xfffaf0, 0.27, 0.372, -0.08, g);
    mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), 0xfffaf0, 0.31, 0.378, -0.08, g);
    mesh(cyl(0.036, 0.036, 0.005, 12), 0x6b4128, 0.27, 0.414, -0.08, g);
  },

  plant(g, c) {
    mesh(cyl(0.24, 0.18, 0.36, 18), c, 0, 0.18, 0, g);
    mesh(cyl(0.22, 0.22, 0.02, 18), 0x5f3a26, 0, 0.365, 0, g);
    for (let i = 0; i < 9; i += 1) {
      const a = i * 2.4;
      const leaf = mesh(LEAF, i % 2 ? 0x5e9e57 : 0x3f7d4a, Math.cos(a) * 0.17, 0.56 + (i % 3) * 0.14, Math.sin(a) * 0.17, g);
      leaf.scale.set(0.09, 0.24, 0.045);
      leaf.rotation.set(Math.sin(a) * 0.6, -a, -Math.cos(a) * 0.6);
    }
  },

  tree(g, c) {
    mesh(cyl(0.3, 0.24, 0.3, 18), c, 0, 0.15, 0, g);
    mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 16), shade(c, 0.85), 0, 0.3, 0, g).rotation.x = Math.PI / 2;
    mesh(cyl(0.05, 0.07, 0.75, 10), 0x7a4b2e, 0, 0.62, 0, g);
    ball(g, 0x5e9e57, 0.33, 0, 1.35, 0);
    ball(g, 0x3f7d4a, 0.24, -0.24, 1.2, 0.02);
    ball(g, 0x5e9e57, 0.24, 0.24, 1.24, -0.04);
    ball(g, 0x3f7d4a, 0.22, -0.05, 1.68, -0.08);
    ball(g, 0x5e9e57, 0.2, 0.18, 1.55, 0.16);
    ball(g, 0x3f7d4a, 0.16, -0.28, 1.48, 0.12);
  },

  lamp(g, c) {
    mesh(cyl(0.22, 0.25, 0.06, 20), 0x5f5a52, 0, 0.03, 0, g);
    mesh(cyl(0.022, 0.028, 1.1, 10), 0x6e7681, 0, 0.61, 0, g);
    mesh(cyl(0.16, 0.24, 0.42, 18), new THREE.MeshBasicMaterial({ color: c }), 0, 1.37, 0, g).castShadow = false;
    mesh(cyl(0.25, 0.25, 0.44, 18), paint(c, { transparent: true, opacity: 0.12, depthWrite: false }), 0, 1.37, 0, g).castShadow = false;
    ball(g, new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), 0.05, 0, 1.25, 0, 1, MINI).castShadow = false;
    mesh(cyl(0.03, 0.03, 0.04, 10), 0x5f5a52, 0, 1.6, 0, g);
  },

  bookshelf(g, c) {
    mesh(softBox(1.44, 1.7, 0.05, 0.01), c, 0, 0.875, -0.16, g);
    for (const x of [-0.72, 0.72]) mesh(softBox(0.06, 1.75, 0.38, 0.02), c, x, 0.875, 0, g);
    mesh(softBox(1.5, 0.06, 0.38, 0.02), c, 0, 1.72, 0, g);
    mesh(softBox(1.5, 0.08, 0.38, 0.02), c, 0, 0.04, 0, g);
    for (const y of [0.45, 0.86, 1.27]) mesh(softBox(1.4, 0.05, 0.34, 0.01), shade(c, 0.82), 0, y, -0.01, g);
    const books = [0xc4573a, 0x2f6fde, 0x5e9e57, 0xf0c987, 0x7a5cc8, 0xe0589a, 0xfffaf0];
    const bases = [0.475, 0.885, 1.295];
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0, x = -0.66; x < 0.6; i += 1) {
        const w = 0.07 + ((i * 5 + row * 3) % 4) * 0.018;
        const h = 0.24 + ((i * 3 + row) % 4) * 0.03;
        if ((i + row * 2) % 7 !== 5) mesh(slab(w, h, 0.16), books[(i * 2 + row * 3) % 7], x + w / 2, bases[row] + h / 2, -0.03, g);
        x += w + 0.014;
      }
    }
  },

  "filing-cabinet"(g, c) {
    mesh(softBox(0.55, 1.2, 0.54, 0.04), c, 0, 0.6, 0, g);
    for (let i = 0; i < 3; i += 1) {
      const y = 0.22 + i * 0.38;
      mesh(slab(0.47, 0.28, 0.02), shade(c, 0.92), 0, y, 0.28, g);
      mesh(slab(0.18, 0.035, 0.016), 0x4a4d55, 0, y + 0.02, 0.288, g);
      mesh(slab(0.14, 0.055, 0.004), 0xfffaf0, -0.13, y + 0.1, 0.291, g);
    }
  },

  boxes(g, c) {
    const card = 0xbd8f60;
    mesh(softBox(1, 0.5, 0.78, 0.03), card, 0, 0.25, 0, g);
    mesh(softBox(0.74, 0.3, 0.56, 0.03), card, -0.09, 0.65, 0.02, g);
    mesh(softBox(0.48, 0.14, 0.36, 0.02), card, 0.12, 0.87, -0.07, g);
    mesh(slab(0.14, 0.01, 0.8), c, 0, 0.505, 0, g);
    mesh(slab(0.104, 0.01, 0.58), c, -0.09, 0.805, 0.02, g);
    mesh(slab(0.068, 0.01, 0.38), c, 0.12, 0.945, -0.07, g);
    mesh(slab(0.14, 0.5, 0.01), c, 0, 0.25, 0.394, g);
    mesh(slab(0.104, 0.3, 0.01), c, -0.09, 0.65, 0.304, g);
    mesh(slab(0.068, 0.14, 0.01), c, 0.12, 0.87, 0.114, g);
    mesh(slab(0.16, 0.1, 0.005), 0xfffaf0, -0.16, 0.66, 0.306, g);
  },

  workbench(g, c) {
    mesh(softBox(1.7, 0.1, 0.75, 0.03), 0x8c5a3c, 0, 0.88, 0, g);
    for (const [x, z] of [[-0.74, 0.28], [0.74, 0.28], [-0.74, -0.28], [0.74, -0.28]]) {
      mesh(softBox(0.1, 0.83, 0.1, 0.02), 0x7a4b2e, x, 0.415, z, g);
    }
    mesh(softBox(1.5, 0.05, 0.6, 0.02), 0x8c5a3c, 0, 0.26, 0, g);
    mesh(softBox(0.18, 0.12, 0.18, 0.02), 0x6e7681, -0.52, 0.99, 0.12, g);
    mesh(slab(0.1, 0.04, 0.06), 0x8a8f98, -0.52, 1.02, 0.22, g);
    mesh(cyl(0.012, 0.012, 0.12, 8), 0x6e7681, -0.52, 0.99, 0.24, g).rotation.x = Math.PI / 2;
    mesh(slab(0.03, 0.02, 0.3), 0x8c5a3c, 0.08, 0.94, 0.1, g);
    mesh(slab(0.13, 0.06, 0.06), 0x6e7681, 0.08, 0.94, 0.27, g);
    mesh(softBox(0.45, 0.2, 0.28, 0.03), c, 0.42, 0.375, 0.02, g);
    mesh(slab(0.36, 0.02, 0.2), shade(c, 0.78), 0.42, 0.482, 0.02, g);
    mesh(slab(0.18, 0.03, 0.03), 0x4a4d55, 0.42, 0.497, 0.02, g);
  },

  printer(g, c) {
    mesh(softBox(0.7, 0.28, 0.5, 0.04), 0x6e7681, 0, 0.14, 0, g);
    mesh(softBox(0.75, 0.58, 0.5, 0.05), c, 0, 0.57, 0, g);
    mesh(softBox(0.7, 0.08, 0.46, 0.02), shade(c, 0.85), 0, 0.9, 0, g);
    mesh(slab(0.28, 0.006, 0.2), 0xfffaf0, 0.02, 0.944, 0, g).rotation.y = -0.12;
    mesh(slab(0.3, 0.02, 0.015), 0x33363e, 0, 0.84, 0.252, g);
    mesh(slab(0.5, 0.1, 0.05), 0x4a4d55, 0, 0.22, 0.255, g);
    mesh(slab(0.42, 0.04, 0.04), 0xfff8e7, 0, 0.27, 0.26, g);
  },

  "water-cooler"(g, c) {
    mesh(softBox(0.42, 0.78, 0.42, 0.06), 0xfffaf0, 0, 0.39, 0, g);
    mesh(softBox(0.45, 0.08, 0.45, 0.02), 0xf0f3f5, 0, 0.82, 0, g);
    mesh(slab(0.24, 0.03, 0.08), 0x6e7681, 0, 0.52, 0.183, g);
    for (const x of [-0.07, 0.07]) mesh(cyl(0.025, 0.025, 0.08, 10), 0x4a4d55, x, 0.63, 0.2, g);
    mesh(cyl(0.075, 0.075, 0.12, 14), paint(c, { transparent: true, opacity: 0.42, depthWrite: false }), 0, 0.87, 0, g).castShadow = false;
    mesh(cyl(0.19, 0.19, 0.4, 18), paint(c, { transparent: true, opacity: 0.42, depthWrite: false }), 0, 1.12, 0, g).castShadow = false;
    mesh(cyl(0.17, 0.17, 0.32, 18), paint(shade(c, 0.78), { transparent: true, opacity: 0.38, depthWrite: false }), 0, 1.08, 0, g).castShadow = false;
    mesh(cyl(0.05, 0.05, 0.03, 10), shade(c, 0.7), 0, 1.335, 0, g);
  },

  fridge(g, c) {
    mesh(softBox(0.75, 1.7, 0.62, 0.08), c, 0, 0.85, 0, g);
    mesh(softBox(0.7, 0.5, 0.03, 0.03), shade(c, 0.97), 0, 1.4, 0.315, g);
    mesh(softBox(0.7, 0.98, 0.03, 0.03), shade(c, 0.97), 0, 0.61, 0.315, g);
    for (const [y, h] of [[1.27, 0.3], [0.8, 0.35]]) mesh(slab(0.032, h, 0.025), 0xb9bec5, 0.27, y, 0.332, g);
  },

  "vending-machine"(g, c) {
    mesh(softBox(1, 1.9, 0.76, 0.05), c, 0, 0.95, 0, g);
    mesh(slab(0.84, 1.12, 0.01), 0x1b1f27, 0, 1.3, 0.375, g);
    const snacks = [0xe0589a, 0xf0c987, 0x2aa3d9, 0x5e9e57, 0xc4573a, 0x7a5cc8, 0xfffaf0, 0x2f8f5b];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        mesh(slab(0.12, 0.14, 0.025), snacks[(row * 3 + col) % snacks.length], -0.3 + col * 0.2, 0.94 + row * 0.24, 0.385, g);
      }
    }
    mesh(slab(0.82, 1.1, 0.02), paint(0x1f2834, { transparent: true, opacity: 0.5, depthWrite: false }), 0, 1.3, 0.39, g).castShadow = false;
    mesh(slab(0.18, 0.5, 0.03), 0x33363e, 0.4, 1.1, 0.38, g);
    for (let i = 0; i < 3; i += 1) mesh(slab(0.03, 0.03, 0.006), [0x7ed957, 0xf0c34a, 0xc4573a][i], 0.4, 1.22 - i * 0.06, 0.396, g);
    mesh(slab(0.4, 0.09, 0.04), 0x33363e, 0, 0.62, 0.38, g);
    mesh(slab(0.34, 0.03, 0.004), 0x12161c, 0, 0.61, 0.397, g);
  },

  "arcade-machine"(g, c, text, textures) {
    mesh(softBox(0.75, 1.15, 0.7, 0.05), c, 0, 0.575, -0.02, g);
    mesh(softBox(0.75, 0.55, 0.5, 0.05), c, 0, 1.37, -0.1, g);
    mesh(softBox(0.7, 0.22, 0.16, 0.03), new THREE.MeshBasicMaterial({ color: c }), 0, 1.68, 0.02, g).castShadow = false;
    mesh(slab(0.58, 0.4, 0.02), 0x12161c, 0, 1.36, 0.16, g);
    const screen = canvasOf(textures, 256, 160, (ctx, w, h) => {
      ctx.fillStyle = "#10202f";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 7; i += 1) {
        ctx.fillStyle = i % 2 ? "#35d0c8" : "#f0c34a";
        ctx.fillRect(24 + i * 32, 24 + ((i * 37) % 54), 18, 12);
      }
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(w / 2 - 9, h - 38, 18, 8);
    });
    mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshBasicMaterial({ map: screen }), 0, 1.36, 0.172, g).castShadow = false;
    mesh(softBox(0.75, 0.14, 0.42, 0.04), c, 0, 1.0, 0.19, g);
    mesh(cyl(0.008, 0.008, 0.12, 8), 0x2b2d33, -0.18, 1.12, 0.22, g);
    ball(g, new THREE.MeshBasicMaterial({ color: 0xc4573a }), 0.035, -0.18, 1.19, 0.22, 1, MINI).castShadow = false;
    for (const [x, color] of [[0.06, 0xf0c34a], [0.16, 0x5e9e57]]) {
      mesh(cyl(0.035, 0.035, 0.02, 14), new THREE.MeshBasicMaterial({ color }), x, 1.085, 0.24, g).castShadow = false;
    }
    mesh(slab(0.18, 0.06, 0.02), 0x33363e, 0, 0.72, 0.335, g);
  },

  "table-tennis"(g, c) {
    mesh(softBox(2.4, 0.08, 1.4, 0.03), c, 0, 0.75, 0, g);
    for (const [x, z] of [[-1.08, 0.6], [1.08, 0.6], [-1.08, -0.6], [1.08, -0.6]]) {
      mesh(softBox(0.08, 0.71, 0.08, 0.02), 0x6e7681, x, 0.355, z, g);
    }
    for (const z of [-0.66, 0.66]) mesh(slab(2.32, 0.008, 0.02), 0xfffaf0, 0, 0.794, z, g);
    for (const x of [-1.16, 1.16]) mesh(slab(0.02, 0.008, 1.32), 0xfffaf0, x, 0.794, 0, g);
    mesh(slab(2.32, 0.008, 0.012), 0xfffaf0, 0, 0.794, 0, g);
    mesh(slab(0.015, 0.12, 1.36), 0x33363e, 0, 0.85, 0, g);
    mesh(slab(0.03, 0.015, 1.38), 0xfffaf0, 0, 0.915, 0, g);
    for (const z of [-0.68, 0.68]) mesh(cyl(0.02, 0.02, 0.15, 8), 0x33363e, 0, 0.86, z, g);
    for (const [x, z, color] of [[-0.55, 0.32, 0xc4573a], [0.5, -0.28, 0x33363e]]) {
      mesh(cyl(0.09, 0.09, 0.015, 20), color, x, 0.8, z, g);
      mesh(slab(0.035, 0.012, 0.14), 0xf0c987, x, 0.8, z + 0.11, g);
    }
    ball(g, 0xfffaf0, 0.035, 0.95, 0.83, 0.35, 1, MINI);
  },

  "fish-tank"(g, c) {
    mesh(softBox(1.2, 0.6, 0.5, 0.04), 0x5f3a26, 0, 0.3, 0, g);
    mesh(softBox(1.09, 0.04, 0.44, 0.01), 0xc9b18a, 0, 0.62, 0, g);
    mesh(softBox(1.15, 0.6, 0.48, 0.03), paint(0xbfe6f2, { transparent: true, opacity: 0.24, depthWrite: false }), 0, 0.9, 0, g).castShadow = false;
    mesh(softBox(1.09, 0.5, 0.44, 0.02), paint(0x6fb7cf, { transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.91, 0, g).castShadow = false;
    for (const [x, z] of [[-0.35, 0.1], [-0.18, -0.1], [0.3, 0.08], [0.42, -0.06]]) {
      mesh(new THREE.ConeGeometry(0.055, 0.22, 8), 0x3f7d4a, x, 0.75, z, g);
    }
    for (const [x, y, z] of [[-0.28, 0.86, 0.02], [0.06, 1.0, 0.12], [0.32, 1.06, -0.08]]) {
      ball(g, c, 0.075, x, y, z, 0.6, MINI);
      mesh(new THREE.ConeGeometry(0.045, 0.08, 3), c, x - 0.1, y, z, g).rotation.z = Math.PI / 2;
      ball(g, 0x221d1d, 0.012, x + 0.05, y, z + 0.05, 1, MINI);
    }
    mesh(slab(1.16, 0.03, 0.49), 0x6e7681, 0, 1.21, 0, g);
  },

  "trophy-cabinet"(g, c) {
    mesh(softBox(1.05, 1.5, 0.04, 0.01), c, 0, 0.8, -0.19, g);
    mesh(softBox(1.1, 0.12, 0.44, 0.02), c, 0, 0.06, 0, g);
    mesh(softBox(1.1, 0.06, 0.44, 0.02), c, 0, 1.57, 0, g);
    for (const x of [-0.525, 0.525]) mesh(softBox(0.05, 1.5, 0.44, 0.01), c, x, 0.8, 0, g);
    for (const y of [0.55, 1.02]) mesh(softBox(1.04, 0.04, 0.38, 0.01), shade(c, 0.9), 0, y, 0, g);
    mesh(softBox(1, 1.44, 0.02, 0.01), paint(0xd9eef5, { transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.81, 0.21, g).castShadow = false;
    for (const shelf of [0.57, 1.04]) {
      for (const x of [-0.33, 0, 0.33]) {
        mesh(cyl(0.055, 0.065, 0.02, 12), 0xf0c34a, x, shelf + 0.01, 0, g);
        mesh(cyl(0.015, 0.018, 0.06, 8), 0xf0c34a, x, shelf + 0.04, 0, g);
        mesh(cyl(0.07, 0.035, 0.1, 12), 0xf0c34a, x, shelf + 0.11, 0, g);
      }
    }
  },

  globe(g, c) {
    mesh(cyl(0.2, 0.24, 0.06, 20), c, 0, 0.03, 0, g);
    mesh(cyl(0.03, 0.04, 0.42, 12), c, 0, 0.27, 0, g);
    mesh(cyl(0.05, 0.05, 0.04, 10), c, 0, 0.49, 0, g);
    mesh(new THREE.TorusGeometry(0.28, 0.015, 8, 24), c, 0, 0.72, 0, g).rotation.y = 0.35;
    ball(g, 0x4f8fc0, 0.24, 0, 0.72, 0);
    const land = [[0.12, 0.78, 0.16], [-0.14, 0.66, 0.12], [0.04, 0.84, 0.04], [-0.1, 0.8, -0.1], [0.16, 0.62, -0.08], [-0.02, 0.6, 0.18]];
    land.forEach(([x, y, z], i) => ball(g, i % 2 ? 0x5e9e57 : 0x3f7d4a, 0.075, x, y, z, 0.8, MINI));
  },

  telescope(g, c) {
    for (let i = 0; i < 3; i += 1) {
      const leg = new THREE.Group();
      leg.rotation.y = i * 2.094;
      g.add(leg);
      mesh(cyl(0.022, 0.03, 0.85, 8), 0x6e7681, 0.14, 0.42, 0, leg).rotation.z = 0.32;
    }
    mesh(cyl(0.05, 0.05, 0.08, 12), 0x4a4d55, 0, 0.82, 0, g);
    const tube = new THREE.Group();
    tube.position.set(0, 0.96, -0.04);
    tube.rotation.x = -0.5;
    g.add(tube);
    mesh(cyl(0.07, 0.09, 0.85, 18), c, 0, 0, 0, tube);
    mesh(cyl(0.095, 0.095, 0.05, 18), 0x33363e, 0, 0.1, 0, tube);
    mesh(cyl(0.06, 0.06, 0.04, 12), 0x1b1f27, 0, 0.44, 0, tube);
    mesh(cyl(0.025, 0.025, 0.26, 8), 0x6e7681, 0.1, 0.14, 0, tube).rotation.z = 0.15;
  },

  cat(g, c) {
    const cushion = mesh(SPHERE, 0xd98f8f, 0, 0.05, 0, g);
    cushion.scale.set(0.3, 0.055, 0.215);
    const body = mesh(SPHERE, c, -0.04, 0.19, 0.02, g);
    body.scale.set(0.18, 0.11, 0.14);
    const head = mesh(SPHERE, c, 0.15, 0.23, 0.06, g);
    head.scale.set(0.11, 0.095, 0.1);
    for (const x of [0.11, 0.19]) mesh(new THREE.ConeGeometry(0.04, 0.07, 8), c, x, 0.33, 0.06, g);
    const tail = mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 14, Math.PI * 1.2), shade(c, 0.9), -0.13, 0.13, -0.04, g);
    tail.rotation.x = Math.PI / 2;
    for (const x of [0.12, 0.18]) mesh(slab(0.025, 0.006, 0.006), 0x221d1d, x, 0.26, 0.155, g);
    mesh(slab(0.02, 0.012, 0.006), 0xe07b6b, 0.15, 0.235, 0.158, g);
    for (const x of [-0.1, 0, 0.08]) mesh(slab(0.045, 0.012, 0.2), shade(c, 0.82), x, 0.29, 0.01, g).rotation.z = -0.15;
  },

  "clothes-rail"(g, c) {
    for (const x of [-0.72, 0.72]) {
      mesh(slab(0.06, 0.04, 0.5), 0x6e7681, x, 0.02, 0, g);
      mesh(cyl(0.025, 0.03, 1.55, 12), 0x6e7681, x, 0.795, 0, g);
    }
    mesh(cyl(0.02, 0.02, 1.44, 12), 0x8a8f98, 0, 1.55, 0, g).rotation.z = Math.PI / 2;
    const shirts = [0x2aa3d9, 0x5e9e57, 0xe0589a, 0xf0c987, 0x7a5cc8, 0xfffaf0];
    for (let i = 0; i < 6; i += 1) {
      const x = -0.55 + i * 0.22;
      const color = i % 2 === 0 ? c : shirts[i];
      mesh(cyl(0.008, 0.008, 0.06, 6), 0x6e7681, x, 1.52, 0, g);
      mesh(slab(0.16, 0.012, 0.012), 0x6e7681, x, 1.49, 0, g);
      mesh(softBox(0.2, 0.34, 0.07, 0.02), color, x, 1.31, 0.01, g);
      for (const side of [-1, 1]) mesh(slab(0.09, 0.16, 0.06), color, x + side * 0.12, 1.4, 0.01, g).rotation.z = side * 0.5;
    }
  },

  "washing-machine"(g, c) {
    mesh(softBox(0.95, 1.15, 0.85, 0.06), c, 0, 0.575, 0, g);
    mesh(softBox(0.85, 0.17, 0.03, 0.01), 0x6fa79b, 0, 0.98, 0.41, g);
    mesh(cyl(0.3, 0.3, 0.05, 28), 0xb9bec5, 0, 0.52, 0.415, g).rotation.x = Math.PI / 2;
    mesh(cyl(0.23, 0.23, 0.06, 28), 0x3c6d84, 0, 0.52, 0.42, g).rotation.x = Math.PI / 2;
  },

  "server-rack"(g, c) {
    mesh(softBox(0.9, 1.7, 0.7, 0.05), c, 0, 0.85, 0, g);
    for (let row = 0; row < 5; row += 1) {
      mesh(softBox(0.74, 0.2, 0.03, 0.01), 0x1b1f27, 0, 0.3 + row * 0.29, 0.345, g);
      [0x7ed957, 0x7ed957, 0xf0c34a, 0x2aa3d9].forEach((color, i) => {
        if ((row + i) % 3) mesh(slab(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color }), -0.26 + i * 0.09, 0.3 + row * 0.29, 0.365, g).castShadow = false;
      });
    }
  },

  cauldron(g, c) {
    mesh(cyl(1, 1, 0.03, 40), c, 0, 0.015, 0, g).castShadow = false;
    mesh(cyl(0.86, 0.86, 0.03, 40), shade(c, 0.8), 0, 0.025, 0, g).castShadow = false;
    for (let i = 0; i < 3; i += 1) {
      mesh(cyl(0.06, 0.05, 0.25, 10), 0x2b2d33, Math.cos(i * 2.1) * 0.34, 0.14, Math.sin(i * 2.1) * 0.34, g);
    }
    const pot = mesh(SPHERE, 0x33363e, 0, 0.6, 0, g);
    pot.scale.set(0.58, 0.464, 0.58);
    mesh(cyl(0.5, 0.46, 0.14, 28), 0x2b2d33, 0, 1.03, 0, g);
    mesh(cyl(0.42, 0.42, 0.02, 28), 0x7ed957, 0, 1.1, 0, g).castShadow = false;
    for (const [x, z, r] of [[-0.15, 0.1, 0.07], [0.12, -0.08, 0.06], [0.2, 0.18, 0.05]]) {
      mesh(new THREE.SphereGeometry(r, 10, 8), 0xa6ee84, x, 1.12, z, g).castShadow = false;
    }
  },

  planter(g, c) {
    mesh(softBox(1.6, 0.42, 0.5, 0.03), c, 0, 0.25, 0, g);
    for (const y of [0.17, 0.32]) mesh(slab(1.58, 0.012, 0.506), shade(c, 0.7), 0, y, 0, g);
    for (const x of [-0.7, 0.7]) mesh(softBox(0.1, 0.06, 0.44, 0.02), shade(c, 0.7), x, 0.03, 0, g);
    mesh(slab(1.48, 0.02, 0.4), 0x5f3a26, 0, 0.46, 0, g);
    for (let i = 0; i < 18; i += 1) {
      const x = -0.68 + i * 0.08;
      const leaf = mesh(LEAF, LEAVES[i % 4], x, 0.58 + ((i * 5) % 4) * 0.035, ((i * 3) % 5) * 0.06 - 0.12, g);
      leaf.scale.set(0.06, 0.15 + ((i * 7) % 3) * 0.03, 0.05);
      leaf.rotation.z = ((i % 3) - 1) * 0.3;
      if (i % 4 === 1 && i > 1 && i < 16) ball(g, [0xfffaf0, 0xf0c34a][(i >> 2) % 2], 0.045, x, 0.83, 0.04, 1, MINI);
    }
  },

  "solar-panel"(g, c) {
    for (const x of [-0.62, 0.62]) {
      mesh(softBox(0.07, 0.42, 0.07, 0.015), c, x, 0.21, 0.28, g);
      mesh(softBox(0.07, 0.98, 0.07, 0.015), c, x, 0.49, -0.3, g);
      mesh(softBox(0.07, 0.06, 0.66, 0.015), c, x, 0.12, 0, g);
    }
    const panel = new THREE.Group();
    panel.position.set(0, 0.76, 0);
    panel.rotation.x = 0.82;
    g.add(panel);
    mesh(softBox(1.56, 0.05, 1, 0.015), 0xf2f6f3, 0, 0, 0, panel);
    for (let col = 0; col < 5; col += 1) for (let row = 0; row < 3; row += 1) mesh(slab(0.28, 0.012, 0.295), (col + row) % 2 ? 0x24508c : 0x1f4579, -0.6 + col * 0.3, 0.028, -0.315 + row * 0.315, panel);
  },

  "wind-turbine"(g, c) {
    const bed = mesh(cyl(0.28, 0.24, 0.2, 20), 0x8c5a3c, 0, 0.1, 0, g);
    bed.scale.x = 1.2;
    for (let i = 0; i < 12; i += 1) {
      const a = i * 2.4;
      const blade = mesh(LEAF, LEAVES[i % 4], Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.15, g);
      blade.scale.set(0.035, 0.13, 0.035);
      blade.rotation.z = -Math.cos(a) * 0.35;
    }
    mesh(cyl(0.025, 0.045, 1.2, 12), c, 0, 0.8, 0, g);
    mesh(softBox(0.09, 0.09, 0.2, 0.03), c, 0, 1.43, 0.02, g);
    const rotor = new THREE.Group();
    rotor.position.set(0, 1.43, 0.15);
    g.add(rotor);
    ball(rotor, 0x17855a, 0.05, 0, 0, 0);
    for (let i = 0; i < 3; i += 1) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;
      rotor.add(arm);
      mesh(LEAF, c, 0, 0.24, 0, arm).scale.set(0.05, 0.22, 0.015);
    }
  },

  "living-wall"(g, c) {
    mesh(softBox(2.7, 1.5, 0.05, 0.02), c, 0, 0, 0.025, g);
    mesh(slab(2.56, 1.36, 0.02), 0x2f6b45, 0, 0, 0.05, g);
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 14; col += 1) {
        const n = row * 7 + col * 5;
        const leaf = mesh(LEAF, LEAVES[(n + (col >> 1)) % 4], -1.16 + col * 0.1785, -0.56 + row * 0.187, 0.075, g);
        leaf.scale.set(0.105, 0.085 + (n % 3) * 0.012, 0.04 + (n % 4) * 0.008);
        leaf.rotation.z = ((n % 5) - 2) * 0.35;
        if (n % 11 === 3) ball(g, n % 2 ? 0xfffaf0 : 0xf0c34a, 0.032, -1.16 + col * 0.1785, -0.56 + row * 0.187, 0.125, 1, MINI);
      }
    }
  },

  "hanging-plants"(g, c) {
    mesh(softBox(1.3, 0.05, 0.14, 0.015), c, 0, 0.1, 0.07, g);
    [-0.45, 0, 0.45].forEach((x, pot) => {
      mesh(cyl(0.078, 0.06, 0.14, 14), pot === 1 ? 0x17855a : 0xfffaf0, x, 0.195, 0.08, g);
      for (let i = 0; i < 5; i += 1) {
        const leaf = mesh(LEAF, LEAVES[(i + pot) % 4], x + (i - 2) * 0.045, 0.33, 0.08, g);
        leaf.scale.set(0.035, 0.1, 0.03);
        leaf.rotation.z = (2 - i) * 0.35;
      }
      // Vines that hang over the edge.
      for (const side of [-1, 0, 1]) {
        const long = 4 + ((pot * 2 + side + 3) % 3);
        for (let i = 0; i < long; i += 1) {
          const leaf = mesh(LEAF, LEAVES[(i + side + 4) % 4], x + side * 0.1 + (i % 2 ? 0.02 : -0.02), 0.14 - i * 0.092, 0.125, g);
          leaf.scale.set(0.045, 0.06, 0.02);
          leaf.rotation.z = i % 2 ? 0.5 : -0.5;
        }
      }
    });
  },

  "ant-farm"(g, c) {
    mesh(softBox(1.2, 0.45, 0.45, 0.04), c, 0, 0.225, 0, g);
    // The frame, the sand behind glass, and its tunnels.
    for (const x of [-0.56, 0.56]) mesh(softBox(0.06, 0.86, 0.2, 0.015), shade(c, 0.8), x, 0.88, 0, g);
    mesh(softBox(1.18, 0.06, 0.2, 0.015), shade(c, 0.8), 0, 1.32, 0, g);
    mesh(slab(1.06, 0.82, 0.12), 0xe0c295, 0, 0.87, 0, g);
    mesh(slab(1.06, 0.1, 0.122), 0x7fb865, 0, 1.23, 0, g);
    const tunnel = 0x6b4a2e;
    for (const [x, y, w, turn] of [[-0.3, 1.0, 0.36, 0.5], [0.05, 0.86, 0.5, -0.2], [0.3, 0.68, 0.34, 0.7], [-0.25, 0.66, 0.3, -0.4], [0.38, 1.05, 0.26, -0.9], [-0.05, 0.56, 0.26, 0]]) {
      mesh(slab(w, 0.035, 0.124), tunnel, x, y, 0, g).rotation.z = turn;
    }
    for (const [x, y] of [[-0.15, 0.6], [0.2, 0.62], [-0.44, 0.92], [0.12, 0.92]]) mesh(slab(0.12, 0.08, 0.124), tunnel, x, y, 0, g);
    for (const [x, y] of [[-0.38, 1.08], [-0.1, 0.89], [0.18, 0.8], [0.35, 0.69], [-0.2, 0.62], [0.42, 1.12], [0, 1.28]]) {
      for (const dx of [-0.018, 0.012]) ball(g, 0x221d1d, 0.016, x + dx, y, 0.064, 0.8, MINI);
    }
    mesh(slab(1.06, 0.82, 0.01), new THREE.MeshLambertMaterial({ color: 0xdff2f7, transparent: true, opacity: 0.18 }), 0, 0.87, 0.09, g).castShadow = false;
  },

  beehive(g, c) {
    for (const [x, z] of [[-0.3, -0.24], [0.3, -0.24], [-0.3, 0.24], [0.3, 0.24]]) mesh(softBox(0.07, 0.24, 0.07, 0.015), 0x8c5a3c, x, 0.12, z, g);
    for (let i = 0; i < 3; i += 1) {
      mesh(softBox(0.7, 0.27, 0.6, 0.03), i % 2 ? shade(c, 0.88) : c, 0, 0.375 + i * 0.28, 0, g);
      mesh(slab(0.24, 0.012, 0.02), shade(c, 0.6), 0, 0.42 + i * 0.28, 0.305, g);
    }
    mesh(softBox(0.8, 0.07, 0.7, 0.025), 0xfffaf0, 0, 1.2, 0, g);
    mesh(slab(0.3, 0.035, 0.03), 0x2b2620, 0, 0.27, 0.3, g);
    for (const [x, y, z] of [[0.3, 0.95, 0.31], [-0.3, 1.27, 0.24], [0.15, 1.25, 0.3], [0.33, 0.55, 0.3]]) {
      ball(g, 0xf0c34a, 0.045, x, y, z, 0.8, MINI);
      mesh(slab(0.018, 0.07, 0.07), 0x2b2620, x, y, z, g);
      for (const side of [-1, 1]) ball(g, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }), 0.03, x + side * 0.02, y + 0.045, z, 0.5, MINI).castShadow = false;
    }
  },

  hammock(g, c) {
    for (const x of [-0.95, 0.95]) {
      mesh(cyl(0.05, 0.06, 1.2, 12), 0x8c5a3c, x, 0.6, 0, g);
      mesh(softBox(0.22, 0.05, 0.3, 0.015), 0x6f4a2e, x, 0.025, 0, g);
      ball(g, 0x6f4a2e, 0.06, x, 1.2, 0, 0.6, MINI);
    }
    // The cloth sags between the posts, in strips, and ropes tie its ends on.
    const sag = (x) => 0.6 + (x / 0.78) ** 2 * 0.36;
    for (let i = -6; i <= 6; i += 1) {
      const x = i * 0.13;
      const strip = mesh(slab(0.14, 0.025, 0.6), i % 2 ? shade(c, 0.86) : c, x, sag(x), 0, g);
      strip.rotation.z = Math.atan((2 * x * 0.36) / 0.78 ** 2);
    }
    for (const side of [-1, 1]) for (const z of [-0.2, 0.2]) {
      const rope = mesh(slab(0.2, 0.015, 0.015), 0xe9d4ab, side * 0.86, 1.02, z * 0.5, g);
      rope.rotation.set(0, side * z * 1.2, side * 0.6);
    }
    ball(g, 0xfffaf0, 0.15, -0.45, 0.82, 0, 0.5);
  },

  "mushroom-lamp"(g, c) {
    mesh(cyl(0.11, 0.15, 0.85, 18), 0xf2ead8, 0, 0.425, 0, g);
    mesh(cyl(0.2, 0.24, 0.06, 20), 0x7fb865, 0, 0.03, 0, g);
    const cap = mesh(new THREE.SphereGeometry(0.34, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), c, 0, 0.82, 0, g);
    cap.scale.y = 0.85;
    mesh(new THREE.CircleGeometry(0.33, 28), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), 0, 0.815, 0, g).rotation.x = Math.PI / 2;
    for (const [a, r, y] of [[0.3, 0.2, 1.05], [2.1, 0.22, 1.02], [4, 0.18, 1.06], [5.3, 0.27, 0.96], [1.2, 0.28, 0.95], [3.1, 0.3, 0.92]]) {
      ball(g, 0xfffaf0, 0.045, Math.cos(a) * r, y, Math.sin(a) * r, 0.5, MINI);
    }
  },

  "log-pile"(g, c) {
    let i = 0;
    for (const [row, count] of [[0, 3], [1, 2], [2, 1]]) {
      for (let k = 0; k < count; k += 1) {
        const z = (k - (count - 1) / 2) * 0.19;
        const y = 0.1 + row * 0.165;
        mesh(cyl(0.095, 0.095, 1.2, 14), i % 2 ? shade(c, 0.85) : c, 0, y, z, g).rotation.z = Math.PI / 2;
        for (const x of [-0.601, 0.601]) mesh(new THREE.CircleGeometry(0.085, 14), 0xe0c295, x, y, z, g).rotation.y = x * (Math.PI / 2 / 0.601);
        i += 1;
      }
    }
  },

  "honeycomb-shelf"(g, c) {
    const cell = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 6);
    const r = 0.14;
    for (let row = 0; row < 4; row += 1) {
      const count = row % 2 ? 3 : 4;
      for (let k = 0; k < count; k += 1) {
        const x = (k - (count - 1) / 2) * r * Math.sqrt(3) * 1.02;
        const y = -0.32 + row * r * 1.52;
        const m = mesh(cell, c, x, y, 0.075, g);
        m.rotation.set(Math.PI / 2, Math.PI / 6, 0);
        mesh(new THREE.CircleGeometry(0.1, 6), shade(c, 0.55), x, y, 0.156, g).rotation.z = Math.PI / 6;
        if ((row * 3 + k) % 3 !== 1) {
          mesh(cyl(0.05, 0.05, 0.09, 12), 0xfff3dc, x, y - 0.03, 0.1, g);
          mesh(cyl(0.048, 0.048, 0.06, 12), 0xe0a21b, x, y - 0.045, 0.101, g);
          mesh(cyl(0.055, 0.055, 0.02, 12), 0xc4573a, x, y + 0.025, 0.1, g);
        }
      }
    }
  },

  poster(g, c, text, textures) {
    mesh(softBox(0.9, 1.2, 0.02, 0.01), 0xfffaf0, 0, 0, 0.01, g);
    const texture = canvasOf(textures, 384, 512, (ctx, w, h) => {
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(0, 0, w, h);
      if (text) {
        // Seen from across the room, the words are the poster.
        ctx.fillStyle = css(c);
        ctx.fillRect(0, 0, w, h * 0.3);
        ctx.fillRect(0, h * 0.94, w, h * 0.06);
        ctx.fillStyle = css(ink(c));
        star(ctx, w / 2, h * 0.16, w * 0.13);
        const { size, lines } = layoutText(ctx, text, w * 0.9, 104, 3, 800);
        ctx.fillStyle = "#33291f";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const lh = size * 1.1;
        lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.62 + (i - (lines.length - 1) / 2) * lh));
        return;
      }
      ctx.fillStyle = css(c);
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.37, w * 0.33, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(shade(c, 0.55));
      ctx.beginPath();
      ctx.moveTo(w / 2, h * 0.2);
      ctx.lineTo(w * 0.69, h * 0.46);
      ctx.lineTo(w * 0.31, h * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = css(ink(c));
      star(ctx, w / 2, h * 0.37, w * 0.12);
    });
    mesh(new THREE.PlaneGeometry(0.86, 1.14), new THREE.MeshLambertMaterial({ map: texture }), 0, 0, 0.022, g).castShadow = false;
  },

  "neon-sign"(g, c, text, textures) {
    mesh(softBox(2.1, 0.6, 0.06, 0.02), 0x1f2430, 0, 0, 0.03, g);
    const texture = canvasOf(textures, 896, 256, (ctx, w, h) => {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (!text) {
        ctx.fillStyle = css(c);
        ctx.shadowColor = css(c);
        ctx.shadowBlur = 30;
        star(ctx, w / 2, h / 2, h * 0.3);
        ctx.shadowBlur = 14;
        star(ctx, w / 2, h / 2, h * 0.26);
        return;
      }
      fitFont(ctx, text, w * 0.86, 160, 800);
      ctx.shadowColor = css(c);
      ctx.shadowBlur = 32;
      ctx.fillStyle = css(c);
      ctx.fillText(text, w / 2, h / 2);
      ctx.shadowBlur = 12;
      ctx.fillText(text, w / 2, h / 2);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "#fffaf0";
      ctx.fillText(text, w / 2, h / 2);
    });
    mesh(new THREE.PlaneGeometry(2, 0.54), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 0, 0, 0.062, g).castShadow = false;
  },

  banner(g, c, text, textures) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.325, 0.75);
    shape.lineTo(0.325, 0.75);
    shape.lineTo(0.325, -0.45);
    shape.lineTo(0, -0.75);
    shape.lineTo(-0.325, -0.45);
    shape.closePath();
    mesh(new THREE.ShapeGeometry(shape), c, 0, 0, 0.03, g);
    mesh(cyl(0.018, 0.018, 0.64, 12), 0x7a4b2e, 0, 0.73, 0.04, g).rotation.z = Math.PI / 2;
    const texture = canvasOf(textures, 256, 512, (ctx, w, h) => {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = css(ink(c));
      if (!text) {
        star(ctx, 0, 0, 54);
        return;
      }
      fitFont(ctx, text, h * 0.96, 170, 800);
      ctx.fillText(text, 0, 0);
    });
    mesh(new THREE.PlaneGeometry(0.55, 1.1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 0, 0.1, 0.045, g).castShadow = false;
  },

  painting(g, c, text, textures) {
    mesh(softBox(1.2, 0.85, 0.06, 0.02), 0x8c5a3c, 0, 0, 0.03, g);
    const texture = canvasOf(textures, 512, 346, (ctx, w, h) => {
      ctx.fillStyle = css(c);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f0c987";
      ctx.beginPath();
      ctx.arc(w * 0.76, h * 0.22, w * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffaf0";
      ctx.beginPath();
      ctx.ellipse(w * 0.22, h * 0.22, w * 0.1, h * 0.055, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.3, h * 0.2, w * 0.08, h * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5e9e57";
      ctx.beginPath();
      ctx.ellipse(w * 0.33, h * 0.72, w * 0.36, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3f7d4a";
      ctx.beginPath();
      ctx.ellipse(w * 0.78, h * 0.82, w * 0.42, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7a4b2e";
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
    });
    mesh(new THREE.PlaneGeometry(1.08, 0.73), new THREE.MeshLambertMaterial({ map: texture }), 0, 0, 0.062, g).castShadow = false;
  },

  "wall-screen"(g, c, text, textures) {
    mesh(softBox(1.8, 1.05, 0.06, 0.02), 0x2b2d33, 0, 0, 0.03, g);
    const texture = canvasOf(textures, 640, 358, (ctx, w, h) => {
      ctx.fillStyle = "#1b1f27";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#3a4150";
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(60, 30 + i * 65);
        ctx.lineTo(w - 30, 30 + i * 65);
        ctx.stroke();
      }
      const bars = [0.35, 0.55, 0.42, 0.72, 0.6, 0.85];
      ctx.fillStyle = css(c);
      bars.forEach((v, i) => ctx.fillRect(70 + i * 84, h - 40 - v * (h - 90), 46, v * (h - 90)));
      ctx.strokeStyle = "#fffaf0";
      ctx.lineWidth = 5;
      ctx.beginPath();
      bars.forEach((v, i) => {
        const x = 93 + i * 84;
        const y = h - 40 - v * (h - 90) - 14;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
      for (let i = 0; i < bars.length; i += 1) {
        ctx.fillStyle = "#fffaf0";
        ctx.beginPath();
        ctx.arc(93 + i * 84, h - 40 - bars[i] * (h - 90) - 14, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    mesh(new THREE.PlaneGeometry(1.7, 0.95), new THREE.MeshBasicMaterial({ map: texture }), 0, 0, 0.062, g).castShadow = false;
  },

  dartboard(g, c, text, textures) {
    mesh(cyl(0.375, 0.375, 0.05, 32), 0x33363e, 0, 0, 0.025, g).rotation.x = Math.PI / 2;
    const texture = canvasOf(textures, 512, 512, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const rings = [[0.5, 0x2b2d33], [0.44, c], [0.36, 0xf0c987], [0.27, c], [0.18, 0xf0c987], [0.1, c], [0.05, 0x2b2d33]];
      rings.forEach(([r, color]) => {
        ctx.fillStyle = typeof color === "number" ? css(color) : color;
        ctx.beginPath();
        ctx.arc(cx, cy, w * r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.strokeStyle = "#2b2d33";
      ctx.lineWidth = 3;
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * w * 0.5, cy + Math.sin(a) * w * 0.5);
        ctx.stroke();
      }
    });
    mesh(new THREE.CircleGeometry(0.37, 32), new THREE.MeshLambertMaterial({ map: texture }), 0, 0, 0.052, g);
    for (const [x, y] of [[-0.13, 0.09], [0.11, 0.13], [0.07, -0.14]]) {
      mesh(slab(0.008, 0.008, 0.05), 0x8a8f98, x, y, 0.075, g);
      mesh(slab(0.035, 0.035, 0.006), shade(c, 0.85), x, y, 0.097, g);
    }
  },
};

// item: { prop, color, text }. color is a number such as 0xc4573a; text is a string that may be "".
// Returns the group to place, and every CanvasTexture made for it, so the caller can dispose of them.
export function createProp(item) {
  const data = item && typeof item === "object" ? item : {};
  const group = new THREE.Group();
  const textures = [];
  if (!Object.hasOwn(BUILD, data.prop)) return { group, textures };
  const color = typeof data.color === "number" ? data.color : 0xc4573a;
  const text = typeof data.text === "string" ? data.text : "";
  BUILD[data.prop](group, color, text, textures);
  return { group, textures };
}
