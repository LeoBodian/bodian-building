// Runs one Bodian specialist as a separate Claude Code process on DeepSeek V4.1 Flash.
//
//   node <this repo>/deepseek_worker.js <role> <brief-file> [--edit] [--ref <branch or commit>] [--minutes <1-60>]
//
// Run it from the business's folder. Its roles are the .claude/agents/bodian-<role>.md files there.
//
// The worker gets a temporary git worktree of HEAD (or --ref), outside the repo: tracked files only, so .env and other
// ignored secrets are not there to be read. It has file tools and no shell, so it cannot commit,
// deploy, reach production or run tests; the Lead does that. With --edit its changes come back as a patch file
// for review and are never applied here. Uncommitted work is NOT visible to it.
//
// Everything the worker reads is sent to DeepSeek. The key comes from DEEPSEEK_API_KEY and is never printed.
//
// Each run also leaves a small local log (title, tool names, file names) that agent_office shows live.
"use strict";
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { parseArgs } = require("node:util");
const { target } = require("./agent_office/core");
const { openRunLog } = require("./agent_office/run_log");

const MODEL = "deepseek-flash"; // DeepSeek V4.1 Flash
const BASE_URL = "https://api.deepseek.com/anthropic";
// Built-in subagents only: QA is Opus, the artist needs Blender, and a tester has to run the game and see it.
const BUILT_IN = ["qa", "artist", "tester"];
const READ_ONLY = ["ops", "assistant", "designer", "reviewer"];
let TIMEOUT_MS = 9 * 60 * 1000; // --minutes raises it, for a run in the background
const REPO = process.cwd();
// Copied in from the working tree so a worker follows the current rules, and left out of the patch.
const RULES = [".claude/agents", ".github/agents", "CLAUDE.md"];

function fail(message) {
  console.error(`deepseek_worker: ${message}`);
  process.exit(1);
}

function roles() {
  const dir = path.join(REPO, ".claude", "agents");
  if (!fs.existsSync(path.join(REPO, ".git")) || !fs.existsSync(dir)) fail("run this from the folder of a business that has the team installed");
  return fs.readdirSync(dir).map((name) => name.match(/^bodian-(.+)\.md$/)?.[1]).filter((role) => role && !BUILT_IN.includes(role));
}

function git(cwd, ...args) {
  // The temp worktree points back at a repo on a network share, which git calls "dubious ownership". This trusts
  // it for this one command only and leaves the global git config alone.
  return execFileSync("git", ["-c", "safe.directory=*", ...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
}

function readKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim();
  if (process.platform !== "win32") return "";
  // A program started before the variable was saved does not see it; the registry does.
  return execFileSync("powershell.exe", ["-NoProfile", "-Command",
    "[Environment]::GetEnvironmentVariable('DEEPSEEK_API_KEY','User')"], { encoding: "utf8" }).trim();
}

function findClaude() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const found = [];
  for (const dir of [".vscode-insiders", ".vscode"]) {
    const root = path.join(os.homedir(), dir, "extensions");
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root)) {
      const exe = path.join(root, name, "resources", "native-binary", process.platform === "win32" ? "claude.exe" : "claude");
      if (name.startsWith("anthropic.claude-code-") && fs.existsSync(exe)) found.push({ exe, at: fs.statSync(exe).mtimeMs });
    }
  }
  found.sort((a, b) => b.at - a.at);
  return found.length ? found[0].exe : "";
}

// Runs the worker and returns its final "result" message, logging each tool call as it happens.
function runClaude(claude, cliArgs, { cwd, env, brief, log }) {
  return new Promise((resolve, reject) => {
    const child = spawn(claude, cliArgs, { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let result = null;
    let model = "";
    let noise = "";
    let stopped = "";
    const stop = (why) => { stopped ||= why; child.kill(); };
    const timer = setTimeout(stop, TIMEOUT_MS, "timeout");
    const beat = setInterval(log, 10 * 1000, "beat");
    const onSignal = () => stop("cancelled");
    for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(signal, onSignal);

    child.stdin.on("error", () => {}); // the child died before reading the brief; "close" reports why
    child.stdin.end(brief);
    child.stderr.setEncoding("utf8").on("data", (text) => { noise = (noise + text).slice(-4000); });
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let message;
      try { message = JSON.parse(line); } catch { noise = `${noise}${line}\n`.slice(-4000); return; }
      if (message.type === "result") result = message;
      const content = Array.isArray(message.message?.content) ? message.message.content : [];
      if (message.type === "assistant" && message.message.model && message.message.model !== model) {
        model = message.message.model;
        log("model", { model });
      }
      for (const block of content) {
        if (block.type === "tool_use") log("tool", { id: block.id, tool: block.name, target: target(block.name, block.input, [cwd, fs.realpathSync.native(cwd)]) });
        if (block.type === "tool_result") log("tool_end", { id: block.tool_use_id, ok: block.is_error !== true });
      }
    });
    const finish = (settle, value) => {
      clearTimeout(timer);
      clearInterval(beat);
      for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.off(signal, onSignal);
      settle(value);
    };
    child.on("error", (error) => finish(reject, error));
    child.on("close", (code) => {
      if (result) return finish(resolve, result);
      const why = stopped === "timeout" ? `timed out after ${TIMEOUT_MS / 60000} minutes` : (stopped || `no result (exit ${code})`);
      return finish(reject, Object.assign(new Error(`${why}: ${noise.slice(0, 1500)}`), { status: stopped || "failed" }));
    });
  });
}

async function main() {
  const { values: { edit, ref, minutes }, positionals: [role, briefFile] } = parseArgs({
    allowPositionals: true, options: { edit: { type: "boolean", default: false }, ref: { type: "string", default: "HEAD" }, minutes: { type: "string", default: "9" } },
  });
  const known = roles();
  if (!known.includes(role) || !briefFile || ref.startsWith("-")) fail(`usage: <${known.join("|")}> <brief-file> [--edit] [--ref <branch or commit>] [--minutes <1-60>]`);
  if (!/^\d+$/.test(minutes) || +minutes < 1 || +minutes > 60) fail("--minutes must be 1 to 60");
  TIMEOUT_MS = +minutes * 60 * 1000;
  if (edit && READ_ONLY.includes(role)) fail(`${role} does not edit source`);
  const brief = fs.readFileSync(briefFile, "utf8");
  const key = readKey();
  if (!key) fail("DEEPSEEK_API_KEY is not set");
  const claude = findClaude();
  if (!claude) fail("claude executable not found; set CLAUDE_BIN");

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), `bodian-${role}-`));
  const tree = path.join(temp, "repo");
  const config = path.join(temp, "config");
  let exitCode = 1;
  let end = { status: "failed" };
  const log = openRunLog(path.basename(temp));
  log("start", {
    role, folder: path.basename(REPO), edit, model: MODEL, pid: process.pid, timeoutMs: TIMEOUT_MS,
    title: (brief.split(/\r?\n/).find((line) => line.trim()) ?? "").replace(/^[#\s*]+/, "").replaceAll(key, "[key]"),
  });
  try {
    git(REPO, "worktree", "add", "--detach", tree, ref);
    for (const item of RULES) if (fs.existsSync(path.join(REPO, item))) fs.cpSync(path.join(REPO, item), path.join(tree, item), { recursive: true });
    fs.mkdirSync(config);

    // Start from a clean slate: no Anthropic login, no parent-session variables, no other service's secrets.
    const env = {};
    for (const [name, value] of Object.entries(process.env)) {
      if (!/^(ANTHROPIC|CLAUDE|DEEPSEEK)|KEY|TOKEN|SECRET|PASSWORD|DATABASE_URL/i.test(name)) env[name] = value;
    }
    Object.assign(env, {
      ANTHROPIC_BASE_URL: BASE_URL,
      ANTHROPIC_AUTH_TOKEN: key,
      ANTHROPIC_MODEL: MODEL,
      ANTHROPIC_DEFAULT_OPUS_MODEL: MODEL,
      ANTHROPIC_DEFAULT_SONNET_MODEL: MODEL,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: MODEL,
      CLAUDE_CONFIG_DIR: config,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    });

    const tools = edit ? "Read,Grep,Glob,Edit,Write" : "Read,Grep,Glob";
    const note = "You are running as a DeepSeek worker in a temporary copy of the repository. You have no shell: do not "
      + "claim to have run anything. List the commands the Lead should run to prove your work. "
      + (edit ? "Edit files in this copy only; the Lead receives your changes as a patch." : "This job is read-only.");
    const result = await runClaude(claude, [
      "-p", "--agent", `bodian-${role}`, "--model", MODEL, "--tools", tools,
      "--permission-mode", edit ? "acceptEdits" : "dontAsk",
      "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence",
      "--output-format", "stream-json", "--verbose", "--append-system-prompt", note,
    ], { cwd: tree, env, brief, log });

    console.log(String(result.result ?? "(no report)").replaceAll(key, "[key]"));
    console.log("\n--- worker ---");
    console.log(`endpoint: ${BASE_URL}\nrole: ${role}\nmode: ${edit ? "edit" : "read-only"}`);
    for (const [model, u] of Object.entries(result.modelUsage ?? {})) {
      console.log(`model: ${model} (in ${u.inputTokens}, cached ${u.cacheReadInputTokens}, out ${u.outputTokens})`);
    }
    console.log(`turns: ${result.num_turns}, seconds: ${Math.round(result.duration_ms / 1000)}`);
    const denied = (result.permission_denials ?? []).map((d) => d.tool_name).join(", ");
    console.log(`denied tool calls: ${denied || "none"}`);
    const usage = Object.values(result.modelUsage ?? {});
    end = {
      status: result.is_error ? "failed" : "done", turns: result.num_turns, denied,
      tokensIn: usage.reduce((sum, u) => sum + u.inputTokens + u.cacheReadInputTokens, 0), tokensOut: usage.reduce((sum, u) => sum + u.outputTokens, 0),
    };

    exitCode = result.is_error ? 1 : 0;
  } catch (error) {
    end.status = error.status in { timeout: 1, cancelled: 1 } ? error.status : "failed";
    console.error(`deepseek_worker: ${String(error.message).replaceAll(key, "[key]")}`);
  } finally {
    // Also after a timeout: what the worker had done so far is worth reading.
    if (edit && fs.existsSync(tree)) try {
      git(tree, "add", "-A");
      const patch = git(tree, "diff", "--cached", "--binary", "HEAD", "--", ".", ...RULES.map((r) => `:(exclude)${r}`));
      if (patch) {
        const file = path.join(os.tmpdir(), `${path.basename(temp)}.patch`);
        fs.writeFileSync(file, patch);
        console.log(`patch: ${file}${end.status === "done" ? "" : "  (unfinished work)"}`);
        end.patch = path.basename(file);
      } else {
        console.log("patch: none, no files changed");
      }
    } catch (error) { console.error(`patch: ${error.message}`); exitCode = 1; }
    log("end", end);
    try { git(REPO, "worktree", "remove", "--force", tree); } catch (error) { console.error(`worktree cleanup: ${error.message}`); }
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
  process.exitCode = exitCode;
}

main();
