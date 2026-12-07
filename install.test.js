"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { install } = require("./install");

test("install copies, updates and hides its files, and refuses to overwrite someone's work", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "team-install-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, "source");
  const shop = path.join(dir, "shop");
  const put = (root, file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const git = (...args) => execFileSync("git", args, { cwd: shop, encoding: "utf8" });
  const read = (file) => fs.readFileSync(path.join(shop, file), "utf8");
  fs.mkdirSync(shop);
  git("init", "-q");
  put(shop, ".git/info/exclude", "mine/\n");
  put(source, "CLAUDE.md", "one");
  put(source, ".claude/agents/a.md", "a");

  install(source, shop);
  assert.equal(git("status", "--porcelain"), "");

  put(source, "CLAUDE.md", "two");
  fs.rmSync(path.join(source, ".claude/agents/a.md"));
  install(source, shop);
  assert.equal(read("CLAUDE.md"), "two");
  assert.equal(fs.existsSync(path.join(shop, ".claude/agents/a.md")), false);
  assert.match(read(".git/info/exclude"), /^mine\/\n# bodian-building[^\n]*\n\/CLAUDE\.md\n# bodian-building: end\n$/);

  put(shop, "CLAUDE.md", "edited in the shop");
  assert.throws(() => install(source, shop), /changed over there/);
  assert.equal(read("CLAUDE.md"), "edited in the shop");

  git("add", "-f", "CLAUDE.md");
  assert.throws(() => install(source, shop), /tracked by that repo/);
});
