#!/usr/bin/env node
// Gives a job to Google's Gemini through Antigravity's command line (agy), on your own Google login.
//
//   node antigravity_worker.js <folder> <brief-file> [--model <name>] [--effort low|medium|high|xhigh|max] [--continue] [--minutes 30]
//
// It works in <folder> only, inside Antigravity's sandbox: its commands cannot use the internet or see the rest of the
// PC. Put in the folder exactly what the job needs (copies, never the repo itself) and take the results out yourself.
// Everything in the folder may be sent to Google. --continue goes on with the last conversation of that folder.
// Unlike the other workers it has a shell there, so it can run things headless and look at its own output.
//
// agy is found as AGY_BIN, else on the PATH, else ~/.gemini/bin/agy. The model is --model, else AGY_MODEL, else whatever
// agy uses by default (list them with `agy models`). agy has a shell, so it gets only an allowlist of environment variables:
// anything else, such as a database address or a cloud login, is not passed on. Its Google login is kept in its own
// folder under your home, which is why HOME and the profile variables are on the list.
"use strict";
const { spawnSync, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const USAGE = "usage: node antigravity_worker.js <folder> <brief-file> [--model <name>] [--effort low|medium|high|xhigh|max] [--continue] [--minutes 30]";
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
// Names (any case: Windows has Path and PATH) that a program needs to start and find its own files. Nothing else.
// Exact names only: a pattern such as LC_* would let LC_SECRET_TOKEN through.
const ALLOWED = /^(path|pathext|home|homedrive|homepath|userprofile|appdata|localappdata|temp|tmp|tmpdir|systemroot|systemdrive|comspec|windir|os|number_of_processors|processor_architecture|processor_identifier|processor_level|processor_revision|user|username|logname|shell|term|lang|lc_all|lc_ctype|lc_messages|xdg_(config|data|cache|state)_home)$/i;
// Dropped even when allowed above.
const SECRETISH = /key|token|secret|password|pass|auth/i;
const MAX_SCAN = 20000; // folders looked at when searching for a .git, so a huge tree cannot hang the check

// Returns { folder, brief, model, effort, minutes, resume } or { error }.
function parse(argv, env = process.env) {
  const args = [...argv];
  const take = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, i + 1 < args.length ? 2 : 1)[1] ?? ""; };
  const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
  const model = take("--model") ?? env.AGY_MODEL ?? "";
  const effort = take("--effort") ?? "";
  const minutes = Number(take("--minutes") ?? "30");
  const resume = flag("--continue");
  const [folder, brief] = args;
  if (args.length !== 2 || args.some((a) => a.startsWith("--"))) return { error: USAGE };
  if (!(minutes > 0 && minutes <= 240)) return { error: "--minutes must be above 0 and at most 240" };
  if (effort && !EFFORTS.includes(effort)) return { error: `--effort must be one of ${EFFORTS.join(", ")}` };
  if (model && !/^[\w][\w./:@+-]{0,99}$/.test(model)) return { error: "--model has characters a model name does not" };
  return { folder, brief, model, effort, minutes, resume };
}

// The environment agy gets: only the allowlisted names.
function cleanEnv(parent) {
  return Object.fromEntries(Object.entries(parent).filter(([name]) => ALLOWED.test(name) && !SECRETISH.test(name)));
}

// A reason to refuse the folder, or "". It must be a folder of copies: not inside a git work tree, and down to three
// levels with no .git, no repository (bare ones have HEAD, objects and refs) and no link of any kind, because a link or
// junction could point at the real project and hand it over.
function gitProblem(folder) {
  try {
    const inside = execFileSync("git", ["-c", "safe.directory=*", "-C", folder, "rev-parse", "--is-inside-work-tree"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    if (inside.trim() === "true") return "that folder is inside a git work tree: give it a folder of copies, not the project";
  } catch { /* not a repository, or git is missing: fine */ }
  let seen = 0;
  const look = (dir, depth) => {
    if (fs.existsSync(path.join(dir, ".git"))) return "there is a .git inside that folder (within three levels): give it a folder of copies, not a checkout";
    if (fs.existsSync(path.join(dir, "HEAD")) && fs.existsSync(path.join(dir, "objects")) && fs.existsSync(path.join(dir, "refs"))) return "there is a git repository inside that folder (within three levels): give it a folder of copies";
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return ""; }
    const link = entries.find((e) => e.isSymbolicLink());
    if (link) return "there is a link or junction inside that folder (within three levels): it could point at the project, so give it real copies";
    if (depth === 3) return "";
    for (const entry of entries) {
      if (!entry.isDirectory() || ++seen > MAX_SCAN) continue;
      const found = look(path.join(dir, entry.name), depth + 1);
      if (found) return found;
    }
    return "";
  };
  return look(folder, 0);
}

// Session only: commands run inside the sandbox without asking, and anything that wants out of it is refused, because
// nobody is there to say yes. Never an allow rule for commands here: that would also cover commands outside the sandbox.
const SETTINGS = JSON.stringify({ enableTerminalSandbox: true, toolPermission: "proceed-in-sandbox" });

function agyArgs({ model, effort, minutes, resume }) {
  return ["--sandbox", "--mode", "accept-edits", "--settings", SETTINGS, ...(model ? ["--model", model] : []), ...(effort ? ["--effort", effort] : []),
    "--print-timeout", `${minutes}m`, ...(resume ? ["--continue"] : ["--new-project"])];
}

function findAgy(env) {
  if (env.AGY_BIN) return env.AGY_BIN;
  const exe = process.platform === "win32" ? "agy.exe" : "agy";
  const home = path.join(os.homedir(), ".gemini", "bin", exe);
  return fs.existsSync(home) ? home : exe; // else the PATH
}

function main() {
  const job = parse(process.argv.slice(2));
  if (job.error) { console.error(job.error); process.exit(2); }
  if (!fs.statSync(job.folder, { throwIfNoEntry: false })?.isDirectory() || !fs.existsSync(job.brief)) { console.error(USAGE); process.exit(2); }
  const problem = gitProblem(job.folder);
  if (problem) { console.error(problem); process.exit(2); }
  const run = spawnSync(findAgy(process.env), agyArgs(job), {
    cwd: job.folder, env: cleanEnv(process.env), input: fs.readFileSync(job.brief, "utf8"), encoding: "utf8", maxBuffer: 64 << 20, timeout: (job.minutes + 1) * 60000,
  });
  process.stdout.write(run.stdout || "");
  process.stderr.write(run.stderr || "");
  if (run.error) console.error(String(run.error.message || run.error));
  process.exit(run.status ?? 1);
}

if (require.main === module) main();
module.exports = { parse, cleanEnv, gitProblem, agyArgs, SETTINGS };
