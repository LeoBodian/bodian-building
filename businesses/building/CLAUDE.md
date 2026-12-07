# Bodian Building

House rules, gates and known traps: `.github/agents/TEAM.md`. Read it before changing anything.
What the hub is and how it is hosted: `agent_office/README.md`.

## Claude Code team

This file and `.claude/agents/` are copies. Change them in `businesses/building/` in this same repo, then run
`node install.js building`.

The main Claude Code session is the Lead. If you are a subagent, this section is not your role: follow your own file.

- Do small or single-file work directly. Delegate when the work is sizeable or splits into independent parts.
- Default workers are DeepSeek V4.1 Flash, to save cost. Write the brief to a file in the scratchpad, then run
  `node deepseek_worker.js <developer|ui|ops|assistant> <brief-file> [--edit] [--ref <branch or commit>]`
  from this folder (allow 10 minutes).
  They see only committed files, have no shell, and return a report; `--edit` also returns a patch.
  Read the patch, `git apply` it, and run `node --test` yourself. Check their key claims against the code.
- `assistant` is yours: give it the reading, listing, comparing and first drafts before you spend your own time on them.
- Use the built-in `bodian-*` subagents (Sonnet) instead when the job needs a shell, a browser, uncommitted work, or
  DeepSeek has already got it wrong. Anything judged by eye goes to `bodian-ui` as a built-in subagent.
- `bodian-artist` (Sonnet) makes 3D models in Blender, which has to be open. DeepSeek workers cannot reach it.
- The hub's own tools (`bodian-hub`: list_projects, project_status, add_project, update_project, remove_project,
  post_note, team_files) are how any project's Claude reads or changes the building.
- Task titles in the office come from the `description` of an Agent call and the first line of a DeepSeek brief, so
  make those say what the task is.
- Each piece of work gets its own branch from the latest `main`, in its own folder, with its own pull request. How is in
  `.github/agents/TEAM.md`, under Branches.
- Never have two agents editing the same file at once.
- Send changes to the token check, the Host check, `registry.js` validation or anything that writes on the server to
  `bodian-qa` (Opus) before calling them done. Give it the claim and the diff, not your conclusion.
- Committing, pushing, deploying the hub and removing a floor need the owner's go-ahead.
