// Bodian Building, the hub: one office building, a floor for each project, showing who on each team is doing what and on which model.
//
//   node agent_office/server.js [--port 4777] [--open] [--hub <url>] [--data <dir>] [--listen <ip>] [--address <host:port>]
//
// The same program runs in two places.
//
//   On a PC it reads Claude Code's transcripts for every floor whose folder is on that PC, and listens on that PC only.
//   With --hub (or BODIAN_HUB_URL) it takes its list of floors from the hub and sends the hub its pictures.
//
//   On the server (--listen 0.0.0.0 --address <what people type>) it keeps the list of floors, takes the pictures the
//   PCs send, and answers the MCP tools that add a project or read the building. See hosting/compose.yaml.
//
// Reading the building needs nothing. Everything that changes it needs the token (BODIAN_HUB_TOKEN, or the file
// "token" in the data folder, made on first start). Transcripts never leave the PC: only the finished picture does.
"use strict";
const { execFileSync, spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { Office } = require("./core");
const { createMcp } = require("./mcp");
const { Registry } = require("./registry");
const { runsDir } = require("./run_log");

const TEAM = path.resolve(__dirname, "..");
const WINDOW_MS = 24 * 60 * 60 * 1000; // older work is history, not a workspace
const STALE_MS = 30 * 1000; // a PC sends at least every 10 seconds, so this long without a word means it has stopped
const MAX_BODY = 4 * 1024 * 1024;
const STATIC = {
  "/": ["public/index.html", "text/html"],
  "/office.css": ["public/office.css", "text/css"],
  "/building.css": ["public/building.css", "text/css"],
  "/app.js": ["public/app.js", "text/javascript"],
  "/building.js": ["public/building.js", "text/javascript"],
  "/scene.js": ["public/scene.js", "text/javascript"],
  "/people.js": ["public/people.js", "text/javascript"],
  "/demo.js": ["public/demo.js", "text/javascript"],
  "/floors.js": ["public/floors.js", "text/javascript"],
  "/decor.js": ["public/decor.js", "text/javascript"],
  "/props.js": ["public/props.js", "text/javascript"],
  "/builder.js": ["public/builder.js", "text/javascript"],
  "/vendor/three.module.js": ["vendor/three.module.js", "text/javascript"],
  "/vendor/three.core.js": ["vendor/three.core.js", "text/javascript"],
};
const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

// Claude Code names a project's folder after its path, with everything but letters and digits turned into "-".
function projectDir(repo) {
  const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
  const want = repo.replace(/[^a-z0-9]/gi, "-").toLowerCase();
  let names = [];
  try { names = fs.readdirSync(root); } catch { /* Claude Code has not been used here */ }
  return path.join(root, names.find((n) => n.toLowerCase() === want) ?? want);
}

// Where a floor's transcripts are on this computer: nowhere, if none of its folders is here.
const transcriptsHere = (floor) => floor.folders.filter((folder) => fs.existsSync(folder)).map(projectDir);

function dataDir() {
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share"), "bodian-agent-office", "hub");
}

// A program started before a variable was saved does not see it; on Windows the registry does.
function setting(name) {
  if (process.env[name]) return process.env[name].trim();
  if (process.platform !== "win32") return "";
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-Command", `[Environment]::GetEnvironmentVariable('${name}','User')`], { encoding: "utf8", windowsHide: true }).trim();
  } catch { return ""; }
}

function tokenIn(dir) {
  const file = path.join(dir, "token");
  try { return fs.readFileSync(file, "utf8").trim(); } catch { /* first start */ }
  const token = crypto.randomBytes(32).toString("base64url");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return token;
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; }
}

function list(dir, recursive = false) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true, recursive }).filter((d) => d.isFile()).map((d) => path.join(d.parentPath, d.name));
  } catch { return []; }
}

class Watcher {
  constructor({ floors, runs }) {
    Object.assign(this, { floors, runs });
    this.runFloors = new Map();
    this.files = new Map();
    this.metas = new Map();
  }

  // Reads only what was added since last time, and holds back a half-written last line.
  tail(file, onLine) {
    let stat;
    try { stat = fs.statSync(file); } catch { return; }
    let seen = this.files.get(file);
    if (!seen) {
      if (Date.now() - stat.mtimeMs > WINDOW_MS) return;
      this.files.set(file, seen = { offset: 0, rest: Buffer.alloc(0) });
    }
    if (stat.size <= seen.offset) return;
    const fd = fs.openSync(file, "r");
    try {
      const chunk = Buffer.alloc(Math.min(stat.size - seen.offset, 32 * 1024 * 1024));
      const read = fs.readSync(fd, chunk, 0, chunk.length, seen.offset);
      seen.offset += read;
      const data = Buffer.concat([seen.rest, chunk.subarray(0, read)]);
      const end = data.lastIndexOf(10);
      seen.rest = Buffer.from(data.subarray(end + 1));
      if (end >= 0) for (const line of data.toString("utf8", 0, end).split("\n")) if (line) onLine(line);
    } finally { fs.closeSync(fd); }
  }

  poll() {
    for (const { transcripts, office } of this.floors) {
      for (const file of transcripts.flatMap((dir) => list(dir))) {
        if (!file.endsWith(".jsonl")) continue;
        const session = path.basename(file, ".jsonl");
        this.tail(file, (line) => office.transcriptLine(session, "lead", line));
        if (this.files.has(file)) this.pollSubagents(path.join(path.dirname(file), session, "subagents"), office);
      }
    }
    for (const file of list(this.runs)) {
      if (file.endsWith(".ndjson")) this.tail(file, (line) => this.runFloor(file, line)?.office.runEvent(path.basename(file, ".ndjson"), line));
    }
  }

  // A run's first line names the folder it was started in. A run from a folder that is no floor's is not shown.
  runFloor(file, line) {
    if (!this.runFloors.has(file)) {
      let folder = "";
      try { folder = String(JSON.parse(line).folder ?? "").toLowerCase(); } catch { /* counted as a bad line */ }
      this.runFloors.set(file, this.floors.find((f) => folder && f.folders.some((at) => path.basename(at).toLowerCase() === folder)) ?? null);
    }
    return this.runFloors.get(file);
  }

  // Claude Code also keeps internal helpers in this folder; only a real hand-off has a .meta.json beside it.
  pollSubagents(dir, office) {
    for (const file of list(dir, true)) {
      const id = path.basename(file).match(/^agent-(.+)\.meta\.json$/)?.[1];
      if (!id) continue;
      try {
        const { mtimeMs } = fs.statSync(file);
        if (this.metas.get(file) !== mtimeMs) {
          office.meta(id, JSON.parse(fs.readFileSync(file, "utf8")));
          this.metas.set(file, mtimeMs);
        }
      } catch { continue; } // half-written: the next poll reads it
      this.tail(file.replace(/\.meta\.json$/, ".jsonl"), (line) => office.transcriptLine(id, "subagent", line));
    }
  }
}

// A picture sent by a PC is shown as it is, so it has to at least have the shape the page draws.
function isPicture(s) {
  return Boolean(s) && typeof s === "object" && typeof s.lead?.status === "string" && typeof s.lead.model?.family === "string" && Array.isArray(s.lead.activity)
    && Array.isArray(s.tasks) && s.tasks.length <= 50 && s.tasks.every((t) => t && typeof t.id === "string" && typeof t.status === "string" && typeof t.model?.family === "string" && Array.isArray(t.activity))
    && ["active", "done", "problems"].every((k) => Number.isFinite(s.counts?.[k])) && Number.isFinite(s.lastEventAt);
}

function readBody(req) {
  return new Promise((done, fail) => {
    const parts = [];
    let size = 0;
    req.on("data", (part) => {
      size += part.length;
      // The rest is let through and thrown away, so the sender gets the answer instead of a dropped connection.
      if (size > MAX_BODY) { parts.length = 0; fail(Object.assign(new Error("too large"), { code: 413 })); } else parts.push(part);
    });
    req.on("end", () => { try { done(JSON.parse(Buffer.concat(parts).toString("utf8"))); } catch { fail(Object.assign(new Error("not JSON"), { code: 400 })); } });
    req.on("error", fail);
  });
}

// `locate` says where a floor's transcripts are on this computer; `hub` is the address of the hub this one reports to.
function createServer({ registry = new Registry(), token = "", runs = runsDir(), pollMs = 500, address = "", hub = "", locate = transcriptsHere, local = true } = {}) {
  const hosts = String(address).split(",").map((a) => a.trim()).filter(Boolean);
  const reports = new Map(); // floor id -> the last picture a PC sent: { state, at, machine }
  let watcher = new Watcher({ floors: [], runs });
  let plan = "";
  let hubLink = "";

  // Floors come and go while this runs. Reading starts again from the top when one is added or moves, which is what
  // starting up does anyway.
  const follow = () => {
    const next = JSON.stringify(registry.floors.map((f) => [f.id, f.folders]));
    if (next === plan) return;
    plan = next;
    const roots = [TEAM, ...registry.floors.flatMap((f) => f.folders)].map(path.normalize);
    const floors = registry.floors.map((f) => ({ id: f.id, folders: f.folders, transcripts: locate(f) })).filter((f) => f.transcripts.length);
    watcher = new Watcher({ floors: floors.map((f) => ({ ...f, office: new Office({ roots }) })), runs });
  };

  const pictures = (now) => Object.fromEntries(watcher.floors.map((f) => [f.id, f.office.snapshot(now, alive)]));
  // What the page gets. A floor's folders stay out of it.
  const look = () => {
    const now = Date.now();
    const mine = pictures(now);
    return {
      floors: registry.floors.map(({ folders, ...floor }) => {
        const sent = reports.get(floor.id);
        if (mine[floor.id]) return { ...floor, state: mine[floor.id], offline: false };
        return { ...floor, state: sent?.state ?? null, offline: !sent || sent.offline === true || now - sent.at > STALE_MS };
      }),
      hub: hubLink,
    };
  };

  const clients = new Set();
  let current = "";
  let lastError = "";
  const update = () => {
    try { follow(); watcher.poll(); lastError = ""; } catch (error) { lastError = error.code || error.name; }
    const next = JSON.stringify(look());
    if (next === current) return;
    current = next;
    for (const res of clients) res.write(`data: ${current}\n\n`);
  };
  update();
  const timer = setInterval(update, pollMs);
  const ping = setInterval(() => { for (const res of clients) res.write(": ping\n\n"); }, 15000);

  // Reporting to a hub: its list of floors becomes this PC's list, and this PC's pictures go there.
  let busy = false;
  let pulledAt = 0;
  let pullSoon = false;
  let sentAt = 0;
  let lastSent = "";
  const ask = async (method, url, body) => {
    const res = await fetch(`${hub.replace(/\/+$/, "")}${url}`, { method, body, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`the hub answered ${res.status}`);
    return res.json();
  };
  const sync = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = Date.now();
      if (pullSoon || now - pulledAt > 10 * 1000) {
        pullSoon = false; // a change saved while this pull is under way asks for the next one
        const { floors, reported } = await ask("GET", "/api/registry");
        if (registry.replace(floors)) registry.save();
        update(); // a new floor is read before anything is sent, or every floor would go out empty for a moment
        reports.clear();
        for (const [id, sent] of Object.entries(reported ?? {})) if (isPicture(sent?.state)) reports.set(id, { state: sent.state, at: now, offline: sent.offline === true });
        pulledAt = now;
      }
      const body = JSON.stringify({ machine: os.hostname(), floors: pictures(now) });
      if (body !== lastSent || now - sentAt > 10 * 1000) {
        await ask("PUT", "/api/report", body);
        lastSent = body;
        sentAt = now;
      }
      hubLink = "ok";
    } catch (error) {
      hubLink = "down";
      lastError = String(error.message).slice(0, 80);
    } finally { busy = false; }
  };
  const syncTimer = hub ? setInterval(sync, 1000) : null;
  if (hub) sync();

  const mcp = createMcp({ registry, state: () => JSON.parse(current), address: hosts[0] ?? "" });
  const allowed = (req) => {
    const want = Buffer.from(token);
    const given = Buffer.from(String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
    return want.length > 0 && given.length === want.length && crypto.timingSafeEqual(given, want);
  };

  const server = http.createServer(async (req, res) => {
    const send = (code, type, body, more = {}) => {
      res.writeHead(code, { ...HEADERS, "Content-Type": `${type}; charset=utf-8`, ...more });
      res.end(body);
    };
    const json = (code, value) => send(code, "application/json", JSON.stringify(value));
    const { port } = server.address();
    const names = [`127.0.0.1:${port}`, `localhost:${port}`, ...hosts];
    // A web page elsewhere can point its own domain at this address; its Host header gives it away. A browser also
    // names the page a request comes from, and no page but this one has any business asking.
    if (!names.includes(req.headers.host || "none")) return send(403, "text/plain", "forbidden");
    if (req.headers.origin && !names.some((name) => req.headers.origin === `http://${name}`)) return send(403, "text/plain", "forbidden");
    const url = req.url.split("?")[0];
    try {
      if (url === "/mcp") {
        if (req.method !== "POST") return send(405, "text/plain", "POST only", { Allow: "POST" });
        // A PC that reports to a hub holds a copy of the hub's list; changing the copy would change nothing. So what the
        // page's builder saves goes on to the hub, with the token the person typed: never this PC's own.
        if (hub) {
          const given = String(req.headers.authorization ?? "");
          if (!/^Bearer\s+[\w.~+/=-]{1,200}$/i.test(given)) return send(401, "text/plain", "the hub token is needed", { "WWW-Authenticate": "Bearer" });
          const body = JSON.stringify(await readBody(req));
          const answer = await fetch(`${hub.replace(/\/+$/, "")}/mcp`, {
            method: "POST", body, redirect: "error", signal: AbortSignal.timeout(8000),
            headers: { Authorization: given, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
          });
          // A hub that answers far too much is cut off as it comes, not after all of it has been held here.
          const parts = [];
          let size = 0;
          for await (const part of answer.body ?? []) {
            parts.push(part);
            size += part.length;
            if (size >= MAX_BODY) break;
          }
          const text = Buffer.concat(parts).subarray(0, MAX_BODY).toString("utf8");
          pullSoon = true; // so the change comes back with the next look at the hub
          return send(answer.status, answer.headers.get("content-type")?.startsWith("application/json") ? "application/json" : "text/plain", text);
        }
        if (!allowed(req)) return send(401, "text/plain", "the hub token is needed", { "WWW-Authenticate": "Bearer" });
        const reply = mcp.handle(await readBody(req));
        update();
        return reply ? json(200, reply) : send(202, "text/plain", "");
      }
      if (url === "/api/report" && req.method === "PUT") {
        if (!allowed(req)) return send(401, "text/plain", "the hub token is needed", { "WWW-Authenticate": "Bearer" });
        const { machine, floors } = await readBody(req);
        let taken = 0;
        for (const floor of registry.floors) {
          const state = floors?.[floor.id];
          if (!Object.hasOwn(floors ?? {}, floor.id) || !isPicture(state)) continue;
          reports.set(floor.id, { state, at: Date.now(), machine: String(machine ?? "").slice(0, 60) });
          taken += 1;
        }
        update();
        return json(200, { taken });
      }
      if (url === "/api/registry" && req.method === "GET") {
        if (!allowed(req)) return send(401, "text/plain", "the hub token is needed", { "WWW-Authenticate": "Bearer" });
        const now = Date.now();
        return json(200, { floors: registry.floors, reported: Object.fromEntries([...reports].map(([id, r]) => [id, { state: r.state, offline: now - r.at > STALE_MS }])) });
      }
      if (req.method !== "GET") return send(405, "text/plain", "read-only");
      if (url === "/api/state") return send(200, "application/json", current);
      if (url === "/api/health") {
        const now = Date.now();
        return json(200, {
          // Which folders are read is this PC's own business; the hosted hub reads none.
          floors: Object.fromEntries(watcher.floors.map((f) => [f.id, local ? f.transcripts : f.transcripts.length])),
          reported: Object.fromEntries([...reports].map(([id, r]) => [id, { machine: r.machine, secondsAgo: Math.round((now - r.at) / 1000) }])),
          hub: hub ? { url: hub, link: hubLink } : null, runs: local ? runs : undefined, filesWatched: watcher.files.size,
          badLines: watcher.floors.reduce((sum, f) => sum + f.office.badLines, 0), lastError,
          lastEventAt: Math.max(0, ...JSON.parse(current).floors.map((f) => f.state?.lastEventAt ?? 0)),
        });
      }
      if (url === "/api/stream") {
        res.writeHead(200, { ...HEADERS, "Content-Type": "text/event-stream" });
        res.write(`data: ${current}\n\n`);
        clients.add(res);
        res.on("close", () => clients.delete(res));
        return undefined;
      }
      if (!Object.hasOwn(STATIC, url)) return send(404, "text/plain", "not found");
      const [file, type] = STATIC[url];
      return fs.readFile(path.join(__dirname, file), (error, body) => (error ? send(500, "text/plain", "unreadable") : send(200, type, body)));
    } catch (error) {
      if (res.headersSent) return res.end();
      if (!error.code) console.error(`Request failed: ${error.stack}`);
      return send([400, 413].includes(error.code) ? error.code : 500, "text/plain", [400, 413].includes(error.code) ? error.message : "failed");
    }
  });
  server.on("close", () => { clearInterval(timer); clearInterval(ping); clearInterval(syncTimer); });
  server.state = () => current;
  server.stop = () => new Promise((done) => { server.close(done); server.closeAllConnections(); });
  return server;
}

if (require.main === module) {
  const option = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] ?? "" : ""; };
  const port = Number(option("--port") || 4777);
  const listen = option("--listen") || "127.0.0.1";
  const data = option("--data") || dataDir();
  let hub = option("--hub") || setting("BODIAN_HUB_URL");
  if (hub === "none") hub = "";
  if (hub && !/^https?:\/\/[\w.-]+(:\d+)?\/?$/.test(hub)) throw new Error("--hub needs an address such as http://192.168.1.20:4777");
  const token = setting("BODIAN_HUB_TOKEN") || (hub ? "" : tokenIn(data));
  if (hub && !token) throw new Error("BODIAN_HUB_TOKEN is not set: it is the hub's token, from the file data/token on the server");
  // A PC that reports to a hub keeps the hub's list, so that it still knows its floors when the hub cannot be reached.
  const seed = hub ? [] : JSON.parse(fs.readFileSync(path.join(__dirname, "floors.json"), "utf8"));
  const registry = new Registry(path.join(data, hub ? "hub-floors.json" : "floors.json"), seed);
  const url = `http://localhost:${port}`;
  const open = () => {
    if (process.argv.includes("--open") && process.platform === "win32") spawn("explorer.exe", [url], { detached: true, stdio: "ignore" }).unref();
  };
  const server = createServer({ registry, token, hub, address: option("--address"), local: ["127.0.0.1", "localhost", "::1"].includes(listen) });
  server.on("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    console.log(`Port ${port} is already in use. If the office is open, it is at ${url}`);
    open();
  });
  server.listen(port, listen, () => {
    console.log(`Bodian Building: ${url}  (Ctrl+C to close)`);
    console.log(hub ? `Reporting to ${hub}` : `Floors and token are kept in ${data}`);
    open();
  });
  server.on("error", () => server.emit("close"));
}

module.exports = { createServer };
