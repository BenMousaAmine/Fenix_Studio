import "server-only";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { askAnalyst, askBuilder, readEvents } from "./agent";
import { MESSAGES, type Locale } from "./i18n/messages";
import { readJob, runKit } from "./jobs";
import { ROOT } from "./paths";
import type { StyleState } from "./style-types";

export const STYLES = path.join(ROOT, "styles");
const ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function styleDir(id: string): string {
  if (!ID.test(id)) throw new Error(`invalid style id: ${id}`);
  return path.join(STYLES, id);
}

const Meta = z.object({ id: z.string(), title: z.string(), source: z.string().nullable(), createdAt: z.string() });

const Metrics = z.object({
  duration: z.number(),
  shots: z.array(z.object({ start: z.number(), end: z.number() })),
  shot: z.object({ count: z.number(), average: z.number(), median: z.number(), first_cut: z.number().nullable() }),
  palette: z.array(z.object({ hex: z.string(), share: z.number() })),
  brightness: z.number(),
  saturation: z.number(),
  motion: z.number(),
  face: z.object({ present: z.number(), size: z.number() }),
  sound: z.object({ audio: z.boolean(), loudness: z.number().optional(), words_per_minute: z.number().optional() }),
});

const Text = z.string().default("");
const Card = z.object({
  name: z.string().default(""),
  summary: Text,
  mood: Text,
  pacing: Text,
  captions: Text,
  typography: Text,
  layouts: Text,
  motion: Text,
  transitions: Text,
  effects: Text,
  uses3d: Text,
  sound: Text,
  palette: z.array(z.string()).default([]),
  matches: z.array(z.object({ id: z.string(), why: Text })).default([]),
  gaps: z.array(z.object({ what: Text, why: Text, build: Text })).default([]),
  rules: z.array(z.string()).default([]),
});

const file = (id: string, ...parts: string[]): string => path.join(styleDir(id), ...parts);

async function json<T>(target: string, schema: z.ZodType<T>): Promise<T | null> {
  return readFile(target, "utf8").then(
    (text) => schema.parse(JSON.parse(text)),
    () => null,
  );
}

export async function createStyle(fileName: string): Promise<string> {
  const base =
    path
      .parse(fileName)
      .name.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "reel";
  const id = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  await mkdir(styleDir(id), { recursive: true });
  await writeFile(file(id, "meta.json"), JSON.stringify({ id, title: path.parse(fileName).name, source: null, createdAt: new Date().toISOString() }));
  return id;
}

export async function setSource(id: string, name: string): Promise<void> {
  const meta = await json(file(id, "meta.json"), Meta);
  if (!meta) throw new Error("style not found");
  await writeFile(file(id, "meta.json"), JSON.stringify({ ...meta, source: name }));
}

export async function startStudy(id: string, locale: Locale): Promise<void> {
  const meta = await json(file(id, "meta.json"), Meta);
  if (!meta?.source) throw new Error("no reel yet");
  const dir = styleDir(id);
  await runKit(dir, "study", ["study", path.join(dir, meta.source), "--out", dir, "--lang", locale], async (ok) => {
    if (ok) await askAnalyst(dir, MESSAGES[locale].styles.analyze, locale);
  });
}

export async function styleState(id: string): Promise<StyleState | null> {
  const meta = await json(file(id, "meta.json"), Meta).catch(() => null);
  if (!meta) return null;
  const job = await readJob(styleDir(id));
  const metrics = await json(file(id, "metrics.json"), Metrics).catch(() => null);
  const card = await json(file(id, "style.json"), Card).catch(() => null);
  const running = job?.status === "running";
  const status = running ? (job.kind === "study" ? "studying" : "analyzing") : card ? "ready" : job?.status === "failed" ? "failed" : metrics ? "analyzing" : "draft";
  const sheet = await stat(file(id, "sheet.jpg")).then(
    () => true,
    () => false,
  );
  const builderJob = await readJob(file(id, "builder"));
  return {
    id,
    title: meta.title,
    createdAt: meta.createdAt,
    status,
    metrics,
    card,
    sheet,
    running,
    events: await readEvents(styleDir(id)),
    builder: { running: builderJob?.status === "running", events: await readEvents(file(id, "builder")) },
  };
}

export async function buildScene(id: string, gap: number, locale: Locale): Promise<void> {
  const card = await json(file(id, "style.json"), Card);
  const target = card?.gaps[gap];
  if (!target) throw new Error("no such gap");
  await mkdir(file(id, "builder"), { recursive: true });
  await askBuilder(file(id, "builder"), `${MESSAGES[locale].styles.buildMessage} ${target.what}: ${target.build}`, locale);
}

export async function listStyles(): Promise<StyleState[]> {
  const ids = await readdir(STYLES).catch(() => []);
  const states = await Promise.all(ids.filter((name) => ID.test(name)).map((id) => styleState(id)));
  return states.filter((state): state is StyleState => state !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
