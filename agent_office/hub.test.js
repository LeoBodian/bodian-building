"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { Registry, Refused } = require("./registry");
const { createMcp } = require("./mcp");
const { createServer } = require("./server");

const MIN = 60 * 1000;
const TOKEN = "test-hub-token"; // a made-up token for the tests, not a secret
const AUTH = { Authorization: `Bearer ${TOKEN}` };

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const use = (id, name, input = {}) => ({ type: "tool_use", id, name, input });

// One request to a server on 127.0.0.1, with its real Host header unless a test overrides it.
function ask(port, url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((done, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: url, method, headers }, (res) => {
      let reply = "";
      res.on("data", (part) => { reply += part; }).on("end", () => done({ code: res.statusCode, body: reply, headers: res.headers }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const listen = (server) => new Promise((done) => { server.listen(0, "127.0.0.1", done); });

function temporary(t, prefix = "hub-test-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function serving(t, options) {
  const server = createServer(options);
  await listen(server);
  t.after(() => server.stop());
  return server;
}

// ---------------------------------------------------------------------------
// Registry: the list of floors and their teams

test("add builds a floor from its name, with a clean team", () => {
  const registry = new Registry();
  const floor = registry.add({ name: "Test Shop", folder: "C:/x/Test Shop", team: [{ role: "developer" }, { role: "UI", name: "Robin", model: "sonnet" }] });
  assert.equal(floor.id, "test-shop");
  assert.equal(floor.name, "Test Shop");
  assert.deepEqual(floor.folders, ["C:/x/Test Shop"]);
  assert.deepEqual(floor.team.map((member) => [member.role, member.name, member.model]), [["developer", "Developer", "deepseek"], ["ui", "Robin", "sonnet"]]);
  assert.throws(() => registry.add({ name: "Test Shop", team: [] }), (error) => error instanceof Refused && /already a floor/.test(error.message));
});

test("a floor that does not pass the checks is refused with a useful reason", () => {
  const registry = new Registry();
  const attempt = (name, more) => () => registry.add({ name, folder: "C:/x/Fine", ...more });
  assert.throws(attempt("Nineteen", { team: Array.from({ length: 19 }, (_, i) => ({ role: `r${i}` })) }), (error) => error instanceof Refused && /19/.test(error.message));
  assert.equal(registry.add({ name: "Eighteen", team: Array.from({ length: 18 }, (_, i) => ({ role: `r${i}` })) }).team.length, 18);
  registry.remove("eighteen", "eighteen");
  assert.throws(attempt("Lead", { team: [{ role: "lead" }] }), (error) => error instanceof Refused && /lead/.test(error.message));
  assert.throws(attempt("Twice", { team: [{ role: "ui" }, { role: "ui" }] }), (error) => error instanceof Refused && /twice/.test(error.message));
  assert.throws(attempt("Model", { team: [{ role: "ui", model: "gpt-4" }] }), (error) => error instanceof Refused && /model must be one of/.test(error.message));
  assert.throws(() => registry.add({ name: "Relative", folder: "relative/path", team: [] }), (error) => error instanceof Refused && /full path/.test(error.message));
  registry.add({ name: "Remove", folder: "C:/x/Remove", team: [] });
  assert.throws(() => registry.remove("remove", "wrong"), (error) => error instanceof Refused && /cannot be undone/.test(error.message));
  assert.equal(registry.floors.length, 1);
});

test("text is cut and secrets are masked", () => {
  const registry = new Registry();
  registry.add({ name: "Notes", team: [] });
  const floor = registry.note("notes", `password=hunter22 ${"x".repeat(400)}`, "Lead");
  const note = floor.notes.at(-1);
  assert.ok(!note.text.includes("hunter22"), note.text);
  assert.match(note.text, /\[redacted\]/);
  assert.equal([...note.text].length, 280);
  assert.ok(note.text.endsWith("…"));
});

test("a very long text is refused at once, wherever it is", () => {
  const registry = new Registry();
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "ui" }] });
  const mcp = createMcp({ registry, state: () => ({ floors: [] }) });
  const before = JSON.stringify(registry.floors);
  const from = performance.now();
  for (const long of ["x".repeat(1e5), "key".repeat(1e5), "/".repeat(1e5) + "x"]) {
    for (const [name, args] of [
      ["post_note", { project: "shop", text: long }], ["post_note", { project: "shop", text: "hello", by: long }], ["project_status", { project: long }],
      ["add_project", { name: "New", folder: long }], ["add_project", { name: long, folder: "C:/x/New" }], ["update_project", { project: "shop", add_folder: long }],
      ["update_project", { project: "shop", about: long }], ["update_project", { project: "shop", team: [{ role: "ui", job: long }] }],
    ]) {
      const { result } = mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
      assert.equal(result.isError, true, name);
      assert.match(result.content[0].text, /1000 characters at most/);
    }
    // A list where a text belongs would be joined into one long text.
    const list = ["a://", ...Array(9).fill(":".repeat(990)), ...Array(50000).fill(1)];
    for (const bad of [list, Array(50000).fill([]), [long], { deep: [long] }, ["hello"]]) {
      for (const [name, args] of [
        ["post_note", { project: "shop", text: bad }], ["post_note", { project: "shop", text: "hello", by: bad }], ["project_status", { project: bad }], ["add_project", { name: bad }],
        ["update_project", { project: "shop", about: bad }], ["update_project", { project: "shop", team: [{ role: "ui", job: bad }] }], ["update_project", { project: "shop", team: [bad] }],
        ["update_project", { project: "shop", team: bad }], ["update_project", { project: "shop", decor: [{ prop: "poster", text: bad }] }],
      ]) assert.equal(mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result.isError, true, name);
    }
    assert.ok(mcp.handle({ jsonrpc: "2.0", id: 1, method: long }).error);
    assert.ok(mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: long } }).error);
    assert.throws(() => registry.update("shop", { add_folder: long }), Refused);
  }
  const many = Array.from({ length: 18 }, (_, i) => ({ role: `r${i}`, job: "keya+".repeat(200) }));
  assert.equal(mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "update_project", arguments: { project: "shop", team: many } } }).result.isError, true);
  // As long as a text may be, in the shape that used to take longest.
  const worst = { role: "ui", name: "key".repeat(333), job: "key".repeat(333), dept: "key".repeat(333) };
  mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "update_project", arguments: { project: "shop", team: [worst] } } });
  assert.ok(performance.now() - from < 1000, "long texts hold everybody up");
  assert.notEqual(JSON.stringify(registry.floors), before);
});

test("a role's department is cleaned and cut like the other fields, and is left out when there is none", () => {
  const registry = new Registry();
  const floor = registry.add({ name: "Studio", team: [
    { role: "art", dept: "  Art \n" }, { role: "code", dept: "Production & Design Department" }, { role: "snd", dept: "password=hunter22" },
    { role: "none" }, { role: "blank", dept: "   " }, { role: "odd", dept: 42 },
  ] });
  const dept = (role) => floor.team.find((m) => m.role === role).dept;
  assert.equal(dept("art"), "Art");
  assert.equal([...dept("code")].length, 24);
  assert.ok(dept("code").endsWith("…"));
  assert.ok(!dept("snd").includes("hunter22"), dept("snd"));
  assert.equal(dept("odd"), "42");
  for (const role of ["none", "blank"]) assert.equal(Object.hasOwn(floor.team.find((m) => m.role === role), "dept"), false, role);
  registry.update("studio", { team: [{ role: "art", dept: "Art" }, { role: "code" }] });
  assert.deepEqual(registry.find("studio").team.map((m) => m.dept), ["Art", undefined]);
});

test("a list saved before departments existed loads as it was, and departments survive a save", (t) => {
  const dir = temporary(t, "hub-old-");
  const file = path.join(dir, "floors.json");
  const old = [{ id: "shop", name: "Shop", about: "", theme: "laundry", folders: ["C:/x/Shop"], team: [{ role: "developer", name: "Developer", job: "Code", model: "deepseek" }], notes: [], createdAt: 5 }];
  fs.writeFileSync(file, JSON.stringify(old));
  const registry = new Registry(file);
  assert.deepEqual(registry.floors, old);
  registry.update("shop", { team: [{ role: "developer", dept: "Code" }] });
  assert.equal(new Registry(file).find("shop").team[0].dept, "Code");
});

test("a floor keeps only the last 20 notes", () => {
  const registry = new Registry();
  registry.add({ name: "Busy", team: [] });
  for (let i = 0; i < 25; i += 1) registry.note("busy", `note ${i}`, "Lead");
  const floor = registry.find("busy");
  assert.equal(floor.notes.length, 20);
  assert.equal(floor.notes[0].text, "note 5");
  assert.equal(floor.notes.at(-1).text, "note 24");
});

test("find takes the id or the name, and update adds and removes folders", () => {
  const registry = new Registry();
  registry.add({ name: "Test Shop", folder: "C:/x/Test Shop", team: [] });
  assert.equal(registry.find("test-shop").id, "test-shop");
  assert.equal(registry.find("Test Shop").id, "test-shop");
  registry.update("test-shop", { add_folder: "C:/x/Second" });
  assert.deepEqual(registry.find("test-shop").folders, ["C:/x/Test Shop", "C:/x/Second"]);
  registry.update("Test Shop", { remove_folder: "C:/x/Test Shop" });
  assert.deepEqual(registry.find("test-shop").folders, ["C:/x/Second"]);
});

test("a file keeps the floors between runs, starts from the seed, and drops a bad floor", (t) => {
  const dir = temporary(t, "hub-registry-");
  const file = path.join(dir, "floors.json");
  const first = new Registry(file, [{ id: "seed", name: "Seed", folders: ["C:/x/Seed"] }]);
  assert.deepEqual(first.floors.map((floor) => floor.id), ["seed"]);
  first.add({ name: "Saved", folder: "C:/x/Saved", team: [{ role: "dev" }] });
  const second = new Registry(file);
  assert.deepEqual(second.floors, first.floors);

  const list = [{ id: "keep", name: "Keep", team: [] }, { id: "bad", name: "Bad", team: [{ role: "lead" }] }];
  assert.equal(second.replace(list), true);
  assert.deepEqual(second.floors.map((floor) => floor.id), ["keep"]);
  assert.equal(second.replace(list), false);
});

test("the shipped floors.json loads whole, one floor per business", () => {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "floors.json"), "utf8"));
  const registry = new Registry("", seed);
  assert.deepEqual(registry.floors.map((floor) => floor.id), seed.map((floor) => floor.id));
  assert.deepEqual(registry.floors.map((floor) => floor.team.length), seed.map((floor) => floor.team.length));
  const businesses = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "businesses.json"), "utf8"));
  // A folder given relative to this repo, such as the example team's own, has no floor until somebody adds it.
  for (const [name, folder] of Object.entries(businesses).filter(([, folder]) => path.isAbsolute(folder))) {
    assert.ok(registry.floors.some((floor) => floor.folders.includes(folder)), `${name} has no floor in ${folder}`);
  }
});

// ---------------------------------------------------------------------------
// MCP: the seven tools and the JSON-RPC envelope

const noFloors = () => ({ floors: [] });

test("initialize keeps the client's protocol version when it knows it, and gives its newest otherwise", () => {
  const mcp = createMcp({ registry: new Registry(), state: noFloors });
  const known = mcp.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
  assert.equal(known.result.protocolVersion, "2025-03-26");
  const unknown = mcp.handle({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  assert.equal(unknown.result.protocolVersion, "2025-11-25");
});

test("a notification gets nothing back, and a bad envelope or method is an error", () => {
  const mcp = createMcp({ registry: new Registry(), state: noFloors });
  assert.equal(mcp.handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(mcp.handle({ jsonrpc: "2.0", id: 1, method: "no/such/method" }).error.code, -32601);
  assert.equal(mcp.handle({ id: 2, method: "ping" }).error.code, -32600);
});

test("tools/list has exactly the seven tools, each with an object schema", () => {
  const mcp = createMcp({ registry: new Registry(), state: noFloors });
  const { tools } = mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result;
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ["add_project", "list_projects", "post_note", "project_status", "remove_project", "team_files", "update_project"]);
  for (const tool of tools) assert.equal(tool.inputSchema.type, "object", tool.name);
});

test("add_project builds the floor and returns a role file for each role", () => {
  const registry = new Registry();
  const mcp = createMcp({ registry, state: noFloors });
  const reply = mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {
    name: "add_project", arguments: { name: "Coffee", folder: "C:/x/Coffee", team: [{ role: "developer" }, { role: "qa", model: "opus" }] },
  } });
  assert.equal(registry.floors.length, 1);
  const text = reply.result.content[0].text;
  assert.match(text, /\.claude\/agents\/bodian-developer\.md/);
  assert.match(text, /\.claude\/agents\/bodian-qa\.md/);

  const again = mcp.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "add_project", arguments: { name: "Coffee", folder: "C:/x/Coffee", team: [] } } });
  assert.equal(again.result.isError, true);
  assert.equal(again.error, undefined);
  assert.match(again.result.content[0].text, /already a floor/);
});

test("project_status shows a task in hand, its role and model, and the notes", () => {
  const registry = new Registry();
  registry.add({ name: "Coffee", folder: "C:/x/Coffee", team: [{ role: "developer" }] });
  registry.note("coffee", "Waiting on the till", "Lead");
  const state = () => ({ floors: [{ id: "coffee", state: {
    lead: { status: "working", doing: null },
    tasks: [{ id: "t1", status: "working", role: "developer", title: "Fix the till", model: { family: "deepseek", name: "DeepSeek V4.1 Flash" }, doing: null, activity: [] }],
    counts: { active: 1, done: 0, problems: 0 },
    lastEventAt: Date.now(),
  } }] });
  const mcp = createMcp({ registry, state, address: "127.0.0.1:4777" });
  const text = mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "project_status", arguments: { project: "coffee" } } }).result.content[0].text;
  assert.match(text, /Fix the till/);
  assert.match(text, /developer/);
  assert.match(text, /DeepSeek V4\.1 Flash/);
  assert.match(text, /Waiting on the till/);
  assert.match(text, /127\.0\.0\.1:4777/);
});

test("the tools take a department for a role, keep it, and say it in the lists", () => {
  const registry = new Registry();
  const mcp = createMcp({ registry, state: noFloors });
  const call = (name, args) => mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result;
  const { tools } = mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result;
  for (const name of ["add_project", "update_project"]) {
    const tool = tools.find((t) => t.name === name);
    assert.match(tool.description, /department/, name);
    const items = tool.inputSchema.properties.team.items.properties;
    assert.equal(items.dept.type, "string", name);
    assert.match(items.dept.description, /department/);
  }
  assert.equal(tools.find((t) => t.name === "add_project").inputSchema.properties.team.maxItems, 18);

  const team = Array.from({ length: 18 }, (_, i) => ({ role: `role-${i}`, dept: `Dept ${i % 6}` }));
  assert.equal(call("add_project", { name: "Studio", folder: "C:/x/Studio", team }).isError, undefined);
  assert.equal(registry.find("studio").team[7].dept, "Dept 1");
  assert.equal(call("add_project", { name: "Too big", folder: "C:/x/Big", team: [...team, { role: "extra" }] }).isError, true);
  assert.match(call("list_projects", {}).content[0].text, /role-0 \(Dept 0, deepseek\)/);
  assert.match(call("project_status", { project: "studio" }).content[0].text, /role-1 \(Dept 1, deepseek\)/);

  const changed = call("update_project", { project: "studio", team: [{ role: "qa", dept: "Quality", model: "opus" }, { role: "dev" }] });
  assert.match(changed.content[0].text, /qa \(Quality, opus\), dev \(deepseek\)/);
  assert.equal(registry.find("studio").team[0].dept, "Quality");
});

test("a batch gets an array of answers", () => {
  const mcp = createMcp({ registry: new Registry(), state: noFloors });
  const replies = mcp.handle([
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "ping" },
  ]);
  assert.ok(Array.isArray(replies));
  assert.deepEqual(replies.map((reply) => reply.id), [1, 2]);
});

// ---------------------------------------------------------------------------
// The server: /mcp, reports, state and the checks that guard them

const picture = (title) => ({
  lead: { status: "working", model: { family: "opus", name: "Opus 5.5" }, activity: [] },
  tasks: [{ id: "t1", status: "working", role: "developer", title, model: { family: "deepseek", name: "DeepSeek V4.1 Flash" }, activity: [] }],
  counts: { active: 1, done: 0, problems: 0 },
  lastEventAt: Date.now(),
});

function shopRegistry(t) {
  const dir = temporary(t, "hub-server-");
  const registry = new Registry();
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [] });
  return { dir, registry };
}

test("/mcp needs the token, takes POST only, and lists the tools when allowed", async (t) => {
  const { dir, registry } = shopRegistry(t);
  const server = await serving(t, { registry, token: TOKEN, runs: path.join(dir, "runs"), locate: () => [] });
  const { port } = server.address();
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal((await ask(port, "/mcp", { method: "POST", body })).code, 401);
  assert.equal((await ask(port, "/mcp", { method: "POST", headers: { Authorization: "Bearer wrong-token" }, body })).code, 401);
  assert.equal((await ask(port, "/mcp", { method: "GET", headers: AUTH })).code, 405);
  const ok = await ask(port, "/mcp", { method: "POST", headers: { ...AUTH, "Content-Type": "application/json" }, body });
  assert.equal(ok.code, 200);
  assert.equal(JSON.parse(ok.body).result.tools.length, 7);
});

test("a report is taken for a known floor with the right shape, and shown as live", async (t) => {
  const { dir, registry } = shopRegistry(t);
  const server = await serving(t, { registry, token: TOKEN, runs: path.join(dir, "runs"), locate: () => [] });
  const { port } = server.address();
  const put = (body, headers = {}) => ask(port, "/api/report", { method: "PUT", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

  assert.equal((await put({ machine: "pc", floors: { shop: picture("Build the till") } })).code, 401);
  const good = await put({ machine: "pc", floors: { shop: picture("Build the till") } }, AUTH);
  assert.equal(good.code, 200);
  assert.deepEqual(JSON.parse(good.body), { taken: 1 });

  const state = JSON.parse((await ask(port, "/api/state")).body);
  const floor = state.floors.find((entry) => entry.id === "shop");
  assert.equal(floor.offline, false);
  assert.equal(floor.state.tasks[0].title, "Build the till");

  assert.deepEqual(JSON.parse((await put({ machine: "pc", floors: { nope: picture("Nowhere") } }, AUTH)).body), { taken: 0 });
  assert.deepEqual(JSON.parse((await put({ machine: "pc", floors: { shop: { lead: {} } } }, AUTH)).body), { taken: 0 });
  const after = JSON.parse((await ask(port, "/api/state")).body).floors.find((entry) => entry.id === "shop");
  assert.equal(after.state.tasks[0].title, "Build the till");
});

test("/api/state hides folder paths, and /api/registry needs the token to show them", async (t) => {
  const dir = temporary(t, "hub-folders-");
  const registry = new Registry();
  registry.add({ name: "Quiet", folder: "C:/x/Unlisted-Place-9f3", team: [] });
  const server = await serving(t, { registry, token: TOKEN, runs: path.join(dir, "runs"), locate: () => [] });
  const { port } = server.address();

  const state = await ask(port, "/api/state");
  assert.equal(state.code, 200);
  assert.ok(!state.body.includes("Unlisted-Place-9f3"), state.body);
  assert.equal(Object.hasOwn(JSON.parse(state.body).floors[0], "folders"), false);

  assert.equal((await ask(port, "/api/registry")).code, 401);
  const shown = await ask(port, "/api/registry", { headers: AUTH });
  assert.equal(shown.code, 200);
  assert.match(shown.body, /Unlisted-Place-9f3/);
});

test("a foreign Host or Origin is refused", async (t) => {
  const { dir, registry } = shopRegistry(t);
  const server = await serving(t, { registry, token: TOKEN, runs: path.join(dir, "runs"), locate: () => [] });
  const { port } = server.address();
  assert.equal((await ask(port, "/api/state", { headers: { Host: "evil.example" } })).code, 403);
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const origin = await ask(port, "/mcp", { method: "POST", headers: { ...AUTH, "Content-Type": "application/json", Origin: "http://evil.example" }, body });
  assert.equal(origin.code, 403);
});

test("a body that is not JSON is a 400, and one over 4 MB is a 413", async (t) => {
  const { dir, registry } = shopRegistry(t);
  const server = await serving(t, { registry, token: TOKEN, runs: path.join(dir, "runs"), locate: () => [] });
  const { port } = server.address();
  const headers = { ...AUTH, "Content-Type": "application/json" };
  assert.equal((await ask(port, "/mcp", { method: "POST", headers, body: "not json" })).code, 400);
  const big = Buffer.alloc(4 * 1024 * 1024 + 1024, 0x78);
  assert.equal((await ask(port, "/mcp", { method: "POST", headers, body: big })).code, 413);
});

test("a PC office pulls the hub's floors, reports a task there, and passes the page's changes on with the token typed", async (t) => {
  const dir = temporary(t, "hub-pc-");
  const transcripts = path.join(dir, "transcripts");
  fs.mkdirSync(transcripts);
  const line = JSON.stringify({
    type: "assistant", timestamp: new Date().toISOString(),
    message: { model: "claude-opus-5-5", stop_reason: "tool_use", content: [use("toolu_a1", "Agent", { description: "Check the refund", subagent_type: "bodian-qa", prompt: "PROMPT-BODY" })] },
  });
  fs.writeFileSync(path.join(transcripts, "s1.jsonl"), `${line}\n`);

  const hubRegistry = new Registry();
  hubRegistry.add({ name: "Shop", folder: "C:/x/Shop", team: [] });
  const hub = await serving(t, { registry: hubRegistry, token: TOKEN, runs: path.join(dir, "hub-runs"), locate: () => [] });
  const hubPort = hub.address().port;

  const pc = await serving(t, {
    registry: new Registry(), token: TOKEN, hub: `http://127.0.0.1:${hubPort}`,
    runs: path.join(dir, "runs"), locate: () => [transcripts], pollMs: 50,
  });
  const pcPort = pc.address().port;

  // The PC's own token is never used for the page: without one, or with a wrong one, nothing reaches the hub's list.
  const rename = (name) => JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "update_project", arguments: { project: "shop", name } } });
  const json = { "Content-Type": "application/json" };
  assert.equal((await ask(pcPort, "/mcp", { method: "POST", headers: json, body: rename("Nobody") })).code, 401);
  assert.equal((await ask(pcPort, "/mcp", { method: "POST", headers: { ...json, Authorization: "Bearer wrong-token" }, body: rename("Wrong") })).code, 401);
  assert.equal((await ask(pcPort, "/mcp", { method: "POST", headers: { ...json, Authorization: "Bearer a b" }, body: rename("Odd") })).code, 401);
  assert.equal((await ask(pcPort, "/mcp", { headers: AUTH })).code, 405);
  assert.equal(hubRegistry.find("shop").name, "Shop");
  const passed = await ask(pcPort, "/mcp", { method: "POST", headers: { ...json, ...AUTH }, body: rename("Shop Two") });
  assert.equal(passed.code, 200);
  // However the word is written, as the hub itself takes it.
  assert.equal((await ask(pcPort, "/mcp", { method: "POST", headers: { ...json, Authorization: `bearer  ${TOKEN}` }, body: rename("Shop Two") })).code, 200);
  assert.match(JSON.parse(passed.body).result.content[0].text, /Changed Shop Two/);
  assert.equal(hubRegistry.find("shop").name, "Shop Two");

  const deadline = Date.now() + 5000;
  let shown = null;
  while (Date.now() < deadline) {
    const state = JSON.parse((await ask(hubPort, "/api/state")).body);
    const floor = state.floors.find((entry) => entry.id === "shop");
    const task = floor?.state?.tasks?.find((entry) => entry.title === "Check the refund");
    if (task && floor.offline === false) { shown = task; break; }
    await sleep(50);
  }
  assert.ok(shown, "the hub never showed the task the PC reported");
  assert.equal(shown.role, "qa");
});

test("a DeepSeek run shows only on the floor whose folder it names", async (t) => {
  const dir = temporary(t, "hub-runs-");
  const runs = path.join(dir, "runs");
  fs.mkdirSync(runs);
  const logRun = (id, folder, title) => fs.writeFileSync(path.join(runs, `${id}.ndjson`), `${JSON.stringify({
    type: "start", at: Date.now(), role: "developer", title, model: "deepseek-flash", pid: process.pid, timeoutMs: MIN, folder,
  })}\n`);
  logRun("r1", "shop", "Shop run");
  logRun("r2", "nowhere", "Nowhere run");

  const registry = new Registry();
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [] });
  // The floor's folder is on this PC, with no Claude Code session in it yet.
  const server = await serving(t, { registry, runs, locate: () => [path.join(dir, "no-sessions")] });
  const { port } = server.address();
  const state = JSON.parse((await ask(port, "/api/state")).body);
  const floor = state.floors.find((entry) => entry.id === "shop");
  assert.deepEqual(floor.state.tasks.map((task) => task.title), ["Shop run"]);
  assert.ok(!JSON.stringify(state).includes("Nowhere run"));
});

test("every team gets a desk for each role, QA behind the glass, and every floor a look", async () => {
  const { THEMES, seatsOf, themeOf } = await import("./public/floors.js");
  const floors = JSON.parse(fs.readFileSync(path.join(__dirname, "floors.json"), "utf8"));
  const nine = Array.from({ length: 9 }, (_, i) => ({ role: `role-${i}` }));
  for (const { id, team } of [...floors, { id: "full", team: nine }, { id: "empty", team: [] }]) {
    const seats = seatsOf(team);
    assert.deepEqual(Object.keys(seats).sort(), ["lead", "visitor-0", "visitor-1", ...team.map((m) => m.role)].sort(), id);
    assert.equal(new Set(Object.values(seats).map(String)).size, team.length + 3, `${id}: two people at one desk`);
    if (seats.qa && !team.some((m) => m.dept)) assert.deepEqual(seats.qa, [4.5, -2.75]);
  }
  for (const floor of [...floors, { id: "new-shop", theme: "" }, { id: "x", theme: "no-such-theme" }]) assert.ok(Object.hasOwn(THEMES, themeOf(floor)), floor.id);
  assert.equal(themeOf(floors[0]), "hub");
});

test("a floor without departments is laid out as it always was", async () => {
  const { layoutOf } = await import("./public/floors.js");
  const layout = layoutOf([{ role: "developer" }, { role: "qa" }, { role: "ui" }]);
  assert.deepEqual([layout.room, layout.depts, layout.door, layout.aisle], [{ w: 14, d: 10 }, [], [-6.7, 2], 2]);
  assert.deepEqual(layout.seats, { lead: [-4.4, -2.75], developer: [-1.55, -2.75], qa: [4.5, -2.75], ui: [1.05, -2.75], "visitor-0": [2.15, 3.75], "visitor-1": [5.15, 3.75] });
});

test("the roles a game studio is likely to add have a look of their own", () => {
  // people.js needs the browser's copy of three.js, so the test reads its text.
  const text = fs.readFileSync(path.join(__dirname, "public", "people.js"), "utf8");
  for (const role of ["tester", "sound", "designer", "writer", "art-director", "vfx", "level", "ai", "release", "marketing", "netcode", "data"]) {
    const key = /^[a-z]+$/.test(role) ? role : `"${role}"`;
    assert.match(text, new RegExp(`^  ${key}: \{ name: "[^"]+", job: "[^"]+", shirt: 0x`, "m"), `${role} has no entry in ROLES`);
    assert.ok(text.includes(`role === "${role}"`), `${role} has no outfit`);
  }
});

// Desks, areas and the room, as boxes. A desk with its chair and the label's room in front is 1.7 wide and 1.6 deep.
const box = ([x, z], w = 1.7, d = 1.6) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const area = ({ x, z, w, d }) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const apart = (a, b) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0;
const within = (a, b, slack = 0) => a.x0 >= b.x0 + slack && a.x1 <= b.x1 - slack && a.z0 >= b.z0 + slack && a.z1 <= b.z1 - slack;

test("a floor with departments gives each its own area, with every desk inside it and inside the room", async () => {
  const { layoutOf, TONES } = await import("./public/floors.js");
  let n = 0;
  const shape = (sizes, names) => sizes.flatMap((count, i) => Array.from({ length: count }, () => ({ role: `role-${n++}`, dept: names?.[i] ?? `Dept ${i}` })));
  const cases = {
    "one department of one": shape([1]), "two small": shape([1, 2]), "three": shape([2, 3, 4]), "five desks in one": shape([5]),
    "six of three, 18 roles": shape([3, 3, 3, 3, 3, 3]), "six uneven, 18 roles": shape([5, 4, 3, 2, 2, 2]), "one big department of 18": shape([18]),
    "six of one": shape([1, 1, 1, 1, 1, 1]), "four of five": shape([5, 5, 4, 4]), "spelled two ways": shape([2, 2], ["Art", " art"]),
    "a role with none": [...shape([2, 2]), { role: "loose" }],
    "QA with no department joins Quality": [...shape([2, 2], ["Code", "Quality"]), { role: "qa" }, { role: "tester", dept: "Quality" }],
  };
  for (const [name, team] of Object.entries(cases)) {
    const layout = layoutOf(team);
    const room = area({ x: 0, z: 0, ...layout.room });
    const seats = layout.seats;
    assert.deepEqual(Object.keys(seats).sort(), ["lead", "visitor-0", "visitor-1", ...team.map((m) => m.role)].sort(), name);
    // Each role is in exactly one area, and its desk is inside that area.
    const placed = layout.depts.flatMap((dept) => dept.roles.map((role) => [role, dept]));
    assert.deepEqual(placed.map(([role]) => role).sort(), team.map((m) => m.role).sort(), `${name}: a role in no area or in two`);
    for (const [role, dept] of placed) assert.ok(within(box(seats[role]), area(dept), 0.1), `${name}: ${role} outside ${dept.name}`);
    assert.ok(within(box(seats.lead, 2.2), area(layout.lead), 0.1), `${name}: the Lead outside its place`);
    for (const key of ["visitor-0", "visitor-1"]) assert.ok(within(box(seats[key]), area(layout.visitors), 0.1), `${name}: ${key} outside the visitors' area`);
    // Nothing overlaps: desks with desks, areas with areas, and all of it inside the room.
    const boxes = Object.entries(seats).map(([key, at]) => [key, box(at, key === "lead" ? 2.2 : 1.7)]);
    for (const [key, b] of boxes) assert.ok(within(b, room), `${name}: ${key} outside the room`);
    boxes.forEach(([a, boxA], i) => boxes.slice(i + 1).forEach(([b, boxB]) => assert.ok(apart(boxA, boxB), `${name}: ${a} and ${b} overlap`)));
    const zones = [...layout.depts, layout.lead, layout.visitors].map(area);
    for (const zone of zones) assert.ok(within(zone, room), `${name}: an area outside the room`);
    zones.forEach((a, i) => zones.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `${name}: two areas overlap`)));
    // The door is in the left wall, and the aisle to the visitors is clear of every area.
    assert.equal(layout.door[0], -layout.room.w / 2 + 0.3, name);
    for (const zone of zones) assert.ok(layout.aisle <= zone.z0 || layout.aisle >= zone.z1, `${name}: the aisle runs through an area`);
    assert.ok(layout.room.w >= 14 && layout.room.d >= 10, name);
    assert.ok(layout.depts.every((d) => TONES[d.tone] !== undefined), name);
  }
  // 18 roles in six departments fit in a room that is neither huge nor a long strip.
  const studio = layoutOf(cases["six of three, 18 roles"]);
  assert.ok(studio.room.w + studio.room.d <= 44 && studio.room.w / studio.room.d < 2.2, JSON.stringify(studio.room));
  // Spelled two ways is one department; QA with none joins Quality, in its corner; a role with none is on the Team.
  assert.deepEqual(layoutOf(cases["spelled two ways"]).depts.map((d) => d.name), ["Art"]);
  const quality = layoutOf(cases["QA with no department joins Quality"]).depts.find((d) => d.name === "Quality");
  assert.equal(quality.roles[0], "qa");
  assert.equal(quality.roles.length, 4);
  assert.equal(layoutOf(cases["a role with none"]).depts.at(-1).name, "Team");
  // The same team is always laid out the same way.
  assert.deepEqual(layoutOf(cases["six uneven, 18 roles"]), layoutOf(cases["six uneven, 18 roles"]));
});

test("the builder's looks, pinned spots and the Lead's look are checked, kept and read back", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hub-look-")), "floors.json");
  const registry = new Registry(file);
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "ui" }, { role: "qa", model: "opus" }] });
  const look = { shirt: "#2F6FDE", hair: "#3a2a20", wear: ["own", "antennae", "own"] };
  registry.update("shop", { team: [{ role: "ui", look }, { role: "qa", model: "opus" }], lead: { look: { skin: "#e8b48c", wear: [] } }, decor: [{ prop: "sofa", at: [1.234, -2.5] }] });
  const floor = registry.find("shop");
  assert.deepEqual(floor.team[0].look, { shirt: "#2f6fde", hair: "#3a2a20", wear: ["own", "antennae"] });
  assert.equal(floor.team[1].look, undefined);
  assert.deepEqual(floor.lead, { look: { skin: "#e8b48c", wear: [] } });
  assert.deepEqual(floor.decor, [{ prop: "sofa", at: [1.23, -2.5] }]);
  const again = new Registry(file).find("shop");
  assert.deepEqual([again.team, again.lead, again.decor], [floor.team, floor.lead, floor.decor]);
  // Mistakes are refused, with what would do instead, and change nothing.
  for (const [changes, why] of [
    [{ team: [{ role: "ui", look: { shirt: "blue" } }] }, /colour such as/],
    [{ team: [{ role: "ui", look: { wear: ["crown"] } }] }, /no piece called "crown"/],
    [{ team: [{ role: "ui", look: { wear: ["own", "vest", "badge", "towel", "apron"] } }] }, /up to 4/],
    [{ team: [{ role: "ui", look: "pretty" }] }, /look must be an object/],
    [{ lead: { look: { hair: "#12345" } } }, /colour such as/],
    [{ lead: "boss" }, /lead must be an object/],
    [{ decor: [{ prop: "sofa", at: [1] }] }, /at must be \[x, z\]/],
    [{ decor: [{ prop: "sofa", at: [1, 1e9] }] }, /at must be/],
    [{ decor: [{ prop: "sofa", at: ["1", "2"] }] }, /at must be/],
  ]) assert.throws(() => registry.update("shop", changes), (e) => e instanceof Refused && why.test(e.message), JSON.stringify(changes));
  assert.deepEqual(registry.find("shop").team[0].look, floor.team[0].look);
  // {} takes the Lead back to the usual look.
  registry.update("shop", { lead: {} });
  assert.equal(registry.find("shop").lead, undefined);
  // What a newer version wrote, and this one does not take, costs only that part, never the floor.
  const odd = new Registry("", [{ id: "odd", name: "Odd", folders: [], team: [{ role: "ui", look: { shirt: "red", wear: ["cape"] } }], lead: { look: 5 }, decor: [{ prop: "sofa", at: "here" }] }]);
  assert.deepEqual(odd.find("odd").team, [{ role: "ui", name: "Ui", job: "", model: "deepseek" }]);
  assert.equal(odd.find("odd").lead, undefined);
  assert.deepEqual(odd.find("odd").decor, [{ prop: "sofa" }]);
});

test("the tools take the builder's nested fields, and still refuse lists where a text belongs", () => {
  const registry = new Registry();
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "ui" }] });
  const mcp = createMcp({ registry, state: () => ({ floors: [] }) });
  const call = (args) => mcp.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "update_project", arguments: { project: "shop", ...args } } }).result;
  assert.equal(call({ team: [{ role: "ui", look: { shirt: "#123456", wear: ["vest"] } }], decor: [{ prop: "cat", at: [0, 1] }], lead: { look: { wear: ["own"] } } }).isError, undefined);
  assert.deepEqual(registry.find("shop").team[0].look, { shirt: "#123456", wear: ["vest"] });
  for (const args of [{ team: [{ role: "ui", job: ["a"] }] }, { decor: [{ prop: "cat", near: { x: 1 } }] }, { lead: { name: ["x"] } }, { team: [{ role: "ui", look: { shirt: ["#123456"] } }] }]) {
    const result = call(args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.match(result.content[0].text, /must be text/);
  }
  assert.match(call({ team: [{ role: "ui", look: { wear: ["x".repeat(1001)] } }] }).content[0].text, /1000 characters at most/);
  assert.match(call({ decor: [{ prop: "cat", at: Array(20000).fill(1) }] }).content[0].text, /whole call/);
});

test("odd looks are refused cleanly, and one bad floor in a list never costs the others", () => {
  const registry = new Registry();
  registry.add({ name: "Shop", folder: "C:/x/Shop", team: [{ role: "ui" }] });
  registry.update("shop", { lead: { look: { shirt: "#111111" } } });
  for (const [changes, why] of [
    [{ lead: { look: { wear: [{ toString: 1 }] } } }, /no piece called "an object"/],
    [{ lead: { look: { wear: [Object.create(null)] } } }, /no piece called/],
    [{ lead: { hat: "#ff0000" } }, /lead must be an object/],
    [{ lead: { look: { hat: "#ff0000" } } }, /a look has only shirt, hair, skin, wear, not "hat"/],
    [{ team: [{ role: "ui", look: { constructor: "#ff0000" } }] }, /not "constructor"/],
  ]) assert.throws(() => registry.update("shop", changes), (e) => e instanceof Refused && why.test(e.message), JSON.stringify(changes));
  assert.deepEqual(registry.find("shop").lead, { look: { shirt: "#111111" } });
  const list = new Registry("", [
    { id: "bad", name: { toString: 1 }, folders: [] },
    { id: "odd", name: "Odd", folders: [], lead: { look: { wear: [{ toString: 1 }], hat: 1 } }, team: [{ role: "ui", look: { wear: [Object.create(null)] } }] },
    { id: "fine", name: "Fine", folders: [] },
  ]);
  assert.deepEqual(list.floors.map((f) => f.id), ["odd", "fine"]);
  assert.equal(list.find("odd").lead, undefined);
});
