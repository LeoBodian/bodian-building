"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const { parse, cleanEnv, gitProblem, agyArgs, SETTINGS } = require("./antigravity_worker");

test("arguments: folder and brief are needed, the rest has defaults and is checked", () => {
  assert.deepEqual(parse(["dir", "brief.md"], {}), { folder: "dir", brief: "brief.md", model: "", effort: "", minutes: 30, resume: false });
  const full = parse(["--model", "m-1", "dir", "--effort", "high", "brief.md", "--continue", "--minutes", "5"], {});
  assert.deepEqual(full, { folder: "dir", brief: "brief.md", model: "m-1", effort: "high", minutes: 5, resume: true });
  assert.equal(parse(["dir", "b"], { AGY_MODEL: "from-env" }).model, "from-env");
  assert.equal(parse(["--model", "flag", "dir", "b"], { AGY_MODEL: "from-env" }).model, "flag");
  for (const bad of [[], ["dir"], ["a", "b", "c"], ["a", "b", "--nope"], ["a", "b", "--minutes", "0"], ["a", "b", "--effort", "wild"], ["a", "b", "--model", "x y"]]) {
    assert.ok(parse(bad, {}).error, JSON.stringify(bad));
  }
});

test("agy always runs sandboxed, and a model is only passed when chosen", () => {
  const args = agyArgs(parse(["d", "b"], {}));
  assert.deepEqual(args.slice(0, 4), ["--sandbox", "--mode", "accept-edits", "--settings"]);
  assert.ok(!args.includes("--model"));
  assert.ok(args.includes("--new-project"));
  assert.deepEqual(JSON.parse(SETTINGS), { enableTerminalSandbox: true, toolPermission: "proceed-in-sandbox" });
  const chosen = agyArgs(parse(["d", "b", "--model", "m", "--continue"], {}));
  assert.equal(chosen[chosen.indexOf("--model") + 1], "m");
  assert.ok(chosen.includes("--continue") && !chosen.includes("--new-project"));
});

test("agy gets only an allowlist of environment variables", () => {
  const env = cleanEnv({
    PATH: "p", Path: "p2", HOME: "h", USERPROFILE: "u", SystemRoot: "s", PROCESSOR_ARCHITECTURE: "x", LC_ALL: "C",
    LC_SECRET_TOKEN: "t", PROCESSOR_KEY: "k", LC_FOO: "f", PROCESSOR_X: "x",
    OPENROUTER_API_KEY: "a", DEEPSEEK_API_KEY: "b", ANTHROPIC_AUTH_TOKEN: "c", GITHUB_TOKEN: "d", BODIAN_HUB_TOKEN: "e", MY_SECRET: "f",
    DB_PASSWORD: "g", WORKER_BASE_URL: "h", DATABASE_URL: "i", REDIS_URI: "j", SENTRY_DSN: "k", GH_PAT: "l", AWS_CREDENTIALS: "m",
    BASIC_AUTH: "n", PASS: "o", PWD: "q", AWS_ACCESS_KEY_ID: "r",
  });
  assert.deepEqual(Object.keys(env).sort(), ["HOME", "LC_ALL", "PATH", "PROCESSOR_ARCHITECTURE", "Path", "SystemRoot", "USERPROFILE"]);
});

function scratch(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agy-test-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a folder inside a git work tree is refused, and a plain folder is not", (t) => {
  const plain = scratch(t);
  fs.writeFileSync(path.join(plain, "a.txt"), "x");
  assert.equal(gitProblem(plain), "");
  const repo = scratch(t);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  fs.mkdirSync(path.join(repo, "copies"));
  assert.match(gitProblem(path.join(repo, "copies")), /inside a git work tree/);
  assert.match(gitProblem(repo), /inside a git work tree/);
});

test("a link or junction inside the folder is refused, to a repository or to its .git", (t) => {
  const repo = scratch(t);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  for (const target of [repo, path.join(repo, ".git")]) {
    const dir = scratch(t);
    fs.mkdirSync(path.join(dir, "sub"));
    fs.symlinkSync(target, path.join(dir, "sub", "linked"), "junction");
    assert.match(gitProblem(dir), /link or junction/, target);
  }
  const files = scratch(t);
  fs.writeFileSync(path.join(files, "real.txt"), "x");
  try { fs.symlinkSync(path.join(files, "real.txt"), path.join(files, "alias.txt")); } catch { return; } // a file link needs a privilege on Windows
  assert.match(gitProblem(files), /link or junction/);
});

test("a bare repository inside the folder is refused", (t) => {
  const dir = scratch(t);
  execFileSync("git", ["init", "-q", "--bare", path.join(dir, "x.git")]);
  assert.match(gitProblem(dir), /git repository inside/);
  const deep = scratch(t);
  fs.mkdirSync(path.join(deep, "a", "b"), { recursive: true });
  execFileSync("git", ["init", "-q", "--bare", path.join(deep, "a", "b", "y.git")]);
  assert.match(gitProblem(deep), /git repository inside/);
});

test("a .git anywhere within three levels is refused, a deeper one is not", (t) => {
  const dir = scratch(t);
  fs.mkdirSync(path.join(dir, "a", "b", "c", "d", ".git"), { recursive: true }); // four levels down
  assert.equal(gitProblem(dir), "");
  fs.mkdirSync(path.join(dir, "x", "y", "z", ".git"), { recursive: true }); // three levels down
  assert.match(gitProblem(dir), /\.git inside/);
  const top = scratch(t);
  fs.writeFileSync(path.join(top, ".git"), "gitdir: elsewhere"); // a file, as in a worktree
  assert.match(gitProblem(top), /\.git inside/);
});

test("the script refuses such a folder before agy is started", (t) => {
  const dir = scratch(t);
  fs.mkdirSync(path.join(dir, "sub", ".git"), { recursive: true });
  const out = spawnSync("node", [path.join(__dirname, "antigravity_worker.js"), dir, __filename], { encoding: "utf8", env: { PATH: process.env.PATH, AGY_BIN: "does-not-exist" } });
  assert.equal(out.status, 2);
  assert.match(out.stderr, /\.git inside/);
});
