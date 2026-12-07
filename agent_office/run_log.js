// The record a DeepSeek worker leaves for the office: one small file per run, on the local disk and outside git.
// Writing it must never be able to break the worker, so every failure here is swallowed.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { clip } = require("./core");

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function runsDir() {
  return process.env.AGENT_OFFICE_RUNS
    || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share"), "bodian-agent-office", "runs");
}

function openRunLog(id) {
  const dir = runsDir();
  const file = path.join(dir, `${id}.ndjson`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const name of fs.readdirSync(dir)) {
      const old = path.join(dir, name);
      if (name.endsWith(".ndjson") && Date.now() - fs.statSync(old).mtimeMs > KEEP_MS) fs.rmSync(old);
    }
  } catch { /* the office is optional */ }
  return (type, fields = {}) => {
    try {
      // A call id is long and random, so redaction would turn every one into the same text and no step could be closed.
      const keep = (k, v) => (k === "id" ? String(v).replace(/[^\w-]/g, "").slice(0, 80) : clip(v, 160));
      const safe = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === "string" ? keep(k, v) : v]));
      fs.appendFileSync(file, `${JSON.stringify({ type, at: Date.now(), ...safe })}\n`);
    } catch { /* the office is optional */ }
  };
}

module.exports = { openRunLog, runsDir };
