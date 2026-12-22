import "server-only";
import { execFile } from "node:child_process";
import { access, mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { readEvents as deskEvents, sharedDesk, working, type Desk } from "./crew/launch.ts";
import { readLook } from "./crew/looks.ts";
import { ideaOf, missingCast, setAside } from "./crew/idea.ts";
import { pastVideos, recall as recallPast } from "./crew/originality.ts";
import { CHAINS, decideLook, deskOf, gradeAsk, halt, judge, modelAsk, modelCast, notesFile, readCrew, shootAsk, start, turn, work, type Crew } from "./crew/pipeline.ts";
import { ROLES, type RoleContext, type RoleId } from "./crew/roles.ts";
import type { Locale } from "./i18n/messages";
import { readJob } from "./jobs";
import { KIT_CLI, projectDir, PROJECTS, ROOT } from "./paths";
import { makePoster } from "./preview";
import type { AgentEvent, CrewInfo, ProjectInfo } from "./types";

const run = promisify(execFile);
const HEAVY = 120_000;
const RECALL = 6;

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

const own = (dir: string, desk: Desk): boolean => desk.job !== sharedDesk(dir).job;

export function readEvents(dir: string): Promise<AgentEvent[]> {
  return deskEvents(sharedDesk(dir));
}

export function roleEvents(id: string, role: RoleId): Promise<AgentEvent[]> {
  return deskEvents(deskOf(projectDir(id), role));
}

export async function roleWorking(id: string, role: RoleId): Promise<boolean> {
  const dir = projectDir(id);
  const desk = deskOf(dir, role);
  return (role === "writer" || own(dir, desk)) && (await working(desk));
}

export async function crewState(id: string): Promise<CrewInfo | null> {
  const dir = projectDir(id);
  const crew = await readCrew(dir);
  if (!crew) return null;
  const ids = [...new Set([...crew.chain.flat(), ...Object.keys(crew.roles)])];
  const roles = await Promise.all(
    ids.map(async (role) => {
      const tally = crew.roles[role];
      const stopped = tally?.status === "running" && !(await working(deskOf(dir, role)));
      return {
        id: role,
        status: stopped ? ("failed" as const) : (tally?.status ?? "idle"),
        model: tally?.model ?? "",
        runs: tally?.runs ?? 0,
        seconds: tally?.seconds ?? 0,
        first: tally?.first ?? null,
        context: tally?.context ?? 0,
        input: tally?.input ?? 0,
        cached: tally?.cached ?? 0,
        output: tally?.output ?? 0,
        cost: tally?.cost ?? 0,
        notes: await readFile(notesFile(dir, role), "utf8").then(
          (text) => text.trim() || null,
          () => null,
        ),
      };
    }),
  );
  return { roles };
}

async function inspect(dir: string, review: boolean): Promise<string | null> {
  try {
    if (review) await run(process.execPath, [KIT_CLI, "review", "build", "--out", "review.json"], { cwd: dir });
    const { stdout } = await run(process.execPath, [KIT_CLI, "look", "build"], { cwd: dir });
    return /look: (\S+\.jpg)/.exec(stdout)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function crewOf(project: ProjectInfo, locale: Locale, scenario: boolean, narrated: boolean, review = true, look: RoleContext["look"] = null): Promise<Crew> {
  const dir = projectDir(project.id);
  const past = project.kind === "3d" ? await pastVideos(PROJECTS, project.id) : null;
  return { root: ROOT, dir, roles: ROLES, chain: CHAINS[project.kind], context: { locale, project, scenario, narrated, look, ...(past ? { past: recallPast(past) } : {}) }, inspect: () => inspect(dir, review), ...(past ? { past } : {}) };
}

const briefOf = (project: ProjectInfo): string => [project.title, project.brief].filter(Boolean).join(". ");

export function judged(id: string): boolean {
  const dir = projectDir(id);
  return own(dir, deskOf(dir, "director"));
}

export async function askCritic(project: ProjectInfo, locale: Locale): Promise<void> {
  await judge(await crewOf(project, locale, false, false, false), briefOf(project), 0);
}

async function recall(desk: Desk): Promise<string | null> {
  const events = await deskEvents(desk);
  const last = events.findLast((event) => event.kind === "result");
  if (!last || last.kind !== "result" || last.context < HEAVY) return null;
  const asked = events.flatMap((event) => (event.kind === "user" ? [`- ${event.text.replace(/\s+/g, " ").slice(0, 400)}`] : [])).slice(-RECALL);
  return `You are starting a new session to stay light; plan.json and decisions.json hold the work so far. The person's latest requests, already done unless the new message says otherwise:\n${asked.join("\n")}\nYour last reply was: ${last.text.replace(/\s+/g, " ").slice(0, 900)}`;
}

async function narratedScenario(id: string): Promise<boolean> {
  return readFile(path.join(projectDir(id), "scenario", "confirmed.json"), "utf8").then(
    (text) => z.object({ voice: z.object({ mode: z.string() }) }).parse(JSON.parse(text)).voice.mode !== "none",
    () => false,
  );
}

async function lookFor(dir: string): Promise<RoleContext["look"]> {
  const { current, by } = await readLook(dir);
  return current ? { pick: current, chosen: by !== "art-director" } : null;
}

export async function askDirector(project: ProjectInfo, message: string, locale: Locale, fresh = false, prepare = true): Promise<void> {
  const dir = projectDir(project.id);
  const desk = deskOf(dir, "director");
  if (await exists(path.join(dir, "archive.json"))) throw new Error("this project is archived: bring it back first");
  if (own(dir, desk) && (await readJob(dir))?.status === "running") throw new Error("a job is already running for this project");
  await mkdir(path.join(ROOT, "taste"), { recursive: true });
  const scenario = await exists(path.join(dir, "scenario", "confirmed.json"));
  const narrated = project.kind === "3d" && scenario && (await narratedScenario(project.id));
  const before = fresh ? null : await recall(desk);
  const produce = own(dir, desk) && (fresh || !(await exists(path.join(dir, "build", "index.html"))));
  const look = fresh || !(await exists(path.join(dir, "plan.json"))) ? await lookFor(dir) : null;
  const crew = await crewOf(project, locale, scenario, narrated, true, look);
  if (prepare && fresh && scenario) {
    await halt(crew, ["writer", "art-director"]);
    await setAside(dir, new Date());
  }
  const missing = project.kind === "3d" ? await missingCast(dir) : null;
  const modelled = missing ? missing.length === 0 :  (await readdir(path.join(dir, "models"), { withFileTypes: true }).catch(() => [])).some((entry) => entry.isDirectory());
  if (prepare && produce && fresh && scenario) {
    const before = [
      await decideLook(crew),
      ...(project.kind === "3d" && !modelled ? [(await modelCast(crew)) ?? (await turn(crew, "modeller", { message: modelAsk, fresh: true }))] : []),
    ];
    const colour = project.kind === "footage" && (await exists(path.join(dir, "grade.json"))) && !(await exists(notesFile(dir, "colorist")));
    if (before.some((running) => running !== null) || colour) {
      void Promise.all(before.map((running) => running?.done))
        .then(async () => (colour ? (await turn(crew, "colorist", { message: gradeAsk, fresh: true })).done : null))
        .then(async () => (await modelCast(crew))?.done)
        .then(() => askDirector(project, message, locale, fresh, false))
        .catch(() => undefined);
      return;
    }
  }
  const running = await work(crew, "director", { message, fresh: fresh || before !== null, ...(before ? { extra: before } : {}) });
  void running.done
    .then(async (outcome) => {
      if (outcome.ok && project.kind === "3d") await makePoster(project.id);
      if (!outcome.ok || !produce || !(await exists(path.join(dir, "build", "index.html")))) return;
      const plan = await readFile(path.join(dir, "plan.json"), "utf8").catch(() => "");
      if (/"use"\s*:\s*"[a-z0-9-]+-3d"/.test(plan)) await (await turn(crew, "cinematographer", { message: shootAsk, fresh: true })).done;
      await judge(crew, briefOf(project));
      if (outcome.ok && produce && project.kind === "3d") await makePoster(project.id);
    })
    .catch(() => undefined);
}

export async function askWriter(project: ProjectInfo, message: string, images: readonly string[], locale: Locale): Promise<{ readonly done: Promise<boolean> }> {
  const crew = await crewOf(project, locale, false, false);
  const writing = await work(crew, "writer", { message, images });
  const done = writing.done.then(async (outcome) => {
    if (!outcome.ok) return false;
    const [told, made] = await Promise.all([ideaOf(crew.dir), ideaOf(crew.dir, "scenario/confirmed.json")]);
    if (told && made && told !== made) await halt(crew, ["writer", "art-director"]);
    await (await decideLook(crew))?.done;
    return true;
  });
  return { done: done.catch(() => false) };
}

const alone = (locale: Locale): RoleContext => ({ locale, project: null, scenario: false, narrated: false });

export async function askBuilder(dir: string, message: string, locale: Locale): Promise<void> {
  await start(ROLES.builder, alone(locale), { root: ROOT, cwd: ROOT, desk: sharedDesk(dir) }, { message });
}

export async function askAnalyst(dir: string, message: string, locale: Locale): Promise<void> {
  await start(ROLES.analyst, alone(locale), { root: ROOT, cwd: dir, desk: sharedDesk(dir) }, { message });
}
