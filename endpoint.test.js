"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkEndpoint } = require("./endpoint");

test("https anywhere, and http only for this machine", () => {
  assert.equal(checkEndpoint("https://gateway.example.com/anthropic", "X"), "https://gateway.example.com/anthropic");
  assert.equal(checkEndpoint(" http://localhost:8080/v1 ", "X"), "http://localhost:8080/v1");
  assert.equal(checkEndpoint("http://127.0.0.1:9/", "X"), "http://127.0.0.1:9/");
  assert.equal(checkEndpoint("http://[::1]:8080/", "X"), "http://[::1]:8080/");
  for (const bad of ["http://gateway.example.com", "ftp://localhost", "file:///etc/passwd", "localhost:8080", "", undefined, "not a url", "http://localhost.evil.example/"]) {
    assert.throws(() => checkEndpoint(bad, "X"), /X /, String(bad));
  }
});

test("an address with a user name or password is refused, whatever it is made to look like", () => {
  const tricks = [
    "http://localhost:1@evil.example/", "http://127.0.0.1:x@evil.example/", "http://localhost:%40@evil.example/",
    "http://localhost:\t@evil.example/", "https://user:pass@gateway.example.com/", "https://user@gateway.example.com/",
    "http://localhost@evil.example/", "http://localhost:@evil.example/",
  ];
  for (const bad of tricks) assert.throws(() => checkEndpoint(bad, "X"), /X /, JSON.stringify(bad));
});

test("the error never repeats the address", () => {
  for (const bad of ["https://me:hunter2@gateway.example.com/", "http://gateway.example.com/?secret=hunter2", "hunter2 not a url"]) {
    try { checkEndpoint(bad, "WORKER_BASE_URL"); assert.fail("accepted"); } catch (error) { assert.doesNotMatch(error.message, /hunter2|gateway/); }
  }
});
