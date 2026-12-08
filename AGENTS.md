# Bodian Building

An office building on a web page: one floor for each project, showing who on its AI team is doing what. Plain Node.js,
a hub server plus a page, no packages.

**To set it up, follow `SETUP.md`.** It is written for AI assistants. It covers your own building on one PC (the usual case), your
own hub in Docker, and joining a hub someone runs on the same network.

If you are changing this repo, read `.github/agents/TEAM.md` first. The main rules:

- No dependencies: Node 24 and its standard library only. No `package.json`.
- The page never builds HTML from text: use `textContent` or the `el()` helper.
- Everything that changes something needs the token; the Host check stays. Never suggest forwarding the port to the
  internet.
- No secrets, tokens, real addresses or personal details in the repo. Never print the hub token.
- `node --test` must pass, and a change in behaviour comes with a test.
