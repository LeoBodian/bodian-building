// Copies a business's team files from this repo into that business's folder, and hides them from its git.
//
//   node install.js <business>
//
// Change the files here, then install again. A copy that was changed over there, or a file that the business's own
// git tracks, is never overwritten.
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const START = "# bodian-building: installed files, do not edit this block";
const END = "# bodian-building: end";
const hash = (file) => crypto.createHash("sha256").update(fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n")).digest("hex");

function install(source, folder) {
  const git = (...args) => execFileSync("git", ["-c", "safe.directory=*", ...args], { cwd: folder, encoding: "utf8" }).trim();
  const files = fs.readdirSync(source, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
    .map((d) => path.relative(source, path.join(d.parentPath, d.name)).replaceAll("\\", "/")).sort();
  const gitDir = path.resolve(folder, git("rev-parse", "--git-common-dir"));
  const record = path.join(gitDir, "agent-team-installed.json");
  const before = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, "utf8")) : {};

  const problems = [];
  const tracked = new Set(git("ls-files", "--", ...files).split("\n"));
  for (const file of files) {
    const to = path.join(folder, file);
    if (tracked.has(file)) problems.push(`${file}: tracked by that repo`);
    else if (fs.existsSync(to) && ![before[file], hash(path.join(source, file))].includes(hash(to))) problems.push(`${file}: changed over there`);
  }
  const gone = Object.keys(before).filter((file) => !files.includes(file) && fs.existsSync(path.join(folder, file)));
  for (const file of gone) if (hash(path.join(folder, file)) !== before[file]) problems.push(`${file}: removed here but changed over there`);
  if (problems.length) throw new Error(`nothing installed:\n  ${problems.join("\n  ")}`);

  for (const file of gone) fs.rmSync(path.join(folder, file));
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.copyFileSync(path.join(source, file), path.join(folder, file));
  }
  fs.writeFileSync(record, JSON.stringify(Object.fromEntries(files.map((f) => [f, hash(path.join(source, f))])), null, 2));

  const exclude = path.join(gitDir, "info", "exclude");
  const old = fs.existsSync(exclude) ? fs.readFileSync(exclude, "utf8") : "";
  const at = old.indexOf(START);
  const kept = at < 0 ? old : old.slice(0, at) + old.slice(old.indexOf(END, at) + END.length).replace(/^\r?\n/, "");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, `${kept}${kept && !kept.endsWith("\n") ? "\n" : ""}${[START, ...files.map((f) => `/${f}`), END].join("\n")}\n`);
  return files;
}

if (require.main === module) {
  const name = process.argv[2] ?? "";
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, "businesses.json"), "utf8"));
  if (!Object.hasOwn(all, name)) {
    console.error(`usage: node install.js <${Object.keys(all).join("|")}>`);
    process.exit(1);
  }
  try {
    console.log(`${install(path.join(__dirname, "businesses", name), all[name]).length} files installed in ${all[name]}`);
  } catch (error) {
    console.error(`install: ${error.message}`);
    process.exit(1);
  }
}

module.exports = { install };
