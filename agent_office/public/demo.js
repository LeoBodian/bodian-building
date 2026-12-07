// A made-up working day for ?demo=1, in the same shape the server sends. It never reaches the server or the log.
const MODELS = {
  deepseek: { family: "deepseek", name: "DeepSeek V4.1 Flash", confirmed: true },
  opus: { family: "opus", name: "Opus 5.5", confirmed: true },
  sonnet: { family: "sonnet", name: "Sonnet 5.5", confirmed: true },
  fable: { family: "fable", name: "Fable 5.2", confirmed: true },
};
// role, title, model, start second, seconds of work, how it ends
const SCRIPT = {
  laundry: [
    ["billing", "Example: check the refund rounding", "deepseek", 2, 30, "done"],
    ["ui", "Example: tidy the receipt layout", "deepseek", 4, 44, "done"],
    ["visitor", "Example: plan the new report", "fable", 7, 26, "done"],
    ["chat", "Example: reword the welcome reply", "deepseek", 12, 30, "done"],
    ["firmware", "Example: look into a stuck sensor", "deepseek", 16, 24, "failed"],
    ["developer", "Example: speed up the sign-in page", "deepseek", 19, 34, "done"],
    ["ops", "Example: read the backup log", "deepseek", 22, 30, "done"],
    ["qa", "Example: verify the refund fix", "opus", 34, 26, "done"],
    ["assistant", "Example: list every receipt rule", "deepseek", 9, 40, "done"],
    ["artist", "Example: model a new desk", "sonnet", 26, 34, "done"],
    ["visitor", "Example: search old notes", "sonnet", 30, 26, "done"],
  ],
  witches: [
    ["rules", "Example: check the chain bonus", "deepseek", 3, 40, "done"],
    ["3d", "Example: smooth the arena camera", "sonnet", 6, 44, "done"],
    ["assistant", "Example: list every spell", "deepseek", 8, 24, "done"],
    ["ui", "Example: make the hand easier to read", "sonnet", 12, 36, "done"],
    ["developer", "Example: load an old save", "deepseek", 15, 26, "failed"],
    ["artist", "Example: model a new staff", "sonnet", 20, 34, "done"],
    ["designer", "Example: draft the frost deck", "sonnet", 5, 36, "done"],
    ["writer", "Example: write the witch's intro", "sonnet", 10, 30, "done"],
    ["vfx", "Example: sparkle for a chain of four", "deepseek", 17, 34, "done"],
    ["sound", "Example: pick a cauldron bubble sound", "deepseek", 23, 28, "done"],
    ["tester", "Example: play the first map twice", "deepseek", 28, 30, "failed"],
    ["data", "Example: tabulate card win rates", "deepseek", 31, 26, "done"],
    ["visitor", "Example: search old notes", "sonnet", 30, 26, "done"],
    ["qa", "Example: verify the chain fix", "opus", 44, 20, "done"],
    ["release", "Example: check the store page text", "deepseek", 52, 18, "done"],
  ],
  antfarm: [
    ["developer", "Example: dig a faster tunnel", "deepseek", 4, 30, "done"],
    ["qa", "Example: check every tunnel connects", "opus", 30, 24, "done"],
  ],
  beehive: [
    ["designer", "Example: draw the new honey jar label", "sonnet", 3, 34, "done"],
    ["writer", "Example: write the shop page", "sonnet", 12, 28, "done"],
  ],
  treehouse: [
    ["developer", "Example: build the rope ladder app", "deepseek", 6, 32, "done"],
    ["ui", "Example: make the map easier to read", "deepseek", 14, 28, "failed"],
  ],
  burrow: [
    ["writer", "Example: tidy the winter stores list", "deepseek", 5, 30, "done"],
  ],
  hub: [
    ["developer", "Example: refuse a team of ten", "deepseek", 5, 30, "done"],
    ["ui", "Example: light the building's windows", "deepseek", 9, 40, "done"],
    ["ops", "Example: read the hosted hub's log", "deepseek", 14, 22, "done"],
    ["qa", "Example: try the tools without a token", "opus", 40, 24, "done"],
  ],
};
// The building of the demo: role, name on the desk, usual model.
const member = ([role, name, model = "deepseek", dept]) => ({ role, name, job: "", model, ...(dept ? { dept } : {}) });
const FLOORS = [
  { id: "laundry", name: "Suds & Co.", about: "Example floor: a laundry", theme: "laundry", team: [["developer", "Developer"], ["assistant", "Assistant"], ["qa", "QA", "opus"], ["billing", "Billing"], ["chat", "Chat"], ["ui", "UI"], ["artist", "Artist", "sonnet"], ["firmware", "Firmware"], ["ops", "Ops"]].map(member) },
  // This one has departments, the way a full studio would: each is an area of the floor with its name on a sign.
  { id: "witches", name: "Moonlit Games", about: "Example floor, with departments", theme: "witches", team: [
    ["designer", "Designer", "sonnet", "Design"], ["writer", "Writer", "sonnet", "Design"], ["level", "Level", "deepseek", "Design"],
    ["developer", "Developer", "deepseek", "Code"], ["rules", "Rules", "deepseek", "Code"], ["ui", "UI", "deepseek", "Code"], ["3d", "3D", "deepseek", "Code"], ["ai", "AI", "deepseek", "Code"],
    ["artist", "Artist", "sonnet", "Art"], ["art-director", "Art Director", "sonnet", "Art"], ["vfx", "VFX", "deepseek", "Art"],
    ["sound", "Sound", "deepseek", "Audio"],
    ["qa", "QA", "opus", "Quality"], ["tester", "Tester", "deepseek", "Quality"],
    ["release", "Release", "deepseek", "Release"], ["marketing", "Marketing", "deepseek", "Release"], ["data", "Data", "deepseek", "Release"],
  ].map(member) },
  { id: "antfarm", name: "Tunnel Works", about: "Example floor: an ant farm", theme: "antfarm", team: [["developer", "Developer"], ["qa", "QA", "opus"]].map(member) },
  { id: "beehive", name: "Honeycomb Studio", about: "Example floor: a beehive", theme: "beehive", team: [["designer", "Designer", "sonnet"], ["writer", "Writer", "sonnet"]].map(member) },
  { id: "treehouse", name: "Canopy Apps", about: "Example floor: a treehouse", theme: "treehouse", team: [["developer", "Developer"], ["ui", "UI"]].map(member) },
  { id: "burrow", name: "Warren & Daughters", about: "Example floor: a burrow", theme: "burrow", team: [["writer", "Writer"]].map(member) },
  { id: "hub", name: "Bodian Building", about: "Example floor: the building's own team", theme: "hub", team: [["developer", "Developer"], ["assistant", "Assistant"], ["qa", "QA", "opus"], ["ui", "UI"], ["ops", "Ops"], ["artist", "Artist", "sonnet"]].map(member) },
];
const KINDS = ["read", "search", "edit", "think", "shell", "edit", "read"];
const TOOLS = { read: "Read", search: "Grep", edit: "Edit", shell: "Bash", think: "" };
const LOOP = 75;

export const demoState = (started, now) => ({
  hub: "",
  floors: FLOORS.map((floor) => ({
    ...floor, createdAt: 0, offline: false, state: day(SCRIPT[floor.id], started, now),
    notes: floor.id === "hub" ? [{ at: started, by: "Lead", text: "Example: a note an AI pinned to this floor's board" }] : [],
  })),
});

function day(script, started, now) {
  const t = ((now - started) / 1000) % LOOP;
  const base = now - t * 1000;
  const tasks = [];
  script.forEach(([role, title, model, start, span, end], i) => {
    if (t < start) return;
    const status = t < start + 2 ? "assigned" : (t < start + span ? "working" : end);
    const live = status === "assigned" || status === "working";
    const steps = Math.floor((Math.min(t, start + span) - start) / 3);
    const activity = [];
    for (let n = 0; n <= steps; n += 1) {
      const kind = KINDS[(n + i) % KINDS.length];
      if (kind !== "think") activity.push({ id: `${i}-${n}`, tool: TOOLS[kind], kind, target: "example/file.js", at: base + (start + n * 3) * 1000, ok: n < steps || !live ? true : null });
    }
    const kind = KINDS[(steps + i) % KINDS.length];
    tasks.push({
      id: `demo-${Math.floor((now - started) / 1000 / LOOP)}-${i}`, engine: model === "deepseek" ? "worker" : "subagent", role, agentType: role === "visitor" ? "general-purpose" : role, title,
      model: MODELS[model], status, startedAt: base + start * 1000, lastAt: now, endedAt: live ? null : base + (start + span) * 1000,
      doing: status === "working" ? { kind, tool: TOOLS[kind], target: kind === "think" ? "" : "example/file.js" } : null,
      toolCount: activity.length, details: {}, activity: activity.slice(-12),
    });
  });
  const live = (task) => task.endedAt === null;
  tasks.sort((a, b) => Number(live(b)) - Number(live(a)) || b.startedAt - a.startedAt);
  const active = tasks.filter(live).length;
  return {
    lead: { status: t < 1.5 ? "thinking" : (active ? "supervising" : "needs-owner"), model: MODELS.opus, doing: null, lastAt: now, activity: [] },
    tasks, lastEventAt: now,
    counts: { active, done: tasks.filter((x) => x.status === "done").length, problems: tasks.filter((x) => x.status === "failed").length },
  };
}
