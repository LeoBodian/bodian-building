// Makes a private commit of the work in progress, so a reviewer can read it before anything is committed.
//
//   node <this repo>/review_snapshot.js [new-file ...]
//
// Run it from the business's folder. It prints the id of a commit that is HEAD plus every change to a tracked file,
// plus the new files named. No branch, no index and no file in the folder changes: the commit hangs loose and git
// clears it away in time. A new file is left out unless it is named, so nothing ignored or secret gets in by accident.
// Give the id to `codex_review.js HEAD <id>` or `deepseek_worker.js <role> <brief> --ref <id>`.
"use strict";
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function snapshot(folder, newFiles = []) {
  const index = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "review-index-")), "index");
  const git = (...args) => execFileSync("git", ["-c", "safe.directory=*", ...args], {
    cwd: folder, encoding: "utf8", env: { ...process.env, GIT_INDEX_FILE: index }, stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  try {
    git("read-tree", "HEAD");
    git("add", "-u");
    if (newFiles.length) git("add", "--", ...newFiles);
    return git("commit-tree", git("write-tree"), "-p", "HEAD", "-m", "Work in progress, for review only");
  } finally {
    fs.rmSync(path.dirname(index), { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { console.log(snapshot(process.cwd(), process.argv.slice(2))); } catch (error) {
    console.error(`review_snapshot: ${String(error.stderr || error.message).trim().split("\n")[0]}`);
    process.exit(1);
  }
}

module.exports = { snapshot };
