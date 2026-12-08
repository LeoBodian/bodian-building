"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { PROVIDERS, bodyOf, chooseProvider, endpointOf, hide } = require("./reviewer");

const REVIEWER = path.join(__dirname, "reviewer.js");

test("the provider is the flag, then REVIEWER_PROVIDER, then the first with a key", () => {
  assert.equal(chooseProvider("openai", {}), "openai");
  assert.equal(chooseProvider(undefined, { REVIEWER_PROVIDER: "deepseek", OPENROUTER_API_KEY: "x" }), "deepseek");
  assert.equal(chooseProvider(undefined, { OPENAI_API_KEY: "x", DEEPSEEK_API_KEY: "y" }), "openai");
  assert.equal(chooseProvider(undefined, { OPENROUTER_API_KEY: "x", OPENAI_API_KEY: "y" }), "openrouter");
  assert.equal(chooseProvider(undefined, {}), "openrouter");
  assert.throws(() => chooseProvider("nope", {}), /unknown provider/);
  assert.throws(() => chooseProvider("__proto__", {}), /unknown provider/);
});

test("each provider has its own endpoint and key variable, and custom is checked", () => {
  assert.equal(endpointOf("openrouter", {}), "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(endpointOf("openai", {}), "https://api.openai.com/v1/chat/completions");
  assert.equal(endpointOf("deepseek", {}), "https://api.deepseek.com/chat/completions");
  assert.equal(endpointOf("custom", { REVIEWER_BASE_URL: "https://llm.example.com/v1/" }), "https://llm.example.com/v1/chat/completions");
  assert.equal(endpointOf("custom", { REVIEWER_BASE_URL: "http://localhost:8080/v1" }), "http://localhost:8080/v1/chat/completions");
  assert.equal(endpointOf("custom", { REVIEWER_BASE_URL: "http://[::1]:8080/v1" }), "http://[::1]:8080/v1/chat/completions");
  assert.throws(() => endpointOf("custom", { REVIEWER_BASE_URL: "http://llm.example.com/v1" }), /https/);
  assert.throws(() => endpointOf("custom", {}), /REVIEWER_BASE_URL/);
  assert.deepEqual(Object.values(PROVIDERS).map((p) => p.key), ["OPENROUTER_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", "REVIEWER_API_KEY"]);
});

test("only OpenRouter is sent its extra fields", () => {
  const messages = [{ role: "user", content: "x" }];
  assert.deepEqual(bodyOf("openrouter", "m", messages, null).usage, { include: true });
  for (const provider of ["openai", "deepseek", "custom"]) {
    const body = bodyOf(provider, "m", messages, [1]);
    assert.equal(body.usage, undefined);
    assert.equal(body.reasoning, undefined);
    assert.equal(body.provider, undefined);
    assert.deepEqual(body.tools, [1]);
  }
  assert.equal(bodyOf("openai", "m", messages, null).max_completion_tokens, 16000);
  assert.equal(bodyOf("deepseek", "m", messages, null).max_tokens, 16000);
});

test("hide never touches text when there is no key", () => {
  assert.equal(hide("abc", ""), "abc");
  assert.equal(hide("a sk-secret b", "sk-secret"), "a [key] b");
});

test("usage is printed, without a network call, when there is nothing to review or --help is given", () => {
  const out = execFileSync("node", [REVIEWER, "--help"], { encoding: "utf8", env: { PATH: process.env.PATH } });
  assert.match(out, /^usage: node reviewer\.js/);
  const none = require("node:child_process").spawnSync("node", [REVIEWER], { encoding: "utf8", env: { PATH: process.env.PATH } }).stdout;
  assert.match(none, /^usage:/);
});

// A made-up endpoint in the test, and a real run of the script against it in a throwaway repo.
async function review(t, answer, extra = {}, location) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "team-reviewer-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  fs.writeFileSync(path.join(dir, "a.txt"), "one\n");
  git("add", "a.txt"); git("commit", "-qm", "a");
  git("checkout", "-qb", "work");
  fs.writeFileSync(path.join(dir, "a.txt"), "two\n");
  git("commit", "-qam", "b");
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => { seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) }); const [status, data] = answer; res.writeHead(status, { "Content-Type": "application/json", ...(location ? { Location: location } : {}) }); res.end(JSON.stringify(data)); });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const env = {
    PATH: process.env.PATH, AGENT_OFFICE_RUNS: path.join(dir, "runs"), REVIEWER_API_KEY: "sk-test-secret-123",
    REVIEWER_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, ...extra,
  };
  const child = spawn("node", [REVIEWER, "main", "work", "--provider", "custom", "--model", "any/model"], { cwd: dir, env });
  let out = ""; let err = "";
  child.stdout.on("data", (c) => { out += c; }); child.stderr.on("data", (c) => { err += c; });
  const code = await new Promise((done) => child.on("close", done));
  const logs = fs.readdirSync(path.join(dir, "runs")).map((f) => fs.readFileSync(path.join(dir, "runs", f), "utf8")).join("");
  return { out, err, code, seen, logs };
}

test("a custom provider gets the key as a bearer token, prints tokens not a cost, and never prints the key", async (t) => {
  const reply = { model: "any/model", choices: [{ message: { content: "Report. Your key sk-test-secret-123 was echoed." }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
  const { out, err, code, seen, logs } = await review(t, [200, reply]);
  assert.equal(code, 0, err);
  assert.equal(seen[0].url, "/v1/chat/completions");
  assert.equal(seen[0].auth, "Bearer sk-test-secret-123");
  assert.equal(seen[0].body.usage, undefined);
  assert.match(out, /tokens in 10, out 5\s*$/);
  assert.doesNotMatch(out, /cost/);
  for (const text of [out, err, logs]) assert.doesNotMatch(text, /sk-test-secret-123/);
});

test("an error that echoes the key does not print it", async (t) => {
  const { out, err, code, logs } = await review(t, [400, { error: { message: "bad key sk-test-secret-123" } }]);
  assert.equal(code, 1);
  assert.match(err, /\[key\]/);
  for (const text of [out, err, logs]) assert.doesNotMatch(text, /sk-test-secret-123/);
});

test("a redirect is not followed, so the diff is not sent to another host", async (t) => {
  let elsewhere = 0;
  const other = http.createServer((req, res) => { elsewhere += 1; res.end("{}"); });
  await new Promise((done) => other.listen(0, "127.0.0.1", done));
  t.after(() => other.close());
  const { err, code } = await review(t, [307, {}], { }, `http://127.0.0.1:${other.address().port}/stolen`);
  assert.equal(code, 1);
  assert.equal(elsewhere, 0);
  assert.doesNotMatch(err, /sk-test-secret-123/);
});

test("a key split by the cut-off length is still hidden in an error", async (t) => {
  const message = `${"x".repeat(290)}sk-test-secret-123 tail`;
  const { err } = await review(t, [400, { error: { message } }]);
  assert.doesNotMatch(err, /sk-test|secret-123/);
});

test("a cost is printed when the provider returns one", async (t) => {
  const reply = { choices: [{ message: { content: "ok" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0.0123 } };
  const { out } = await review(t, [200, reply]);
  assert.match(out, /cost \$0\.012/);
});
