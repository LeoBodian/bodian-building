// Runs one specialist of the team as a separate Claude Code process, on the provider you choose.
//
//   node <this repo>/worker.js <role> <brief-file> [--provider claude|deepseek|openrouter|custom] [--model <name>]
//        [--edit] [--ref <branch or commit>] [--minutes <1-60>]
//
// Run it from the project's folder. Its roles are the .claude/agents/bodian-<role>.md files there.
//
// The worker gets a temporary git worktree of HEAD (or --ref), outside the repo: tracked files only, so .env and other
// ignored secrets are not there to be read. It has file tools and no shell, so it cannot commit,
// deploy, reach production or run tests; the Lead does that. With --edit its changes come back as a patch file
// for review and are never applied here. Uncommitted work is NOT visible to it.
//
// Everything the worker reads is sent to the provider you chose. Keys come from the environment and are never
// printed, and are not passed on to anything but the endpoint they belong to. The child sees no other secrets.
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
const { checkEndpoint } = require("./endpoint");

// What each provider needs. "key" is the environment variable that holds its key; the claude provider has none, because
// it runs on the person's own Claude Code login. The model is a name that provider understands.
const PROVIDERS = {
  claude: { key: null, baseUrl: "", model: "haiku" },
  deepseek: { key: "DEEPSEEK_API_KEY", baseUrl: "https://api.deepseek.com/anthropic", model: "deepseek-flash" },
  // No /v1 here: OpenRouter answers 404 to it. Anthropic models are the ones it promises work with Claude Code.
  openrouter: { key: "OPENROUTER_API_KEY", baseUrl: "https://openrouter.ai/api", model: "anthropic/claude-sonnet-5" },
  custom: { key: "WORKER_API_KEY", baseUrl: "", model: "" },
};
// Everything that could be a secret or a login, left out of the child's environment before its own is added.
const STRIP = /^(ANTHROPIC|CLAUDE|DEEPSEEK|OPENROUTER|OPENAI|WORKER|REVIEWER|GEMINI|GOOGLE|BODIAN_HUB)|KEY|TOKEN|SECRET|PASSWORD|DATABASE_URL/i;
// Built-in subagents only: QA is Opus, the artist needs Blender, and a tester has to run the game and see it.
const BUILT_IN = ["qa", "artist", "tester"];
const READ_ONLY = ["ops", "assistant", "designer", "reviewer"];
let TIMEOUT_MS = 9 * 60 * 1000; // --minutes raises it, for a run in the background
const REPO = process.cwd();
// Copied in from the working tree so a worker follows the current rules, and left out of the patch.
const RULES = [".claude/agents", ".github/agents", "CLAUDE.md"];
// Files that steer a Claude Code session or a build. They are never in a patch, wherever they are in the tree: the Lead
// makes changes to those by hand.
const STEERING = [":(exclude,glob)**/.claude/**", ":(exclude,glob).github/**", ":(exclude,glob)**/.mcp.json", ":(exclude,glob)**/CLAUDE.local.md", ":(exclude,glob)**/CLAUDE.md"];

const USAGE = `usage: node worker.js <role> <brief-file> [--provider claude|deepseek|openrouter|custom] [--model <name>] [--edit] [--ref <branch or commit>] [--minutes <1-60>]
  claude      your own Claude Code login, no key (default model haiku)
  deepseek    DEEPSEEK_API_KEY (default model deepseek-flash)
  openrouter  OPENROUTER_API_KEY, and --model as an OpenRouter slug
  custom      WORKER_BASE_URL and WORKER_API_KEY, any Anthropic-compatible endpoint, and --model
  The provider is --provider, else WORKER_PROVIDER, else deepseek if DEEPSEEK_API_KEY is set, else claude.
  The model is --model, else WORKER_MODEL, else the provider's default.`;

function fail(message) {
  console.error(`worker: ${message}`);
  process.exit(1);
}

// The provider: the flag, else WORKER_PROVIDER, else deepseek when its key is set, else the Claude login.
function chooseProvider(flag, env) {
  const name = (flag || env.WORKER_PROVIDER || (env.DEEPSEEK_API_KEY ? "deepseek" : "claude")).toLowerCase();
  if (!Object.hasOwn(PROVIDERS, name)) throw new Error(`unknown provider "${String(name).slice(0, 30)}": use ${Object.keys(PROVIDERS).join(", ")}`);
  return name;
}

function chooseModel(provider, flag, env) {
  const model = flag || env.WORKER_MODEL || PROVIDERS[provider].model;
  if (!model) throw new Error(`the ${provider} provider needs --model or WORKER_MODEL`);
  if (!/^[\w][\w./:@+-]{0,99}$/.test(model)) throw new Error("--model has characters a model name does not");
  return model;
}

function baseUrlOf(provider, env) {
  return provider === "custom" ? checkEndpoint(env.WORKER_BASE_URL, "WORKER_BASE_URL") : PROVIDERS[provider].baseUrl;
}

// The environment for the child: the parent's without any secret or login, then only what this provider needs.
function childEnv(provider, model, key, baseUrl, config, parent) {
  const env = {};
  for (const [name, value] of Object.entries(parent)) if (!STRIP.test(name)) env[name] = value;
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = "1";
  if (provider === "claude") {
    // The person's own login lives in their Claude config folder, so that stays, and nothing else of Claude's does.
    if (parent.CLAUDE_CONFIG_DIR) env.CLAUDE_CONFIG_DIR = parent.CLAUDE_CONFIG_DIR;
    return env;
  }
  Object.assign(env, {
    ANTHROPIC_BASE_URL: baseUrl,
    ANTHROPIC_AUTH_TOKEN: key,
    ANTHROPIC_MODEL: model,
    ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    ANTHROPIC_DEFAULT_SONNET_MODEL: model,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    CLAUDE_CODE_SUBAGENT_MODEL: model,
    CLAUDE_CONFIG_DIR: config,
  });
  if (provider !== "deepseek") env.ANTHROPIC_API_KEY = ""; // must be present and empty, or Claude Code looks for its own login
  return env;
}

// Replaces the key in text. An empty key (the claude provider) must not replace anything: "" matches between every letter.
const hide = (text, key) => (key ? String(text).replaceAll(key, "[key]") : String(text));

// Claude Code retries a failing request for a long time. A 401 or 403 will not get better, so that ends the run.
function authRefusal(message) {
  const status = message?.type === "system" && message.subtype === "api_retry" ? Number(message.error_status) : 0;
  return status === 401 || status === 403 ? status : 0;
}

// Where the temporary copies go: BODIAN_WORK_DIR if it is a folder, else the system's temp folder. The path is sent to the
// provider by Claude Code, and the system's one has the person's user name in it on Windows.
function workRoot(env) {
  const dir = env.BODIAN_WORK_DIR;
  return dir && fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? path.resolve(dir) : os.tmpdir();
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

function readKey(name) {
  if (!name) return "";
  if (process.env[name]) return process.env[name].trim();
  if (process.platform !== "win32") return "";
  // A program started before the variable was saved does not see it; the registry does. The name is one of ours above.
  return execFileSync("powershell.exe", ["-NoProfile", "-Command",
    `[Environment]::GetEnvironmentVariable('${name}','User')`], { encoding: "utf8" }).trim();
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
function runClaude(claude, cliArgs, { cwd, env, brief, log, key }) {
  return new Promise((resolve, reject) => {
    const child = spawn(claude, cliArgs, { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let result = null;
    let model = "";
    let noise = "";
    let stopped = "";
    let authStatus = 0;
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
      const refused = authRefusal(message);
      if (refused) { authStatus = refused; stop("auth"); }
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
      const why = stopped === "timeout" ? `timed out after ${TIMEOUT_MS / 60000} minutes`
        : stopped === "auth" ? `the provider refused the key (HTTP ${authStatus}): check it, and that it belongs to this provider`
        : (stopped || `no result (exit ${code})`);
      return finish(reject, Object.assign(new Error(`${why}: ${hide(noise, key).slice(0, 1500)}`), { status: stopped || "failed" }));
    });
  });
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        edit: { type: "boolean", default: false }, ref: { type: "string", default: "HEAD" }, minutes: { type: "string", default: "9" },
        provider: { type: "string" }, model: { type: "string" }, help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) { fail(`${error.message}\n${USAGE}`); }
  const { values: { edit, ref, minutes, provider: providerFlag, model: modelFlag, help }, positionals: [role, briefFile] } = parsed;
  if (help || !role) { console.log(USAGE); return; }
  let provider; let MODEL; let BASE_URL;
  try {
    provider = chooseProvider(providerFlag, process.env);
    MODEL = chooseModel(provider, modelFlag, process.env);
    BASE_URL = baseUrlOf(provider, process.env);
  } catch (error) { fail(error.message); }
  const known = roles();
  if (!known.includes(role) || !briefFile || ref.startsWith("-")) fail(`usage: <${known.join("|")}> <brief-file> [--provider ...] [--model ...] [--edit] [--ref <branch or commit>] [--minutes <1-60>]`);
  if (!/^\d+$/.test(minutes) || +minutes < 1 || +minutes > 60) fail("--minutes must be 1 to 60");
  TIMEOUT_MS = +minutes * 60 * 1000;
  if (edit && READ_ONLY.includes(role)) fail(`${role} does not edit source`);
  const brief = fs.readFileSync(briefFile, "utf8");
  const key = readKey(PROVIDERS[provider].key);
  if (PROVIDERS[provider].key && !key) fail(`${PROVIDERS[provider].key} is not set`);
  const claude = findClaude();
  if (!claude) fail("claude executable not found; set CLAUDE_BIN");

  const root = workRoot(process.env);
  const temp = fs.mkdtempSync(path.join(root, `bodian-${role}-`));
  const tree = path.join(temp, "repo");
  const config = path.join(temp, "config");
  let exitCode = 1;
  let end = { status: "failed" };
  const log = openRunLog(path.basename(temp));
  log("start", {
    role, folder: path.basename(REPO), edit, model: MODEL, pid: process.pid, timeoutMs: TIMEOUT_MS,
    title: hide((brief.split(/\r?\n/).find((line) => line.trim()) ?? "").replace(/^[#\s*]+/, ""), key), provider,
  });
  try {
    git(REPO, "worktree", "add", "--detach", tree, ref);
    // Nothing committed may configure the worker: a settings file or a role file with hooks could run code or send the key
    // elsewhere. So the whole .claude folder of the ref goes, and only the Lead's own role files and rules come in.
    // The same for the files that steer it, so a link in the ref cannot make the copy-in below write outside the copy.
    for (const name of [".claude", ".github", "CLAUDE.md", "CLAUDE.local.md", ".mcp.json"]) fs.rmSync(path.join(tree, name), { recursive: true, force: true });
    for (const item of RULES) if (fs.existsSync(path.join(REPO, item))) fs.cpSync(path.join(REPO, item), path.join(tree, item), { recursive: true });
    fs.mkdirSync(config);

    // Start from a clean slate: no parent-session variables and no other service's secrets.
    const env = childEnv(provider, MODEL, key, BASE_URL, config, process.env);

    const tools = edit ? "Read,Grep,Glob,Edit,Write" : "Read,Grep,Glob";
    const note = "You are running as a worker in a temporary copy of the repository. You have no shell: do not "
      + "claim to have run anything. List the commands the Lead should run to prove your work. "
      + (edit ? "Edit files in this copy only; the Lead receives your changes as a patch." : "This job is read-only.");
    const result = await runClaude(claude, [
      "-p", "--agent", `bodian-${role}`, "--model", MODEL, "--tools", tools,
      "--permission-mode", edit ? "acceptEdits" : "dontAsk",
      "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence",
      "--output-format", "stream-json", "--verbose", "--append-system-prompt", note,
    ], { cwd: tree, env, brief, log, key });

    console.log(hide(result.result ?? "(no report)", key));
    console.log("\n--- worker ---");
    console.log(`provider: ${provider}\nendpoint: ${BASE_URL || "your Claude Code login"}\nrole: ${role}\nmode: ${edit ? "edit" : "read-only"}`);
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
    console.error(`worker: ${hide(error.message, key)}`);
  } finally {
    // Also after a timeout: what the worker had done so far is worth reading.
    if (edit && fs.existsSync(tree)) try {
      git(tree, "add", "-A");
      const patch = git(tree, "diff", "--cached", "--binary", "HEAD", "--", ".", ...STEERING);
      if (patch) {
        const file = path.join(root, `${path.basename(temp)}.patch`);
        fs.writeFileSync(file, patch);
        console.log(`patch: ${file}${end.status === "done" ? "" : "  (unfinished work)"}
(not in the patch, by design: .claude, .github, CLAUDE.md, CLAUDE.local.md and .mcp.json files; change those by hand)`);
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

if (require.main === module) main();
module.exports = { main, findClaude, authRefusal, workRoot, PROVIDERS, STRIP, chooseProvider, chooseModel, baseUrlOf, childEnv, hide };
