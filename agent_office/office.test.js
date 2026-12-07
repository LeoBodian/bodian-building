"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { Office, clip, modelInfo, target } = require("./core");
const { Registry } = require("./registry");
const { createServer } = require("./server");
const { openRunLog } = require("./run_log");

const T0 = Date.parse("2026-12-02T10:00:00Z");
const MIN = 60 * 1000;
const row = (type, at, message) => JSON.stringify({ type, timestamp: new Date(T0 + at).toISOString(), message });
const says = (at, content, stop = "tool_use", model = "claude-opus-5-5") => row("assistant", at, { model, stop_reason: stop, content });
const use = (id, name, input = {}) => ({ type: "tool_use", id, name, input });
const result = (at, id, isError) => row("user", at, { content: [{ type: "tool_result", tool_use_id: id, is_error: isError }] });
const handOff = use("toolu_a1", "Agent", { description: "Check the refund", subagent_type: "bodian-qa", prompt: "PROMPT-BODY" });
const statusAt = (office, at, alive) => office.snapshot(T0 + at, alive).tasks[0].status;

test("a hand-off is followed from the Lead's call to the finished subagent, as one task", () => {
  const office = new Office();
  office.transcriptLine("s1", "lead", says(0, [handOff]));
  let [task] = office.snapshot(T0 + 1000).tasks;
  assert.deepEqual([task.status, task.role, task.title], ["assigned", "qa", "Check the refund"]);

  office.meta("a1", { agentType: "bodian-qa", description: "Check the refund", toolUseId: "toolu_a1", model: "opus" });
  office.transcriptLine("a1", "subagent", says(2000, [use("t1", "Read", { file_path: "/x/secret-plan.md" })]));
  const { tasks, lead } = office.snapshot(T0 + 3000);
  assert.equal(tasks.length, 1);
  [task] = tasks;
  assert.deepEqual([task.status, task.doing.kind, task.model.name, task.model.confirmed], ["working", "read", "Opus 5.5", true]);
  assert.equal(lead.status, "working");

  office.transcriptLine("a1", "subagent", result(4000, "t1", false));
  office.transcriptLine("a1", "subagent", says(5000, [{ type: "text", text: "REPLY-BODY" }], "end_turn"));
  assert.equal(statusAt(office, 6000), "done");
  assert.doesNotMatch(JSON.stringify(office.snapshot(T0 + 6000)), /PROMPT-BODY|REPLY-BODY/);
});

test("a hand-off that is refused or never begins is not shown as work", () => {
  const office = new Office();
  office.transcriptLine("s1", "lead", says(0, [handOff]));
  assert.equal(statusAt(office, 2 * MIN), "unstarted");
  office.transcriptLine("s1", "lead", result(500, "toolu_a1", true));
  assert.equal(statusAt(office, 1000), "unstarted");
});

test("a silent subagent becomes no-signal, then lost, and a failure notice wins", () => {
  const office = new Office();
  office.meta("a1", { agentType: "Plan", description: "Plan it", toolUseId: "toolu_a1" });
  office.transcriptLine("a1", "subagent", says(0, [{ type: "thinking" }]));
  assert.equal(statusAt(office, 5 * MIN), "working");
  assert.equal(statusAt(office, 11 * MIN), "stalled");
  assert.equal(statusAt(office, 61 * MIN), "lost");
  const notice = "<task-notification><tool-use-id>toolu_a1</tool-use-id>\\n<status>failed</status></task-notification>";
  office.transcriptLine("s1", "lead", `{"type":"queue-operation","timestamp":"${new Date(T0 + MIN).toISOString()}","content":"${notice}"}`);
  assert.equal(statusAt(office, 2 * MIN), "failed");
});

test("a DeepSeek run is shown live, and a killed launcher is noticed", () => {
  const office = new Office();
  const log = (type, at, more) => office.runEvent("r1", JSON.stringify({ type, at: T0 + at, ...more }));
  log("start", 0, { role: "billing", title: "Check rounding", model: "deepseek-flash", pid: 42, timeoutMs: 9 * MIN, edit: false });
  log("tool", 1000, { id: "t", tool: "Grep", target: "dashboard/data" });
  const [task] = office.snapshot(T0 + 2000).tasks;
  assert.deepEqual([task.role, task.status, task.doing.kind, task.model.name], ["billing", "working", "search", "DeepSeek V4.1 Flash"]);
  assert.equal(statusAt(office, 2 * MIN), "stalled");
  assert.equal(statusAt(office, 2 * MIN, () => false), "lost");
  log("end", 3 * MIN, { status: "done", turns: 4 });
  assert.equal(statusAt(office, 4 * MIN, () => false), "done");
});

test("a run log keeps each step apart, so finished steps close, and hides secrets", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "office-log-"));
  process.env.AGENT_OFFICE_RUNS = dir;
  t.after(() => { delete process.env.AGENT_OFFICE_RUNS; fs.rmSync(dir, { recursive: true, force: true }); });
  const log = openRunLog("r1");
  const ids = ["call_00_" + "a1b2c3d4".repeat(5), "call_00_" + "e5f6a7b8".repeat(5)];
  log("start", { role: "ui", title: "use PASSWORD=hunter22", model: "deepseek-flash", pid: 1, timeoutMs: 1 });
  for (const id of ids) log("tool", { id, tool: "Read", target: "a.js" });
  for (const id of ids) log("tool_end", { id, ok: true });
  const text = fs.readFileSync(path.join(dir, "r1.ndjson"), "utf8");
  assert.ok(!text.includes("hunter22"));
  const office = new Office();
  for (const line of text.trim().split("\n")) office.runEvent("r1", line);
  assert.deepEqual(office.snapshot(Date.now()).tasks[0].activity.map((a) => a.ok), [true, true]);
});

test("the Lead's state follows the conversation", () => {
  const office = new Office();
  const lead = (at) => office.snapshot(T0 + at).lead.status;
  assert.equal(lead(0), "offline");
  office.transcriptLine("s1", "lead", row("user", 0, { content: "please fix it" }));
  assert.equal(lead(1), "thinking");
  office.transcriptLine("s1", "lead", says(10, [use("q", "AskUserQuestion")]));
  assert.equal(lead(11), "needs-owner");
  office.transcriptLine("s1", "lead", result(20, "q", false));
  office.transcriptLine("s1", "lead", says(30, [{ type: "text", text: "done" }], "end_turn"));
  assert.equal(lead(31), "idle");
  assert.equal(lead(31 * MIN), "away");
});

test("titles and targets are short and carry no secrets or command text", () => {
  for (const secret of ["sk-" + "abcdefghijklmnop1234", "123456789:" + "AAExampleExampleExampleExampleExamp", "postgres://u:pw123@db/x", "PASSWORD=hunter22", "a@b.com", "+1 555 010 0199"]) {
    const shown = clip(`see ${secret} now`, 200);
    assert.ok(!shown.includes(secret), shown);
  }
  for (const [text, shown] of [
    ["my-api_key = abc rest", "my-api_key=[redacted] rest"], ["note:password=hunter22", "note:password=[redacted]"], ["a=token:abc", "a=token=[redacted]"],
    ["keykey key: x", "keykey key=[redacted]"], ["é-secret=abc", "é-secret=[redacted]"], ["monkey business", "monkey business"],
  ]) assert.equal(clip(text, 200), shown);
  assert.equal(clip("x".repeat(20) + " y".repeat(50), 80).length, 80);
  assert.equal(target("Bash", { command: "curl -H secret", description: "Fetch a page" }), "Fetch a page");
  assert.equal(target("Bash", { command: "curl -H secret" }), "");
  assert.equal(target("Read", { file_path: "D:\\repo\\a\\b.js" }, ["d:/repo"]), "a/b.js");
  assert.equal(target("Read", { file_path: "C:\\Users\\someone\\x.txt" }, ["d:/repo"]), "x.txt");
  assert.equal(modelInfo("claude-haiku-4-5-20251001").name, "Haiku 4.5");
});

test("unknown or broken lines are skipped", () => {
  const office = new Office();
  for (const line of ["", "{", '{"type":"user"', '{"type":"assistant","timestamp":"x"}', '{"type":"user","message":null,"timestamp":"2026-12-02T10:00:00Z"}', '{"type":"new-thing"}']) {
    office.transcriptLine("s1", "lead", line);
    office.runEvent("r1", line);
  }
  assert.equal(office.snapshot(T0).tasks.length, 0);
});

test("the server is read-only, local, and picks up a line that arrives in two pieces", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "office-test-"));
  const transcripts = path.join(dir, "t");
  fs.mkdirSync(transcripts);
  const file = path.join(transcripts, "s1.jsonl");
  const line = `${says(0, [handOff]).replace(/"timestamp":"[^"]+"/, `"timestamp":"${new Date().toISOString()}"`)}\n`;
  fs.writeFileSync(file, line.slice(0, 60));
  const registry = new Registry();
  registry.add({ name: "Laundry", folder: "C:/x/Laundry", team: [] });
  const server = createServer({ registry, locate: () => [transcripts], runs: path.join(dir, "none"), pollMs: 20 });
  await new Promise((done) => { server.listen(0, "127.0.0.1", done); });
  t.after(async () => { await server.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const { port } = server.address();
  const ask = (url, options = {}) => new Promise((done, reject) => {
    http.request({ host: "127.0.0.1", port, path: url, ...options }, (res) => {
      let body = "";
      res.on("data", (d) => { body += d; }).on("end", () => done({ code: res.statusCode, body, headers: res.headers }));
    }).on("error", reject).end();
  });
  const tasks = async () => JSON.parse((await ask("/api/state")).body).floors[0].state.tasks;
  assert.equal((await tasks()).length, 0);
  fs.appendFileSync(file, line.slice(60));
  for (let i = 0; i < 100 && !(await tasks()).length; i += 1) await new Promise((done) => { setTimeout(done, 20); });
  assert.equal((await tasks())[0].title, "Check the refund");

  assert.equal((await ask("/api/state", { headers: { Host: "evil.example" } })).code, 403);
  assert.equal((await ask("/api/state", { method: "POST" })).code, 405);
  for (const url of ["/../core.js", "/server.js", "/__proto__", "/constructor"]) assert.equal((await ask(url)).code, 404, url);
  const page = await ask("/");
  assert.equal(page.code, 200);
  assert.match(page.headers["content-security-policy"], /default-src 'self'/);
  assert.equal((await ask("/vendor/three.module.js")).code, 200);
});

test("three.js is the unmodified official 0.187.0 build", () => {
  const hash = (name) => crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, "vendor", name))).digest("hex");
  assert.equal(hash("three.core.js"), "613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578");
  assert.equal(hash("three.module.js"), "104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341");
});

test("each business has its own floor, and its work never shows on another", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "office-floors-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), `${text}\n`); };
  const session = (title) => says(Date.now() - T0, [use(`toolu_${title}`, "Agent", { description: title, subagent_type: "bodian-qa" })]);
  const run = (title, more) => JSON.stringify({ type: "start", at: Date.now(), role: "developer", title, model: "deepseek-flash", pid: process.pid, timeoutMs: MIN, ...more });
  put("a/s1.jsonl", session("shop"));
  put("b/s2.jsonl", session("game"));
  put("runs/r1.ndjson", run("shop run", { folder: "Shop" }));
  put("runs/r2.ndjson", run("game run", { folder: "game" }));
  put("runs/r3.ndjson", run("old run", {}));
  const registry = new Registry();
  registry.add({ name: "Laundry", folder: "C:/x/Shop", team: [] });
  registry.add({ name: "Witches", folder: "C:/x/Game", team: [] });
  const server = createServer({
    registry, runs: path.join(dir, "runs"),
    locate: (floor) => (floor.folders.includes("C:/x/Shop") ? [path.join(dir, "a")] : [path.join(dir, "b")]),
  });
  t.after(() => server.emit("close"));
  const state = JSON.parse(server.state());
  const floor = (id) => state.floors.find((entry) => entry.id === id);
  const titles = (entry) => entry.state.tasks.map((task) => task.title).sort();
  assert.deepEqual(titles(floor("laundry")), ["shop", "shop run"]);
  assert.deepEqual(titles(floor("witches")), ["game", "game run"]);
  assert.ok(!JSON.stringify(state).includes("old run"));
});

test("a hand-off names the role it was given, and anything else is a visitor", () => {
  const office = new Office();
  const hand = (id, type) => use(id, "Agent", { description: "Do the thing", subagent_type: type });
  office.transcriptLine("s1", "lead", says(0, [hand("toolu_qa", "bodian-qa"), hand("toolu_any", "bodian-anything"), hand("toolu_gp", "general-purpose")]));
  const roles = Object.fromEntries(office.snapshot(T0 + 1000).tasks.map((task) => [task.id, task.role]));
  assert.deepEqual([roles.toolu_qa, roles.toolu_any, roles.toolu_gp], ["qa", "anything", "visitor"]);
});
