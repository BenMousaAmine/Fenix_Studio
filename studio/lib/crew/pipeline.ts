import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ideaLine, ideaOf, mark, missingCast, readMarks } from "./idea.ts";
import { launch, ownDesk, sharedDesk, stop, type Desk, type Outcome, type Running } from "./launch.ts";
import { readLook } from "./looks.ts";
import { borrowed, readPlan, type Past } from "./originality.ts";
import { builtins, takes, together, type Registry, type Role, type RoleContext } from "./roles.ts";

const ROUNDS = 2;
const NOTE_LINES = 10;
const LONG = 60_000;

export type Chain = readonly (readonly string[])[];

export const CHAINS: Readonly<Record<"footage" | "3d", Chain>> = {
  footage: [["writer"], ["art-director"], ["colorist"], ["director"], ["cinematographer"], ["critic"]],
  "3d": [["writer"], ["art-director", "modeller"], ["director"], ["cinematographer"], ["critic"]],
};

export interface Crew {
  readonly root: string;
  readonly dir: string;
  readonly roles: Registry;
  readonly chain: Chain;
  readonly context: RoleContext;
  readonly inspect?: () => Promise<string | null>;
  readonly past?: readonly Past[];
}

export interface Ask {
  readonly message: string;
  readonly images?: readonly string[];
  readonly fresh?: boolean;
  readonly extra?: string;
}

const Tally = z.object({
  status: z.enum(["idle", "running", "done", "failed"]),
  model: z.string(),
  runs: z.number(),
  seconds: z.number(),
  first: z.number().nullable(),
  context: z.number(),
  input: z.number(),
  cached: z.number(),
  output: z.number(),
  cost: z.number(),
  startedAt: z.number().nullable(),
});

const CrewFile = z.object({
  chain: z.array(z.array(z.string())),
  phase: z.number().nullable(),
  roles: z.record(z.string(), Tally),
});

const Requests = z.array(z.object({ to: z.string(), ask: z.string().trim().min(1) }));

export type Tally = z.infer<typeof Tally>;
export type CrewFile = z.infer<typeof CrewFile>;
export type Request = z.infer<typeof Requests>[number];

export interface Served {
  readonly to: string;
  readonly ok: boolean;
  readonly notes: string;
}

const crewFile = (dir: string): string => path.join(dir, "crew.json");
const requestsFile = (dir: string): string => path.join(dir, "crew", "requests.json");
export const notesFile = (dir: string, role: string): string => path.join(dir, "crew", "notes", `${role}.md`);

export function deskOf(dir: string, role: string): Desk {
  if (role === "director" && existsSync(path.join(dir, "agent", "events.jsonl"))) return sharedDesk(dir);
  if (role === "writer" && existsSync(path.join(dir, "scenario", "agent", "events.jsonl"))) return sharedDesk(path.join(dir, "scenario"));
  return ownDesk(dir, role);
}

export async function readCrew(dir: string): Promise<CrewFile | null> {
  return readFile(crewFile(dir), "utf8").then(
    (text) => CrewFile.parse(JSON.parse(text)),
    () => null,
  );
}

const queues = new Map<string, Promise<void>>();

function update(crew: Crew, role: Role, change: (tally: Tally) => Tally): Promise<void> {
  const file = crewFile(crew.dir);
  const next = (queues.get(file) ?? Promise.resolve()).then(async () => {
    const current = (await readCrew(crew.dir)) ?? { chain: [], phase: null, roles: {} };
    const empty: Tally = { status: "idle", model: role.model, runs: 0, seconds: 0, first: null, context: 0, input: 0, cached: 0, output: 0, cost: 0, startedAt: null };
    const phase = crew.chain.findIndex((step) => step.includes(role.id));
    const changed: CrewFile = {
      chain: crew.chain.map((step) => [...step]),
      phase: phase < 0 ? current.phase : phase,
      roles: { ...current.roles, [role.id]: change(current.roles[role.id] ?? empty) },
    };
    await writeFile(file, `${JSON.stringify(changed, null, 1)}\n`);
  });
  queues.set(
    file,
    next.catch(() => undefined),
  );
  return next;
}

function roleOf(crew: Crew, id: string): Role {
  const role = crew.roles[id];
  if (!role) throw new Error(`unknown department: ${id}`);
  return role;
}

function colleagues(crew: Crew, id: string): string[] {
  const others = Object.values(crew.roles).filter((role) => role.asked && role.id !== id);
  if (others.length === 0) return [];
  return [
    `Other departments can do work that is theirs: ${others.map((role) => `${role.id} (writes ${role.writes.join(", ")})`).join("; ")}. To ask, write crew/requests.json as [{ "to": "<department>", "ask": "what you need, complete in itself" }] and finish your turn: they work after it and you get their notes. Never do their work yourself.`,
  ];
}

export function brief(role: Role, context: RoleContext, cwd: string, more: readonly string[] = []): string {
  return [role.system(context), `The current folder is ${cwd}.`, ...more].join("\n");
}

export function start(role: Role, context: RoleContext, place: { readonly root: string; readonly cwd: string; readonly desk: Desk }, ask: Ask, more: readonly string[] = []): Promise<Running> {
  return launch({
    desk: place.desk,
    cwd: place.cwd,
    message: ask.message,
    ...(ask.images ? { images: ask.images } : {}),
    ...(ask.fresh ? { fresh: true } : {}),
    system: brief(role, context, place.cwd, [...more, ...(ask.extra ? [ask.extra] : [])]),
    model: role.model,
    tools: role.tools,
    builtins: builtins(role),
    addDirs: role.addDirs.map((dir) => path.join(place.root, dir)),
  });
}

async function leaveNotes(crew: Crew, id: string, since: number, outcome: Outcome): Promise<void> {
  const file = notesFile(crew.dir, id);
  const written = await stat(file).then(
    (info) => info.mtimeMs >= since,
    () => false,
  );
  const lines = outcome.text.split("\n").filter((line) => line.trim());
  if (written || lines.length === 0) return;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${lines.slice(0, NOTE_LINES).join("\n")}\n`);
}

export async function turn(crew: Crew, id: string, ask: Ask): Promise<Running> {
  const role = roleOf(crew, id);
  const since = Date.now();
  const running = await start(role, crew.context, { root: crew.root, cwd: crew.dir, desk: deskOf(crew.dir, id) }, ask, colleagues(crew, id));
  await update(crew, role, (tally) => ({ ...tally, status: "running", model: role.model, startedAt: since }));
  const done = running.done.then(async (outcome) => {
    await leaveNotes(crew, id, since, outcome).catch(() => undefined);
    await update(crew, role, (tally) => ({
      ...tally,
      status: outcome.ok ? "done" : "failed",
      runs: tally.runs + 1,
      seconds: tally.seconds + outcome.seconds,
      first: outcome.first ?? tally.first,
      context: Math.max(tally.context, outcome.context),
      input: tally.input + outcome.input,
      cached: tally.cached + outcome.cached,
      output: tally.output + outcome.output,
      cost: tally.cost + outcome.cost,
      startedAt: null,
    })).catch(() => undefined);
    return outcome;
  });
  return { done };
}

export async function pending(crew: Crew, from: string): Promise<Request[]> {
  const requests = await readFile(requestsFile(crew.dir), "utf8").then(
    (text) => Requests.safeParse(JSON.parse(text)),
    () => null,
  );
  if (!requests?.success) return [];
  return requests.data.filter((request) => request.to !== from && crew.roles[request.to]?.asked === true);
}

export function waves(crew: Crew, requests: readonly Request[]): Request[][] {
  const result: Request[][] = [];
  for (const request of requests) {
    const role = roleOf(crew, request.to);
    const last = result.at(-1);
    if (last && last.every((other) => together(role, roleOf(crew, other.to)))) last.push(request);
    else result.push([request]);
  }
  return result;
}

export async function serve(crew: Crew, from: string): Promise<Served[]> {
  const requests = await pending(crew, from);
  await rm(requestsFile(crew.dir), { force: true });
  const served: Served[] = [];
  for (const wave of waves(crew, requests)) {
    const runs = await Promise.all(wave.map(async (request) => ({ request, running: await turn(crew, request.to, { message: request.ask }) })));
    for (const { request, running } of runs) {
      const outcome = await running.done;
      const notes = await readFile(notesFile(crew.dir, request.to), "utf8").catch(() => "");
      served.push({ to: request.to, ok: outcome.ok, notes: notes.trim() });
    }
  }
  return served;
}

function report(served: readonly Served[]): string {
  return [
    "The departments you asked have finished. Their notes:",
    ...served.map((item) => `${item.to}${item.ok ? "" : " (stopped before finishing)"}:\n${item.notes || "(no notes)"}`),
    "Go on with your work using what they made.",
  ].join("\n\n");
}

async function follow(crew: Crew, id: string, running: Running, rounds: number): Promise<Outcome> {
  const outcome = await running.done;
  if (!outcome.ok || rounds === 0) return outcome;
  const served = await serve(crew, id);
  if (served.length === 0) return outcome;
  return follow(crew, id, await turn(crew, id, { message: report(served) }), rounds - 1);
}

export async function work(crew: Crew, id: string, ask: Ask): Promise<Running> {
  await rm(requestsFile(crew.dir), { force: true });
  const running = await turn(crew, id, ask);
  return { done: follow(crew, id, running, ROUNDS) };
}

const Critique = z.object({
  blind: z.string().catch(""),
  first_look: z.array(z.string()).catch([]),
  brief_match: z.boolean().catch(true),
  match_why: z.string().catch(""),
  idea_seen: z.boolean().catch(true),
  idea_why: z.string().catch(""),
  scores: z.record(z.string(), z.number()).catch({}),
  defects: z
    .array(z.object({ owner: z.string(), area: z.string().catch("story"), at: z.number().nullable().catch(null), level: z.enum(["block", "warn"]).catch("warn"), see: z.string(), change: z.string().catch("") }))
    .catch([]),
  summary: z.string().catch(""),
});

const Measured = z.object({
  issues: z.array(z.object({ area: z.string(), code: z.string(), value: z.number(), target: z.string(), owner: z.string().default("director"), level: z.enum(["block", "warn"]).default("block"), at: z.number().optional() })).catch([]),
});

const Judgement = z.object({
  rounds: z.number(),
  sent: z.array(z.object({ owner: z.string(), round: z.number(), defects: z.array(z.string()) })),
  open: z.array(z.object({ owner: z.string(), text: z.string() })),
  waiting: z.array(z.object({ owner: z.string(), text: z.string() })),
});

export type Critique = z.infer<typeof Critique>;
export type Judgement = z.infer<typeof Judgement>;

export interface Defect {
  readonly owner: string;
  readonly area: string;
  readonly code: string | null;
  readonly level: "block" | "warn";
  readonly text: string;
}

const critiqueFile = (dir: string): string => path.join(dir, "critique.json");
const judgementFile = (dir: string): string => path.join(dir, "crew", "judgement.json");

export async function readCritique(dir: string): Promise<Critique | null> {
  return readFile(critiqueFile(dir), "utf8").then(
    (text) => Critique.parse(JSON.parse(text)),
    () => null,
  );
}

export async function readJudgement(dir: string): Promise<Judgement | null> {
  return readFile(judgementFile(dir), "utf8").then(
    (text) => Judgement.parse(JSON.parse(text)),
    () => null,
  );
}

export async function defects(dir: string, brief: string, past: readonly Past[] | null = null): Promise<Defect[]> {
  const measured = await readFile(path.join(dir, "review.json"), "utf8").then(
    (text) => Measured.parse(JSON.parse(text)).issues,
    () => [],
  );
  const critique = await readCritique(dir);
  const plan = past ? await readPlan(dir) : null;
  const idea = past ? await ideaLine(dir) : null;
  const moment = (at: number | null | undefined): string => (at === null || at === undefined ? "" : `at ${at} s: `);
  return [
    ...measured.map((issue): Defect => ({ owner: issue.owner, area: issue.area, code: issue.code, level: issue.level, text: `${moment(issue.at)}${issue.code.replaceAll("_", " ")}: measured ${issue.value}, the standard is ${issue.target}` })),
    ...(critique && !critique.brief_match ? [{ owner: "director", area: "story", code: null, level: "block" as const, text: `seen without the brief, the video seems to explain: "${critique.blind}". The brief asks: "${brief}". ${critique.match_why}` }] : []),
    ...(critique && idea && !critique.idea_seen ? [{ owner: "director", area: "originality", code: null, level: "block" as const, text: `the idea of the scenario is not seen. It is: "${idea}" ${critique.idea_why} Change: stage that image with stage-3d and the objects of the cast, and ask the modeller for those that are missing.` }] : []),
    ...(plan && past ? borrowed(plan, past).map((text): Defect => ({ owner: "director", area: "originality", code: null, level: "block", text })) : []),
    ...(critique?.defects ?? []).map((defect): Defect => ({ owner: defect.owner, area: defect.area, code: null, level: defect.level, text: `${moment(defect.at)}${defect.see}${defect.change ? ` Change: ${defect.change}` : ""}` })),
  ];
}

export function route(crew: Crew, found: readonly Defect[]): { send: Map<string, Defect[]>; waiting: Defect[] } {
  const send = new Map<string, Defect[]>();
  const waiting: Defect[] = [];
  for (const defect of found.filter((item) => item.level === "block")) {
    const role = crew.roles[defect.owner];
    if (role && takes(role, defect.area, defect.code)) send.set(defect.owner, [...(send.get(defect.owner) ?? []), defect]);
    else waiting.push(defect);
  }
  return { send, waiting };
}

const blindAsk = (sheet: string): string =>
  `Step one. Open ${sheet}: frames of the video in order, each with its time. Do not open any other file of the project. Write critique.json with "blind" and "first_look" as the guide says, then reply with your blind sentence.`;

const fullAsk = (brief: string): string =>
  `Step two. The brief of the video was: "${brief}". Now read scenario.json if it exists, measure.json and review.json, look closer where you need to, and complete critique.json: brief_match, match_why, idea_seen, idea_why, scores, defects, summary. Keep blind and first_look as they are.`;

export const modelAsk = "The scenario is confirmed. Build the 3D model of its subject, as your guide says: everything the beats show must be in it, with the parts they name.";

export async function modelCast(crew: Crew): Promise<Running | null> {
  const missing = await missingCast(crew.dir);
  if (missing === null || missing.length === 0) return null;
  return turn(crew, "modeller", {
    message: `The scenario is confirmed. Build the objects of its cast that are not there yet, one model each, with exactly these names: ${missing.join(", ")}. "cast" in scenario.json says what each one is and which parts move by themselves; "beats" say how they are seen. Other folders in models/ belong to an earlier idea: leave them.`,
    fresh: true,
  });
}

export async function halt(crew: Crew, keep: readonly string[]): Promise<string[]> {
  const ids = Object.keys(crew.roles).filter((id) => !keep.includes(id));
  const stopped = await Promise.all(ids.map(async (id) => ((await stop(deskOf(crew.dir, id)).catch(() => false)) ? [id] : [])));
  return stopped.flat();
}

export const lookAsk = "The story is ready. Choose the look of this video, as your guide says.";

async function told(dir: string): Promise<boolean> {
  return readFile(path.join(dir, "scenario.json"), "utf8")
    .then((text) => z.object({ beats: z.array(z.unknown()).min(1) }).safeParse(JSON.parse(text)).success)
    .catch(() => false);
}

export async function undecided(dir: string): Promise<boolean> {
  return (await told(dir)) && (await readLook(dir)).current === null;
}

export async function decideLook(crew: Crew): Promise<Running | null> {
  const idea = await ideaOf(crew.dir);
  const stale = idea !== null && (await told(crew.dir)) && (await readLook(crew.dir)).by === "art-director" && (await readMarks(crew.dir)).look !== idea;
  if (!stale && !(await undecided(crew.dir))) return null;
  if (idea) await mark(crew.dir, { look: idea });
  return turn(crew, "art-director", { message: lookAsk, fresh: true });
}

export const gradeAsk = "The footage is prepared and the look is chosen. Judge its colour and touch it only where needed, as your guide says.";

export const shootAsk = "The director has finished the edit. Give the 3D scenes their camera: shots and camera cues, as your guide says.";

const fixAsk = (mine: readonly Defect[]): string =>
  ["The critic, who did not see how the video was made, judged it. These defects are yours: fix them and nothing else, then build, check and look as usual.", ...mine.map((defect) => `- ${defect.text}`)].join("\n");

async function long(crew: Crew, id: string): Promise<boolean> {
  return ((await readCrew(crew.dir))?.roles[id]?.context ?? 0) > LONG;
}

export async function judge(crew: Crew, brief: string, rounds = ROUNDS): Promise<Judgement | null> {
  const sent: Judgement["sent"] = [];
  for (let round = 0; ; round += 1) {
    const sheet = await crew.inspect?.();
    if (!sheet) return null;
    await rm(critiqueFile(crew.dir), { force: true });
    const first = await turn(crew, "critic", { message: blindAsk(sheet), fresh: true });
    if (!(await first.done).ok) return null;
    const second = await turn(crew, "critic", { message: fullAsk(brief) });
    if (!(await second.done).ok) return null;
    const { send, waiting } = route(crew, await defects(crew.dir, brief, crew.past ?? null));
    const judgement: Judgement = {
      rounds: round,
      sent,
      open: [...send].flatMap(([owner, mine]) => mine.map((defect) => ({ owner, text: defect.text }))),
      waiting: waiting.map((defect) => ({ owner: defect.owner, text: defect.text })),
    };
    await mkdir(path.dirname(judgementFile(crew.dir)), { recursive: true });
    await writeFile(judgementFile(crew.dir), `${JSON.stringify(judgement, null, 1)}\n`);
    if (send.size === 0 || round >= rounds) return judgement;
    for (const [owner, mine] of send) {
      const fixing = await work(crew, owner, { message: fixAsk(mine), fresh: await long(crew, owner) });
      if (!(await fixing.done).ok) return judgement;
      sent.push({ owner, round: round + 1, defects: mine.map((defect) => defect.text) });
    }
  }
}
