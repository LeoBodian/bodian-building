"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { snapshot } = require("./review_snapshot");

test("a snapshot holds the uncommitted work and the new files named, and changes nothing in the folder", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "team-snapshot-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
  const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  git("init", "-q");
  git("config", "user.name", "t");
  git("config", "user.email", "t@t");
  put("app.js", "one\n");
  put("gone.js", "x\n");
  git("add", ".");
  git("commit", "-qm", "x");
  put("app.js", "two\n");
  fs.rmSync(path.join(dir, "gone.js"));
  put("new.js", "new\n");
  put(".env", "SECRET=1\n");
  put("staged.js", "staged\n");
  git("add", "staged.js");
  const before = [git("rev-parse", "HEAD"), git("status", "--porcelain"), git("branch", "--list")];

  const id = snapshot(dir, ["new.js"]);
  assert.equal(git("show", `${id}:app.js`), "two");
  assert.equal(git("show", `${id}:new.js`), "new");
  assert.equal(git("rev-parse", `${id}^`), before[0]);
  assert.equal(git("ls-tree", "-r", "--name-only", id), "app.js\nnew.js"); // gone.js deleted; .env and staged.js not named
  assert.deepEqual([git("rev-parse", "HEAD"), git("status", "--porcelain"), git("branch", "--list")], before);
  assert.throws(() => snapshot(dir, ["no-such-file.js"]));
});
