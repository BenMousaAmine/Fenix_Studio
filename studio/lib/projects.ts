import "server-only";
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { Span } from "./cut";
import { readJob, runKit, type Job } from "./jobs";
import { projectDir, PROJECTS } from "./paths";
import { crewState, roleEvents, roleWorking } from "./agent";
import { archiveInfo } from "./archive";
import { filmState } from "./film";
import { finishState } from "./finish";
import { scenarioState } from "./scenario";
import { ensurePreview, readPreview } from "./preview";
import { SPOKEN, type Spoken, type CutState, type MontageState, type PrepareStep, type ProjectInfo, type ProjectState, type ProjectStatus, type ScriptState, type ShelfItem, SHOT_LAYOUTS, TAKE_TOPICS, type TakeAdvice } from "./types";

const run = promisify(execFile);

const Project = z.object({
  id: z.string(),
  title: z.string(),
  brief: z.string(),
  language: z.enum(SPOKEN),
  source: z.string().nullable(),
  kind: z.enum(["footage", "3d"]).default("footage"),
  duration: z.number().nullable().default(null),
  createdAt: z.string(),
});

const Analysis = z.object({
  duration: z.number(),
  chunks: z.array(
    z.object({
      start: z.number(),
      end: z.number(),
      text: z.string(),
      status: z.enum(["keep", "trimmed", "noise", "short", "restart"]),
      cut: z.number().optional(),
      dropped: z.string().optional(),
    }),
  ),
  words: z.array(z.object({ word: z.string(), start: z.number(), end: z.number(), probability: z.number().default(1) })),
});

const Script = z.object({ text: z.string().default(""), fixes: z.array(z.object({ at: z.number(), word: z.string() })).default([]), refused: z.array(z.number()).default([]) });

const Corrections = z.array(z.object({ at: z.number(), heard: z.string(), written: z.string(), by: z.enum(["script", "person"]), refused: z.boolean().default(false) }));

const Cut = z.object({ keeps: z.array(z.tuple([z.number(), z.number()])) });

const TimelineFile = z.object({
  duration: z.number(),
  shots: z.array(
    z.object({ index: z.number(), start: z.number(), end: z.number(), layout: z.enum(SHOT_LAYOUTS), scene: z.string().nullable(), kind: z.string().nullable() }),
  ),
  captions: z.array(z.object({ start: z.number(), end: z.number(), text: z.string(), tone: z.string() })),
  sfx: z.array(z.object({ sound: z.string(), at: z.number() })),
  finish: z.object({ eevee: z.number(), cycles: z.number(), best: z.enum(["raster", "eevee", "cycles"]) }).optional(),
});

const Concepts = z.array(
  z.object({
    id: z.string(),
    title: z.string(),
    idea: z.string().default(""),
    why: z.string().default(""),
    music: z.string().default(""),
    beats: z.array(z.object({ at: z.number().default(0), scene: z.string().default("speaker"), text: z.string().default("") })).default([]),
  }),
);

const Decisions = z.array(
  z.object({
    shot: z.number(),
    at: z.number().default(0),
    what: z.string().default(""),
    why: z.string().default(""),
    alternatives: z.array(z.string()).default([]),
  }),
);

const file = (id: string, ...parts: string[]): string => path.join(projectDir(id), ...parts);

async function exists(target: string): Promise<boolean> {
  return stat(target).then(
    () => true,
    () => false,
  );
}

async function modified(target: string): Promise<number | null> {
  return stat(target).then(
    (info) => info.mtimeMs,
    () => null,
  );
}

function slug(name: string): string {
  const base = path
    .parse(name)
    .name.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "video";
}

export async function createProject(fileName: string): Promise<ProjectInfo> {
  const id = `${slug(fileName)}-${Math.random().toString(36).slice(2, 6)}`;
  const project: ProjectInfo = {
    id,
    title: path.parse(fileName).name,
    brief: "",
    language: "it",
    source: null,
    kind: "footage",
    duration: null,
    createdAt: new Date().toISOString(),
  };
  await mkdir(file(id, "source"), { recursive: true });
  await saveProject(project);
  return project;
}

export async function createIdea(idea: { readonly title: string; readonly brief: string; readonly language: Spoken; readonly duration: number }): Promise<ProjectInfo> {
  const id = `${slug(idea.title)}-${Math.random().toString(36).slice(2, 6)}`;
  const project: ProjectInfo = { id, ...idea, source: null, kind: "3d", createdAt: new Date().toISOString() };
  await mkdir(projectDir(id), { recursive: true });
  await saveProject(project);
  return project;
}

export async function readProject(id: string): Promise<ProjectInfo | null> {
  return readFile(file(id, "project.json"), "utf8").then(
    (text) => Project.parse(JSON.parse(text)),
    () => null,
  );
}

export async function saveProject(project: ProjectInfo): Promise<void> {
  await writeFile(file(project.id, "project.json"), `${JSON.stringify(project, null, 1)}\n`);
}

async function hasRender(id: string): Promise<boolean> {
  const entries = await readdir(file(id, "renders")).catch(() => []);
  return entries.some((name) => name.endsWith(".mp4"));
}

async function statusOf(id: string, job: Job | null): Promise<ProjectStatus> {
  if (job?.status === "running" && job.kind === "prepare") return "preparing";
  if (await archiveInfo(id)) return "archived";
  if (await hasRender(id)) return "exported";
  if ((await exists(file(id, "plan.json"))) && (await exists(file(id, "build", "index.html")))) return "edited";
  if ((await exists(file(id, "cut.json"))) && (await exists(file(id, "input", "plate.mp4")))) return "prepared";
  if (job?.status === "failed" && job.kind === "prepare") return "failed";
  return "draft";
}

async function prepareSteps(id: string, job: Job | null): Promise<ProjectState["prepare"]> {
  const since = job?.kind === "prepare" ? job.startedAt : Number.POSITIVE_INFINITY;
  const plate = await modified(file(id, "input", "plate.mp4"));
  const steps: [PrepareStep, boolean][] = [
    ["master", await exists(file(id, "work", "master.mov"))],
    ["voice", await exists(file(id, "work", "face.json"))],
    ["transcript", await exists(file(id, "work", "analysis.json"))],
    ["cut", job?.status === "done" || (plate !== null && plate >= since)],
  ];
  return steps.map(([step, done]) => ({ step, done }));
}

async function scriptState(id: string): Promise<ScriptState> {
  const read = (name: string): Promise<unknown> => readFile(file(id, name), "utf8").then(JSON.parse).catch(() => null);
  const script = Script.safeParse(await read("script.json"));
  const corrections = Corrections.safeParse(await read("input/corrections.json"));
  return { ...(script.success ? script.data : { text: "", fixes: [], refused: [] }), corrections: corrections.success ? corrections.data : [] };
}

async function cutState(id: string): Promise<CutState | null> {
  const analysis = await readFile(file(id, "work", "analysis.json"), "utf8").then(
    (text) => Analysis.parse(JSON.parse(text)),
    () => null,
  );
  const cut = await readFile(file(id, "cut.json"), "utf8").then(
    (text) => Cut.parse(JSON.parse(text)),
    () => null,
  );
  if (!analysis || !cut) return null;
  const chunks = analysis.chunks.map(({ start, end, status, cut }) => ({ start, end, status, cut }));
  const chunkOf = (time: number): number => {
    const inside = chunks.findIndex((chunk) => time >= chunk.start - 0.3 && time <= chunk.end + 0.3);
    return inside >= 0 ? inside : chunks.length;
  };
  return {
    duration: analysis.duration,
    keeps: cut.keeps,
    script: await scriptState(id),
    chunks,
    words: analysis.words.map((word) => ({
      text: word.word,
      start: word.start,
      end: word.end,
      uncertain: word.probability < 0.5,
      chunk: chunkOf((word.start + word.end) / 2),
    })),
  };
}

const Advice = z.object({ advice: z.array(z.object({ id: z.enum(TAKE_TOPICS), verdict: z.enum(["good", "fair", "redo"]), value: z.number() })) });

async function takeAdvice(id: string): Promise<TakeAdvice[]> {
  return readFile(file(id, "input", "intake.json"), "utf8")
    .then((text) => Advice.parse(JSON.parse(text)).advice)
    .catch(() => []);
}

async function montageState(id: string, busy: boolean): Promise<MontageState> {
  const timeline = await readFile(file(id, "build", "timeline.json"), "utf8").then(
    (text) => TimelineFile.parse(JSON.parse(text)),
    () => null,
  );
  const decisions = await readFile(file(id, "decisions.json"), "utf8").then(
    (text) => Decisions.parse(JSON.parse(text)),
    () => [],
  );
  const concepts = await readFile(file(id, "concepts.json"), "utf8").then(
    (text) => Concepts.parse(JSON.parse(text)),
    () => [],
  );
  const built = await modified(file(id, "build", "index.html"));
  return { timeline, decisions, concepts, built, events: await roleEvents(id, "director"), ...(await filmState(id, built, timeline?.duration ?? null, busy)) };
}

export async function projectState(id: string): Promise<ProjectState | null> {
  const project = await readProject(id);
  if (!project) return null;
  const job = await readJob(projectDir(id));
  const directing = job?.status !== "running" && ((await roleWorking(id, "director")) || (await roleWorking(id, "modeller")) || (await roleWorking(id, "colorist")) || ((await roleWorking(id, "art-director")) && (await exists(file(id, "scenario", "confirmed.json")))) || (await roleWorking(id, "cinematographer")) || (await roleWorking(id, "critic")));
  if (job?.status !== "running" && project.kind === "footage") await ensurePreview(id);
  return {
    project,
    status: await statusOf(id, job),
    job: directing ? { kind: "agent", status: "running" } : job ? { kind: job.kind, status: job.status, error: job.error, progress: job.progress } : null,
    prepare: await prepareSteps(id, job),
    cut: await cutState(id),
    takes: await takeAdvice(id),
    preview: await readPreview(id),
    scenario: await scenarioState(id),
    montage: await montageState(id, directing || job?.status === "running"),
    crew: await crewState(id),
    finish: await finishState(id),
    archive: await archiveInfo(id),
    thumb: await exists(file(id, "thumb.jpg")),
  };
}

export async function listProjects(): Promise<ProjectState[]> {
  const ids = await readdir(PROJECTS).catch(() => []);
  const states = await Promise.all(ids.filter((name) => /^[a-z0-9-]+$/.test(name)).map((id) => projectState(id)));
  return states
    .filter((state): state is ProjectState => state !== null)
    .sort((a, b) => b.project.createdAt.localeCompare(a.project.createdAt));
}

export async function projectShelf(): Promise<ShelfItem[]> {
  const ids = (await readdir(PROJECTS).catch(() => [])).filter((name) => /^[a-z0-9-]+$/.test(name));
  const projects = await Promise.all(ids.map(async (id) => ({ project: await readProject(id), thumb: await exists(file(id, "thumb.jpg")) })));
  return projects
    .flatMap(({ project, thumb }) => (project ? [{ project, thumb }] : []))
    .sort((a, b) => b.project.createdAt.localeCompare(a.project.createdAt))
    .map(({ project, thumb }) => ({ id: project.id, title: project.title, thumb: thumb ? `/api/projects/${project.id}/files/thumb.jpg` : null }));
}

async function makeThumb(id: string): Promise<void> {
  await run("ffmpeg", ["-v", "error", "-y", "-ss", "1", "-i", file(id, "work", "master.mov"), "-frames:v", "1", "-vf", "scale=360:-2", file(id, "thumb.jpg")]);
}

export async function startPrepare(project: ProjectInfo): Promise<void> {
  if (!project.source) throw new Error("the project has no video yet");
  await runKit(
    projectDir(project.id),
    "prepare",
    ["prepare", file(project.id, "source", project.source), "--out", projectDir(project.id), "--lang", project.language],
    async (ok) => {
      if (ok && !(await exists(file(project.id, "thumb.jpg")))) await makeThumb(project.id);
      if (ok) await ensurePreview(project.id);
    },
  );
}

export async function writeCut(id: string, keeps: readonly Span[], dropped: readonly object[]): Promise<void> {
  const lines = keeps.map(([a, b]) => `  [${a}, ${b}]`).join(",\n");
  const drops = dropped.map((item) => `  ${JSON.stringify(item)}`).join(",\n");
  await writeFile(file(id, "cut.json"), `{\n "keeps": [\n${lines}\n ],\n "dropped": [\n${drops}\n ]\n}\n`);
}
