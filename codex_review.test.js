"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runTool } = require("./codex_review");

test("the reviewer's tools reach committed files and nothing else", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "team-review-"));
  const back = process.cwd();
  t.after(() => { process.chdir(back); fs.rmSync(dir, { recursive: true, force: true }); });
  process.chdir(dir);
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { encoding: "utf8" }).trim();
  git("init", "-q");
  fs.writeFileSync("app.js", "one\ntwo\nthree\n");
  git("add", "app.js");
  git("commit", "-qm", "x");
  fs.writeFileSync(".env", "SECRET=two");
  const commit = git("rev-parse", "HEAD");

  assert.match(runTool(commit, "read_file", { path: "app.js", start: 2, end: 2 }), /^2: two\n\(lines 2-2 of 4\)$/);
  assert.equal(runTool(commit, "search", { pattern: "two" }), "app.js:2:two");
  assert.equal(runTool(commit, "search", { pattern: "--open-files-in-pager=x" }), "no match");
  assert.equal(runTool(commit, "list_files", { folder: "." }).trim(), "app.js");
  for (const file of [".env", "../app.js", path.join(dir, ".env")]) assert.throws(() => runTool(commit, "read_file", { path: file }));
});
