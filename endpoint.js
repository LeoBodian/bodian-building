// One check for an endpoint address a person types in (WORKER_BASE_URL, REVIEWER_BASE_URL), shared by the worker and the
// reviewer. A key goes to whatever this lets through, so it is parsed, not pattern-matched: a pattern can be fooled by
// "http://localhost:1@evil.example/", where the real host is the part after the @.
"use strict";

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Returns the normalised address, or throws an error that names the variable and never repeats the address
// (it may hold a password).
function checkEndpoint(raw, name) {
  let url;
  try { url = new URL(String(raw ?? "").trim()); } catch { throw new Error(`${name} is not a web address`); }
  if (url.username || url.password) throw new Error(`${name} must not contain a user name or password`);
  if (url.protocol === "https:" || (url.protocol === "http:" && LOCAL.has(url.hostname))) return url.href;
  throw new Error(`${name} must be an https:// address (http:// only for localhost)`);
}

module.exports = { checkEndpoint };
