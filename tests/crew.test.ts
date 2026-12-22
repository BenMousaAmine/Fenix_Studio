import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { GUIDES_DIR, sceneGuides } from "../kit/catalog/guides.ts";
import { sceneKinds } from "../kit/scenes/index.ts";
import { launch, ownDesk, readEvents, sharedDesk } from "../studio/lib/crew/launch.ts";
import { LOOK_NAMES as KIT_LOOKS } from "../kit/theme/looks/index.ts";
import { parsePlan } from "../kit/plan/schema.ts";
import { ideaOf, missingCast, readMarks, setAside } from "../studio/lib/crew/idea.ts";
import { borrowed, ownShare, pastVideos, recall } from "../studio/lib/crew/originality.ts";
import { chooseLook, forgetLook, LOOK_NAMES, planLook, readLook } from "../studio/lib/crew/looks.ts";
import { CHAINS, decideLook, defects, deskOf, halt, judge, modelCast, notesFile, readCrew, readJudgement, route, serve, turn, waves, work, type Crew, type Tally } from "../studio/lib/crew/pipeline.ts";
import { builtins, ROLES, takes, together, type Role, type RoleContext } from "../studio/lib/crew/roles.ts";

const FAKE = fileURLToPath(new URL("./fixtures/fake-claude.mjs", import.meta.url));
process.env["FENIX_CLAUDE"] = FAKE;

const CONTEXT: RoleContext = { locale: "it", project: { id: "demo", title: "Demo", brief: "Dentro una torcia LED", language: "it", kind: "3d", duration: 15 }, scenario: true, narrated: false };

const Call = (line: string): { message: string; model: string; system: string; tools: string; resume: string | null } => JSON.parse(line);

function fake(id: string, writes: readonly string[], asked = true, model = "sonnet"): Role {
  return { id, model, asked, fixes: [], tools: ["Read", "Write", "Bash(node x *)"], addDirs: [], reads: [], writes, guides: () => [], system: () => `You are the ${id}.` };
}

async function crew(t: TestContext, roles: readonly Role[], chain: Crew["chain"]): Promise<Crew> {
  await chmod(FAKE, 0o755);
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-crew-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { root: dir, dir, roles: Object.fromEntries(roles.map((role) => [role.id, role])), chain, context: CONTEXT };
}

async function calls(dir: string): Promise<ReturnType<typeof Call>[]> {
  return (await readFile(path.join(dir, "calls.jsonl"), "utf8")).split("\n").filter(Boolean).map(Call);
}

test("every department names guides that exist and tools it may use", async () => {
  for (const role of Object.values(ROLES)) {
    for (const kind of ["3d", "footage"] as const) {
      const context: RoleContext = { ...CONTEXT, project: CONTEXT.project && { ...CONTEXT.project, kind } };
      const system = role.system(context);
      const guides = role.guides(context);
      assert.ok(guides.length > 0 || role.id === "viewer", role.id);
      for (const guide of guides) {
        assert.ok(system.includes(`docs/guides/${guide}`), `${role.id} does not read ${guide}`);
        assert.ok((await stat(path.join(GUIDES_DIR, guide))).isFile());
      }
      assert.ok(!system.includes("plan-guide.md"), role.id);
    }
    assert.ok(builtins(role).every((tool) => /^[A-Za-z]+$/.test(tool)));
    assert.ok(role.model.length > 0);
  }
  assert.deepEqual(builtins(ROLES.director), ["Read", "Edit", "Write", "Glob", "Grep", "Bash"]);
  assert.deepEqual(CHAINS["3d"], [["writer"], ["art-director", "modeller"], ["director"], ["cinematographer"], ["critic"]]);
  assert.deepEqual(CHAINS.footage, [["writer"], ["art-director"], ["colorist"], ["director"], ["cinematographer"], ["critic"]]);
  for (const step of Object.values(CHAINS).flat()) for (const a of step) for (const b of step) if (a !== b) assert.ok(together(ROLES[a as keyof typeof ROLES], ROLES[b as keyof typeof ROLES]), `${a} and ${b} write the same files`);
  assert.equal(ROLES.modeller.asked, true);
  assert.ok(!ROLES.director.tools.some((tool) => tool.includes("cad")) && !ROLES.director.system(CONTEXT).includes("build123d"));
  assert.equal(ROLES.cinematographer.model, "sonnet");
  assert.equal(takes(ROLES.cinematographer, "motion", "few_3d_shots") && takes(ROLES.cinematographer, "composition", "empty_band"), true);
  assert.ok(!ROLES.cinematographer.tools.includes("Write"));
});

test("the director of a video without footage reads short guides", async () => {
  const size = async (file: string): Promise<number> => (await stat(file)).size;
  const guides = ROLES.director.guides(CONTEXT);
  const read = (await Promise.all(guides.map((guide) => size(path.join(GUIDES_DIR, guide))))).reduce((sum, bytes) => sum + bytes, 0);
  assert.ok(read < 14_000);
});

test("the scene lists in docs/guides come from the catalog and are up to date", async () => {
  const guides = sceneGuides();
  for (const [name, text] of Object.entries(guides)) assert.equal(await readFile(path.join(GUIDES_DIR, name), "utf8"), text, `run fenix guides: ${name} is stale`);
  for (const kind of sceneKinds.keys()) assert.ok(guides["scenes.md"]?.includes(`- \`${kind}\` `), kind);
  assert.ok(!guides["scenes-3d.md"]?.includes("`checklist-card`"));
  assert.ok(guides["scenes-3d.md"]?.includes("`assembly-3d`"));
});

test("departments work together only when they write different files", () => {
  assert.equal(together(fake("a", ["models/"]), fake("b", ["grade.json"])), true);
  assert.equal(together(fake("a", ["models/"]), fake("b", ["models/torch.py"])), false);
  assert.equal(together(fake("a", ["plan.json"]), fake("b", ["plan.json"])), false);
  assert.equal(together(fake("a", ["plan.json"]), fake("a", ["look.md"])), false);
});

test("a launch passes model, tools and system prompt, and reports what it cost", async (t) => {
  const { dir } = await crew(t, [], []);
  const desk = ownDesk(dir, "modeller");
  const running = await launch({ desk, cwd: dir, message: JSON.stringify({ text: "fatto" }), system: "You are a test.", model: "sonnet", tools: ["Read", "Bash(node x *)"], builtins: ["Read", "Bash"], addDirs: [] });
  await assert.rejects(launch({ desk, cwd: dir, message: "again", system: "", model: "sonnet", tools: [], builtins: [], addDirs: [] }), /busy/);
  const outcome = await running.done;
  assert.deepEqual({ ...outcome, seconds: 0 }, { ok: true, text: "fatto", seconds: 0, first: 1110, context: 1115, input: 110, cached: 1000, output: 5, cost: 0.01 });
  const [call] = await calls(dir);
  assert.deepEqual({ model: call?.model, system: call?.system, tools: call?.tools, resume: call?.resume }, { model: "sonnet", system: "You are a test.", tools: "Read,Bash", resume: null });
  assert.deepEqual((await readEvents(desk)).map((event) => event.kind), ["user", "text", "result"]);
  assert.equal(JSON.parse(await readFile(desk.job, "utf8")).status, "done");
  const again = await launch({ desk, cwd: dir, message: "more", system: "You are a test.", model: "sonnet", tools: [], builtins: [], addDirs: [] });
  assert.equal((await again.done).first, null);
  assert.match((await calls(dir))[1]?.resume ?? "", /^fake-/);
});

test("two departments launched together on different files both finish", async (t) => {
  const team = await crew(t, [fake("modeller", ["models/"], true, "opus"), fake("colorist", ["grade.json"])], [["modeller", "colorist"]]);
  const [a, b] = await Promise.all([
    turn(team, "modeller", { message: JSON.stringify({ mark: "a.started", wait: "b.started", write: "model.txt", text: "modello pronto" }) }),
    turn(team, "colorist", { message: JSON.stringify({ mark: "b.started", wait: "a.started", write: "grade.txt", text: "colore pronto" }) }),
  ]);
  const [first, second] = await Promise.all([a.done, b.done]);
  assert.equal(first.ok && second.ok, true);
  assert.equal(await readFile(path.join(team.dir, "model.txt"), "utf8"), "opus\n");
  assert.equal(await readFile(path.join(team.dir, "grade.txt"), "utf8"), "sonnet\n");
  const state = await readCrew(team.dir);
  assert.deepEqual(state?.chain, [["modeller", "colorist"]]);
  for (const id of ["modeller", "colorist"]) {
    const tally: Tally | undefined = state?.roles[id];
    assert.deepEqual({ status: tally?.status, runs: tally?.runs, input: tally?.input, cached: tally?.cached, output: tally?.output, first: tally?.first, cost: tally?.cost }, { status: "done", runs: 1, input: 110, cached: 1000, output: 5, first: 1110, cost: 0.01 });
    assert.ok((await stat(ownDesk(team.dir, id).session)).isFile());
  }
  assert.equal(await readFile(notesFile(team.dir, "modeller"), "utf8"), "modello pronto\n");
  assert.equal(await readFile(notesFile(team.dir, "colorist"), "utf8"), "colore pronto\n");
});

test("requests go to the departments that can take them, in waves that never share a file", async (t) => {
  const team = await crew(t, [fake("director", ["plan.json"], false), fake("modeller", ["models/"]), fake("painter", ["models/paint/"]), fake("colorist", ["grade.json"]), fake("writer", ["scenario.json"], false)], [["director"]]);
  const asks = [
    { to: "modeller", ask: "a" },
    { to: "colorist", ask: "b" },
    { to: "painter", ask: "c" },
  ];
  assert.deepEqual(
    waves(team, asks).map((wave) => wave.map((request) => request.to)),
    [["modeller", "colorist"], ["painter"]],
  );
  await mkdir(path.join(team.dir, "crew"), { recursive: true });
  await writeFile(path.join(team.dir, "crew", "requests.json"), JSON.stringify([{ to: "writer", ask: "x" }, { to: "director", ask: "y" }, { to: "nobody", ask: "z" }]));
  assert.deepEqual(await serve(team, "director"), []);
});

test("the director asks two departments, the chain runs them and brings back their notes", async (t) => {
  const team = await crew(t, [fake("director", ["plan.json", "crew/requests.json"], false, "opus"), fake("modeller", ["models/"]), fake("colorist", ["grade.json"])], [["director"]]);
  const requests = [
    { to: "modeller", ask: JSON.stringify({ mark: "a.started", wait: "b.started", write: "model.txt", text: "torcia modellata" }) },
    { to: "colorist", ask: JSON.stringify({ mark: "b.started", wait: "a.started", write: "grade.txt", text: "pelle corretta" }) },
  ];
  const running = await work(team, "director", { message: JSON.stringify({ requests, text: "chiedo aiuto" }) });
  const outcome = await running.done;
  assert.equal(outcome.ok, true);
  const made = await calls(team.dir);
  assert.equal(made.length, 4);
  assert.match(made[0]?.system ?? "", /crew\/requests\.json/);
  assert.match(made[0]?.system ?? "", /modeller \(writes models\/\)/);
  assert.match(made[3]?.message ?? "", /modeller:\ntorcia modellata/);
  assert.match(made[3]?.message ?? "", /colorist:\npelle corretta/);
  assert.match(made[3]?.resume ?? "", /^fake-/);
  await assert.rejects(stat(path.join(team.dir, "crew", "requests.json")));
  const state = await readCrew(team.dir);
  assert.equal(state?.roles["director"]?.runs, 2);
  assert.equal(state?.roles["modeller"]?.runs, 1);
  assert.equal(state?.phase, 0);
});

test("a department that stops is marked failed and the chain does not go on", async (t) => {
  const team = await crew(t, [fake("director", ["plan.json"], false), fake("modeller", ["models/"])], [["director"]]);
  const running = await work(team, "director", { message: JSON.stringify({ fail: true, requests: [{ to: "modeller", ask: "x" }] }) });
  assert.equal((await running.done).ok, false);
  assert.equal((await readCrew(team.dir))?.roles["director"]?.status, "failed");
  assert.equal((await calls(team.dir)).length, 1);
});

test("old projects keep their desks, new ones get one per department", async (t) => {
  const { dir } = await crew(t, [], []);
  assert.deepEqual(deskOf(dir, "director"), ownDesk(dir, "director"));
  assert.deepEqual(deskOf(dir, "writer"), ownDesk(dir, "writer"));
  await mkdir(path.join(dir, "agent"), { recursive: true });
  await mkdir(path.join(dir, "scenario", "agent"), { recursive: true });
  await writeFile(path.join(dir, "agent", "events.jsonl"), "");
  await writeFile(path.join(dir, "scenario", "agent", "events.jsonl"), "");
  assert.deepEqual(deskOf(dir, "director"), sharedDesk(dir));
  assert.deepEqual(deskOf(dir, "writer"), sharedDesk(path.join(dir, "scenario")));
  assert.equal(deskOf(dir, "director").job, path.join(dir, "job.json"));
});

test("a department takes only the defects it can act on", () => {
  assert.equal(takes(ROLES.director, "story", null), true);
  assert.equal(takes(ROLES.director, "composition", "face_big"), true);
  assert.equal(takes(ROLES.director, "composition", "empty_band"), false);
  assert.equal(takes(ROLES.director, "composition", null), false);
  assert.equal(takes(ROLES.critic, "story", null), false);
});

test("the critic judges blind first, and only what a department can fix goes back to it", async (t) => {
  const director: Role = { ...fake("director", ["plan.json"], false, "opus"), fixes: ["story", "typography/text_short"] };
  const team: Crew = { ...(await crew(t, [director, fake("critic", ["critique.json"], false)], [["director"], ["critic"]])), inspect: async () => "look/look-01.jpg" };
  const review = {
    issues: [
      { area: "composition", code: "empty_band", value: 63, target: "≤ 25%", owner: "cinematographer", level: "block", at: 1.9 },
      { area: "typography", code: "text_short", value: 2, target: "0", owner: "director", level: "warn" },
    ],
  };
  await writeFile(path.join(team.dir, "review.json"), JSON.stringify(review));
  const bad = { blind: "Come si monta un drone", first_look: ["metà bassa vuota"], brief_match: false, match_why: "Il brief parla di una torcia.", scores: { story: 30 }, defects: [{ owner: "director", area: "story", at: 12.7, level: "block", see: "La frase finale dura mezzo secondo.", change: "Tienila due secondi." }, { owner: "modeller", area: "subject", at: 4, level: "block", see: "Solo cilindri.", change: "Aggiungi la zigrinatura." }, { owner: "director", area: "story", at: 2, level: "warn", see: "Titolo lungo.", change: "" }], summary: "Da rifare." };
  const good = { ...bad, brief_match: true, defects: [], summary: "Va bene." };
  await writeFile(
    path.join(team.dir, "fake.json"),
    JSON.stringify([
      { match: "Step one", once: true, files: { "critique.json": { blind: bad.blind, first_look: bad.first_look } }, text: bad.blind },
      { match: "Step two", once: true, files: { "critique.json": bad }, text: "bocciato" },
      { match: "Step two", files: { "critique.json": good }, text: "promosso" },
    ]),
  );
  const judgement = await judge(team, "Dentro una torcia LED");
  const made = await calls(team.dir);
  assert.deepEqual(
    made.map((call) => [call.system.includes("You are the critic") ? "critic" : "director", call.resume === null]),
    [["critic", true], ["critic", false], ["director", true], ["critic", true], ["critic", false]],
  );
  assert.ok(!made[0]?.message.includes("torcia") && !made[0]?.system.includes("torcia"));
  assert.match(made[1]?.message ?? "", /Dentro una torcia LED/);
  assert.match(made[2]?.message ?? "", /Come si monta un drone/);
  assert.match(made[2]?.message ?? "", /at 12\.7 s: La frase finale dura mezzo secondo\. Change: Tienila due secondi\./);
  assert.ok(!made[2]?.message.includes("zigrinatura") && !made[2]?.message.includes("empty band") && !made[2]?.message.includes("Titolo lungo"));
  assert.equal(judgement?.rounds, 1);
  assert.deepEqual(judgement?.sent.map((item) => [item.owner, item.round, item.defects.length]), [["director", 1, 2]]);
  assert.deepEqual(judgement?.open, []);
  assert.deepEqual(judgement?.waiting.map((item) => item.owner), ["cinematographer"]);
  assert.deepEqual(await readJudgement(team.dir), judgement);
  const state = await readCrew(team.dir);
  assert.equal(state?.roles["critic"]?.runs, 4);
  assert.equal(state?.roles["director"]?.runs, 1);
});

test("the judging stops after two rounds and says what is left", async (t) => {
  const director: Role = { ...fake("director", ["plan.json"], false), fixes: ["story"] };
  const team: Crew = { ...(await crew(t, [director, fake("critic", ["critique.json"], false)], [["director"], ["critic"]])), inspect: async () => "look/look-01.jpg" };
  const stubborn = { blind: "x", brief_match: true, defects: [{ owner: "director", area: "story", at: 1, level: "block", see: "Non si capisce.", change: "Riscrivi." }] };
  await writeFile(path.join(team.dir, "fake.json"), JSON.stringify([{ match: "Step", files: { "critique.json": stubborn } }]));
  const judgement = await judge(team, "brief");
  assert.equal(judgement?.rounds, 2);
  assert.equal(judgement?.sent.length, 2);
  assert.deepEqual(judgement?.open.map((item) => item.owner), ["director"]);
  assert.equal((await calls(team.dir)).length, 8);
  const fixes = async (): Promise<(string | null)[]> => (await calls(team.dir)).filter((call) => call.message.includes("These defects are yours")).map((call) => call.resume);
  assert.notEqual((await fixes())[1], null);
  const ledger = JSON.parse(await readFile(path.join(team.dir, "crew.json"), "utf8")) as { roles: Record<string, { context: number }> };
  ledger.roles["director"]!.context = 90_000;
  await writeFile(path.join(team.dir, "crew.json"), JSON.stringify(ledger));
  await judge(team, "brief");
  assert.deepEqual((await fixes()).slice(2), [null, null]);
  assert.deepEqual([...route(team, []).send], []);
});

test("without a sheet to look at there is no judgement", async (t) => {
  const team: Crew = { ...(await crew(t, [fake("critic", ["critique.json"], false)], [["critic"]])), inspect: async () => null };
  assert.equal(await judge(team, "brief"), null);
});

async function story(dir: string, look: unknown = { mood: "warm light" }): Promise<void> {
  await writeFile(path.join(dir, "scenario.json"), JSON.stringify({ beats: [{ from: 0, to: 2 }], look }));
}

test("Studio knows the same looks as the kit, and writes them the way a plan wants", () => {
  assert.deepEqual(LOOK_NAMES, KIT_LOOKS);
  const look = planLook({ preset: "warm", mode: null, background: null, accent: "#1D4A29" });
  assert.deepEqual(look, { preset: "warm", accent: "#1D4A29" });
  assert.equal(parsePlan({ version: 1, title: "t", duration: 1, look, shots: [{ at: 0, layout: "full", scene: "a" }] }).look?.preset, "warm");
});

test("the art director proposes once there is a story, and only if nobody decided before", async (t) => {
  const team = await crew(t, [ROLES["art-director"]], [["art-director"]]);
  const rules = [{ match: "Choose the look", files: { "crew/look.json": { preset: "warm" }, "crew/look.md": "A plant lives at home.\nNot technical." } }];
  await mkdir(path.join(team.dir, "crew"), { recursive: true });
  await writeFile(path.join(team.dir, "fake.json"), JSON.stringify(rules));
  assert.equal(await decideLook(team), null);
  await story(team.dir);
  const running = await decideLook(team);
  assert.ok(running);
  await running.done;
  assert.deepEqual(await readLook(team.dir), { by: "art-director", current: { preset: "warm", mode: null, background: null, accent: null }, proposed: "warm", why: "A plant lives at home.\nNot technical." });
  assert.equal(await decideLook(team), null);
  assert.equal((await calls(team.dir)).length, 1);
  assert.equal((await readCrew(team.dir))?.roles["art-director"]?.status, "done");
});

test("the choice of the person wins over the proposal and can be taken back", async (t) => {
  const { dir } = await crew(t, [], []);
  await story(dir);
  await mkdir(path.join(dir, "crew"), { recursive: true });
  await writeFile(path.join(dir, "crew", "look.json"), JSON.stringify({ preset: "warm", accent: "#1D4A29" }));
  await chooseLook(dir, { accent: "#5B1038" });
  assert.deepEqual((await readLook(dir)).current, { preset: "warm", mode: null, background: null, accent: "#5B1038" });
  await chooseLook(dir, { preset: "technical" });
  const chosen = await readLook(dir);
  assert.deepEqual([chosen.by, chosen.proposed, chosen.current], ["person", "warm", { preset: "technical", mode: null, background: null, accent: null }]);
  await forgetLook(dir);
  assert.equal((await readLook(dir)).by, "art-director");
});

test("an old scenario keeps the colours it had, and a broken proposal counts for nothing", async (t) => {
  const { dir } = await crew(t, [], []);
  await story(dir, { mode: "light", background: "#F3E8D6", accent: "#C96F4A", mood: "warm" });
  await mkdir(path.join(dir, "crew"), { recursive: true });
  await writeFile(path.join(dir, "crew", "look.json"), JSON.stringify({ preset: "brutal" }));
  assert.deepEqual(await readLook(dir), { by: "scenario", current: { preset: null, mode: "light", background: "#F3E8D6", accent: "#C96F4A" }, proposed: null, why: "" });
  await writeFile(path.join(dir, "crew", "look.json"), "{");
  assert.equal((await readLook(dir)).by, "scenario");
});

test("the director is told the look and does not choose it, the writer gives only a mood", () => {
  const look = { pick: { preset: "technical" as const, mode: null, background: null, accent: null }, chosen: true };
  const told = ROLES.director.system({ ...CONTEXT, look });
  assert.ok(told.includes('put exactly "look": {"preset":"technical"} in plan.json and no "color" in any scene'));
  assert.ok(told.includes("decided by the person"));
  assert.ok(ROLES.director.system(CONTEXT).includes("pick the preset that fits the subject"));
  assert.ok(!ROLES.writer.system(CONTEXT).includes("#RRGGBB"));
  assert.ok(takes(ROLES["art-director"], "colour", null) && takes(ROLES["art-director"], "typography", "fonts_many") && !takes(ROLES["art-director"], "typography", null));
});

const scenes = (uses: readonly string[], props: Readonly<Record<string, unknown>> = {}): object => ({ duration: uses.length, scenes: Object.fromEntries(uses.map((use, i) => [`s${i}`, { use, props }])), shots: uses.map((_, i) => ({ at: i, layout: "full", scene: `s${i}` })) });

async function write(dir: string, files: Readonly<Record<string, unknown>>): Promise<void> {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content));
  }
}

test("the writer of a 3D video is asked for an idea, not for scenes, and knows what was already used", async () => {
  const system = ROLES.writer.system({ ...CONTEXT, past: ['- "Dentro una torcia": una torcia si apre'] });
  assert.ok(system.includes('"idea"') && system.includes('"cast"') && system.includes("una torcia si apre"));
  assert.ok(!system.includes("fenix/<scene kind>") && !ROLES.writer.guides(CONTEXT).some((guide) => guide.includes("scenes")));
  assert.ok(ROLES.writer.system({ ...CONTEXT, project: CONTEXT.project && { ...CONTEXT.project, kind: "footage" } }).includes("fenix/<scene kind>"));
  assert.ok(!(await readFile(path.join(GUIDES_DIR, "writer-3d.md"), "utf8")).includes("fenix/"));
  assert.ok(ROLES.director.system(CONTEXT).includes("Never put a ready scene"));
});

test("past videos are remembered by their idea, opening and ending, without the one being made", async (t) => {
  const { dir } = await crew(t, [], []);
  await write(dir, {
    "one/project.json": {}, "one/scenario.json": { title: "Uno", idea: { image: "sedie che spariscono" }, beats: [{ see: "un cerchio di sedie" }, { see: "una sedia vuota" }] }, "one/plan.json": scenes(["title-3d", "object-3d", "headline"]),
    "two/project.json": {}, "two/scenario.json": { title: "Due", pitch: "una campana", beats: [] },
    "me/project.json": {}, "me/scenario.json": { title: "Io", pitch: "x" },
    "empty/project.json": {},
  });
  const past = await pastVideos(dir, "me");
  assert.deepEqual(past.map((item) => item.id).sort(), ["one", "two"]);
  assert.ok(recall(past).some((line) => line.includes("sedie che spariscono") && line.includes("un cerchio di sedie") && line.includes("una sedia vuota")));
});

test("a video made of ready scenes, or built like another one, is sent back", () => {
  const ready = JSON.parse(JSON.stringify(scenes(["title-3d", "object-3d", "exploded-3d", "headline"])));
  assert.equal(ownShare(ready), 0);
  const past = [{ id: "a", title: "Vecchio", idea: "", opening: "", ending: "", kinds: ["title-3d", "object-3d", "exploded-3d", "phone-3d"] }];
  assert.equal(borrowed(ready, past).length, 2);
  const own = JSON.parse(JSON.stringify(scenes(["stage-3d", "stage-3d"], { actors: { chair: { model: "models/chair" } } })));
  assert.equal(ownShare(own), 1);
  assert.deepEqual(borrowed(own, [{ ...past[0]!, kinds: ["stage-3d"] }]), []);
  assert.equal(ownShare(JSON.parse(JSON.stringify(scenes(["stage-3d"], { actors: { a: { shape: "box" } } })))), 0);
});

test("the critic's word on the idea becomes a defect of the director", async (t) => {
  const { dir } = await crew(t, [], []);
  await write(dir, { "scenario.json": { idea: { image: "sedie musicali", rule: "una in meno" } }, "critique.json": { idea_seen: false, idea_why: "si vede un anello" }, "plan.json": scenes(["stage-3d"], { actors: { chair: { model: "models/chair" } } }) });
  const found = await defects(dir, "", []);
  assert.deepEqual(found.map((item) => [item.owner, item.area, item.level]), [["director", "originality", "block"]]);
  assert.ok(found[0]!.text.includes("sedie musicali") && found[0]!.text.includes("un anello"));
  assert.deepEqual(await defects(dir, ""), []);
  assert.ok(takes(ROLES.director, "originality", null));
});

test("only the objects of the cast that are missing are modelled", async (t) => {
  const team = await crew(t, [fake("modeller", ["models/"])], [["modeller"]]);
  assert.equal(await missingCast(team.dir), null);
  await write(team.dir, { "scenario.json": { idea: { image: "x" }, cast: [{ name: "chair" }, { name: "pawn" }] }, "models/chair/parts.json": {}, "models/orrery/parts.json": {} });
  assert.deepEqual(await missingCast(team.dir), ["pawn"]);
  await (await modelCast(team))?.done;
  const [call] = await calls(team.dir);
  assert.ok(call?.message.includes("pawn") && !call.message.includes("chair"));
  await write(team.dir, { "models/pawn/parts.json": {} });
  assert.equal(await modelCast(team), null);
});

test("a new idea puts the old edit aside once, and the same idea leaves it alone", async (t) => {
  const { dir } = await crew(t, [], []);
  await write(dir, { "scenario.json": { idea: { image: "planetario" } }, "plan.json": "{}", "decisions.json": "[]" });
  assert.equal(await setAside(dir, new Date("2026-12-20T21:00:00Z")), true);
  await assert.rejects(stat(path.join(dir, "plan.json")));
  assert.ok((await stat(path.join(dir, "previous", "2026-12-20T21-00-00", "plan.json"))).isFile());
  await write(dir, { "plan.json": "{}" });
  assert.equal(await setAside(dir, new Date()), false);
  assert.equal((await readMarks(dir)).made, "planetario");
  await write(dir, { "scenario.json": { idea: { image: "sedie" } } });
  assert.equal(await ideaOf(dir), "sedie");
  assert.equal(await setAside(dir, new Date("2026-12-21T09:00:00Z")), true);
});

test("when the idea changes the departments at work stop, the writer goes on", async (t) => {
  const team = await crew(t, [fake("director", ["a"]), fake("writer", ["b"])], [["writer"], ["director"]]);
  const running = await Promise.all(["director", "writer"].map((id) => turn(team, id, { message: JSON.stringify({ wait: `go-${id}` }) })));
  assert.deepEqual(await halt(team, ["writer"]), ["director"]);
  assert.equal((await running[0]!.done).ok, false);
  await writeFile(path.join(team.dir, "go-writer"), "");
  assert.equal((await running[1]!.done).ok, true);
  assert.deepEqual(await halt(team, []), []);
});

test("the look is chosen again for a new idea, unless the person chose it", async (t) => {
  const team = await crew(t, [fake("art-director", ["crew/look.json"])], [["art-director"]]);
  await write(team.dir, { "scenario.json": { beats: [{}], idea: { image: "planetario" } }, "crew/look.json": { preset: "technical" } });
  await (await decideLook(team))?.done;
  assert.equal((await calls(team.dir)).length, 1);
  assert.equal(await decideLook(team), null);
  await write(team.dir, { "scenario.json": { beats: [{}], idea: { image: "sedie" } } });
  await (await decideLook(team))?.done;
  assert.equal((await calls(team.dir)).length, 2);
  await chooseLook(team.dir, { preset: "warm" });
  await write(team.dir, { "scenario.json": { beats: [{}], idea: { image: "campana" } } });
  assert.equal(await decideLook(team), null);
});
