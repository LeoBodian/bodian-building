"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createMcp } = require("./mcp");
const { Registry, Refused, furniture } = require("./registry");
const { COLORS, MAX_DECOR, PROPS, decorOf, placeDecor } = require("./public/decor.js");
const { THEMES, layoutOf } = require("./public/floors.js");

const floors = JSON.parse(fs.readFileSync(path.join(__dirname, "floors.json"), "utf8"));
const teams = [...floors.map((f) => f.team), [], [{ role: "qa" }], Array.from({ length: 10 }, (_, i) => ({ role: `r${i}` })), Array.from({ length: 18 }, (_, i) => ({ role: i ? `r${i}` : "qa" })), Array.from({ length: 9 }, (_, i) => ({ role: `r${i}` })),
  Array.from({ length: 18 }, (_, i) => ({ role: `r${i}`, dept: `Dept ${i % 5}` }))];
const shop = (more) => { const registry = new Registry(); registry.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "developer" }], ...more }); return registry; };

test("furniture stays in the room, off the desks and off other furniture", () => {
  const everything = Object.keys(PROPS).map((prop) => ({ prop }));
  for (const team of teams) {
    const layout = layoutOf(team);
    const { w, d } = layout.room;
    const { placed, left } = placeDecor(layout, everything);
    assert.equal(placed.length + left.length, everything.length);
    const boxes = placed.map((p) => {
      const def = PROPS[p.prop];
      const [bw, bd] = p.turn ? [def.d ?? 0.1, def.w] : [def.w, def.d ?? 0.1];
      return { prop: p.prop, wall: def.wall === true, turn: p.turn, x0: p.x - bw / 2, x1: p.x + bw / 2, z0: p.z - bd / 2, z1: p.z + bd / 2 };
    });
    for (const b of boxes) {
      assert.ok(b.x0 >= -w / 2 - 0.01 && b.x1 <= w / 2 && b.z0 >= -d / 2 - 0.01 && b.z1 <= d / 2, `${b.prop} is outside`);
      if (!b.wall) for (const [x, z] of Object.values(layout.seats)) assert.ok(b.x1 <= x - 0.85 || b.x0 >= x + 0.85 || b.z1 <= z - 0.7 || b.z0 >= z + 0.8, `${b.prop} is on a desk`);
      for (const o of boxes) if (o !== b && o.wall === b.wall) assert.ok(b.x1 <= o.x0 || o.x1 <= b.x0 || b.z1 <= o.z0 || o.z1 <= b.z0, `${b.prop} is in ${o.prop}`);
    }
  }
});

test("a thing goes to what it should be near", () => {
  const layout = layoutOf([{ role: "developer" }]);
  const at = (near) => placeDecor(layout, [{ prop: "beanbag", near }]).placed[0];
  assert.ok(at("right").x > 5);
  assert.ok(at("left").x < -4);
  assert.ok(at("front").z > 2);
});

test("a project chooses its furniture, and is told why when it cannot", () => {
  const registry = shop({ decor: [{ prop: "Sofa", color: "Teal", near: "Lead", text: "not for a sofa", extra: 1 }] });
  assert.deepEqual(registry.find("shop").decor, [{ prop: "sofa", near: "lead", color: "teal" }]);
  const refused = (decor, why) => assert.throws(() => registry.update("shop", { decor }), (e) => e instanceof Refused && why.test(e.message));
  refused("sofa", /must be a list/);
  refused([{ prop: "throne" }], /no prop called "throne".*sofa/);
  for (const prop of ["__proto__", "constructor", null]) refused([{ prop }], /no prop called/);
  refused([null], /no prop called/);
  refused([{ prop: "sofa", color: "#ff0000" }], /color must be one of/);
  for (const near of ["the moon", "constructor"]) refused([{ prop: "sofa", near }], /near can be .*developer/);
  refused(Array(MAX_DECOR + 1).fill({ prop: "cat" }), /at most/);
  refused(Array(12).fill({ prop: "table-tennis" }), /no room/);
  assert.equal(registry.find("shop").decor.length, 1, "a refused change changed something");
  registry.update("shop", { decor: [{ prop: "poster", text: "password=hunter22" }] });
  assert.doesNotMatch(JSON.stringify(registry.floors), /hunter22/);
  registry.update("shop", { about: "Other" });
  assert.equal(registry.find("shop").decor.length, 1);
  registry.update("shop", { decor: [] });
  assert.deepEqual(furniture(registry.find("shop")), { placed: [], left: [] });
});

test("a big team without departments has a floor, and its tools answer", () => {
  const registry = shop();
  const mcp = createMcp({ registry, state: () => ({ floors: [] }) });
  const call = (name, args) => mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result;
  for (const n of [9, 10, 18]) {
    const team = Array.from({ length: n }, (_, i) => ({ role: `r${i}` }));
    assert.ok(!call("update_project", { project: "shop", team, decor: [{ prop: "cat", near: `r${n - 1}` }] }).isError);
    assert.match(call("project_status", { project: "shop" }).content[0].text, /Furniture: \[/);
    assert.equal(Object.values(layoutOf(team).seats).filter(Boolean).length, n + 3);
  }
});

test("near takes the names the project used, and only text is text", () => {
  const registry = new Registry();
  const team = [{ role: "Art Director", dept: "Production & Design Department" }, { role: "dev", name: "Wizard" }];
  const floor = registry.add({ name: "Shop", folder: "C:/x/Shop", team, decor: ["Art Director", "Wizard", "Production & Design Department"].map((near) => ({ prop: "cat", near })) });
  assert.deepEqual(floor.decor.map((i) => i.near), ["art-director", "dev", floor.team[0].dept.toLowerCase()]);
  // The list as project_status gives it can be sent back after a role has left.
  registry.update("shop", { team: [{ role: "ui" }] });
  registry.update("shop", { decor: floor.decor });
  for (const word of ["prop", "near", "color", "text"]) for (const bad of [{ toString: 1 }, ["sofa"], false, 3, "key".repeat(1e5)]) {
    assert.throws(() => registry.update("shop", { decor: [{ prop: "poster", [word]: bad }] }), (e) => e instanceof Refused && /must be text/.test(e.message));
    const raw = [{ ...floor, decor: [{ prop: "poster", [word]: bad }] }];
    assert.equal(new Registry("", raw).floors.length, 1);
  }
});

test("only open floors get the usual thing by themselves", () => {
  assert.deepEqual(decorOf({ theme: "witches", team: [{ role: "ui", dept: "Art" }] }), []);
  assert.equal(decorOf({ theme: "witches", team: [{ role: "ui" }] })[0].prop, "cauldron");
});

test("choices are kept in the file, and an unknown thing in it does not cost the floor", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-decor-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "floors.json");
  const first = new Registry(file);
  first.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "developer" }], decor: [{ prop: "cat", near: "developer" }, { prop: "neon-sign", text: "Open" }] });
  assert.deepEqual(new Registry(file).floors, first.floors);
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  saved[0].decor.push({ prop: "hologram" }, null);
  fs.writeFileSync(file, JSON.stringify(saved));
  assert.deepEqual(new Registry(file).floors[0].decor.map((i) => i.prop), ["cat", "neon-sign"]);
  // The role it stood by has left: it stays, somewhere else.
  first.update("shop", { team: [{ role: "ui" }] });
  assert.equal(furniture(first.find("shop")).placed.length, 2);
});

test("the tools offer the furniture, and say what a floor has", () => {
  const registry = shop({ theme: "laundry" });
  const mcp = createMcp({ registry, state: () => ({ floors: [] }) });
  const call = (name, args) => mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result;
  assert.match(call("project_status", { project: "shop" }).content[0].text, /Furniture: washing-machine \(nothing chosen/);
  const done = call("update_project", { project: "shop", decor: [{ prop: "cat" }] });
  assert.match(done.content[0].text, /Furniture: \[\{"prop":"cat"\}\]/);
  assert.equal(call("update_project", { project: "shop", decor: [{ prop: "throne" }] }).isError, true);
  for (const tool of mcp.tools.filter((x) => /^(add|update)_project$/.test(x.name))) assert.deepEqual(tool.inputSchema.properties.decor.items.properties.prop.enum, Object.keys(PROPS));
});

test("every prop is drawn, inside its size, with and without writing", async (t) => {
  // The page finds vendor/ beside its own files, as the server lays them out.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-props-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const from of ["public", "vendor"]) fs.cpSync(path.join(__dirname, from), from === "public" ? dir : path.join(dir, "vendor"), { recursive: true });
  const page = (file) => import(pathToFileURL(path.join(dir, file)).href);
  const THREE = await page("vendor/three.module.js");
  // Just enough of a canvas for the things with writing on them.
  const pen = new Proxy({}, { get: (_, k) => (k === "measureText" ? (s) => ({ width: String(s).length * 20 }) : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {})), set: () => true });
  globalThis.document ??= { createElement: () => ({ getContext: () => pen, width: 0, height: 0 }) };
  const { createProp } = await page("props.js");
  for (const [prop, def] of Object.entries(PROPS)) {
    assert.ok(Object.hasOwn(COLORS, def.color), prop);
    for (const text of ["", "Ünïcödé 文字", "Eighteen letters!!"]) {
      const { group, textures } = createProp({ prop, color: COLORS[def.color], text });
      assert.ok(Array.isArray(textures), prop);
      const size = new THREE.Box3().setFromObject(group);
      assert.ok(group.children.length > 0, `${prop} is empty`);
      const [w, d] = [def.w / 2 + 0.06, def.wall ? 0.16 : def.d / 2 + 0.06];
      const [low, high] = def.wall ? [-def.h / 2 - 0.06, def.h / 2 + 0.06] : [-0.02, def.h + 0.1];
      const around = `${prop}: ${[size.min, size.max].map((v) => v.toArray().map((n) => n.toFixed(2)).join(" ")).join(" to ")}`;
      assert.ok(size.min.x >= -w && size.max.x <= w && size.min.z >= (def.wall ? -0.06 : -d) && size.max.z <= d && size.min.y >= low && size.max.y <= high, around);
    }
  }
  assert.equal(createProp({ prop: "constructor", color: 0, text: "" }).group.children.length, 0);
});

test("the furniture that comes with the colours fits the floors that have them", () => {
  for (const floor of floors) {
    assert.ok(Object.hasOwn(THEMES, floor.theme));
    assert.deepEqual(placeDecor(layoutOf(floor.team), decorOf(floor)).left, [], floor.id);
  }
});
