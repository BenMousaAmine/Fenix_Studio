import "server-only";
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { roleEvents, roleWorking } from "./agent";
import { LOOK_NAMES, readLook } from "./crew/looks.ts";
import { voiceState } from "./voice";
import { projectDir } from "./paths";
import type { ScenarioCard, ScenarioState, ScenarioVoice } from "./types";

const run = promisify(execFile);
const IMAGE = /\.(jpe?g|png|webp)$/i;
const REF = /^[a-z0-9-]+\.jpg$/;
const MAX_BYTES = 25 * 1024 * 1024;

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const Look = z.object({
  preset: z.enum(LOOK_NAMES).nullable().catch(null),
  mode: z.enum(["dark", "light"]).nullable().catch(null),
  background: Hex.nullable().catch(null),
  accent: Hex.nullable().catch(null),
  mood: z.string().catch(""),
});

const Voice = z.object({ mode: z.enum(["none", "recorded", "generated"]).catch("none"), speaker: z.string().nullable().catch(null), style: z.string().catch("") });

export const VoicePatch = Voice.pick({ mode: true, speaker: true }).partial();

const Card = z.object({
  title: z.string().catch(""),
  pitch: z.string().catch(""),
  audience: z.string().catch(""),
  duration: z.number().catch(0),
  look: Look.catch({ preset: null, mode: null, background: null, accent: null, mood: "" }),
  music: z.string().catch(""),
  post: z.object({ title: z.string().catch(""), description: z.string().catch("") }).catch({ title: "", description: "" }),
  voice: Voice.catch({ mode: "none", speaker: null, style: "" }),
  beats: z
    .array(
      z.object({
        from: z.number().catch(0),
        to: z.number().catch(0),
        say: z.string().catch(""),
        see: z.string().catch(""),
        words: z.string().catch(""),
        effect: z.string().catch(""),
        sound: z.string().catch(""),
        scene: z.string().catch(""),
      }),
    )
    .catch([]),
  questions: z.array(z.object({ ask: z.string(), options: z.array(z.string()).catch([]) })).catch([]),
  alternatives: z.array(z.object({ title: z.string(), idea: z.string().catch("") })).catch([]),
  sources: z.array(z.object({ title: z.string(), url: z.url({ protocol: /^https?$/ }) })).catch([]),
});

const file = (id: string, ...parts: string[]): string => path.join(projectDir(id), ...parts);

export const scenarioDir = (id: string): string => file(id, "scenario");

async function card(target: string): Promise<ScenarioCard | null> {
  return readFile(target, "utf8").then(
    (text) => Card.parse(JSON.parse(text)),
    () => null,
  );
}

async function listRefs(id: string): Promise<string[]> {
  return (await readdir(file(id, "refs")).catch(() => [])).filter((name) => REF.test(name)).sort();
}

export async function scenarioState(id: string): Promise<ScenarioState> {
  const written = await card(file(id, "scenario.json"));
  const { current: pick, by, proposed, why } = await readLook(projectDir(id));
  const current = written && { ...written, look: { ...written.look, ...pick } };
  const confirmed = await card(file(id, "scenario", "confirmed.json"));
  return {
    card: current,
    confirmed: confirmed !== null,
    changed: confirmed !== null && JSON.stringify(confirmed) !== JSON.stringify(current),
    running: await roleWorking(id, "writer"),
    events: await roleEvents(id, "writer"),
    refs: await listRefs(id),
    voice: await voiceState(id, current),
    look: { by, proposed, why, deciding: await roleWorking(id, "art-director") },
  };
}

export async function confirmScenario(id: string): Promise<void> {
  const current = await card(file(id, "scenario.json"));
  if (!current || current.beats.length === 0) throw new Error("there is no scenario to confirm yet");
  await mkdir(scenarioDir(id), { recursive: true });
  const { current: pick } = await readLook(projectDir(id));
  const raw = z.record(z.string(), z.unknown()).parse(JSON.parse(await readFile(file(id, "scenario.json"), "utf8")));
  await writeFile(file(id, "scenario", "confirmed.json"), `${JSON.stringify({ ...raw, look: { ...current.look, ...pick } }, null, 1)}\n`);
}

export async function unconfirmScenario(id: string): Promise<void> {
  await rm(file(id, "scenario", "confirmed.json"), { force: true });
}

async function change(id: string, next: (current: ScenarioCard) => ScenarioCard): Promise<void> {
  const current = await card(file(id, "scenario.json"));
  if (!current) throw new Error("there is no scenario yet");
  await writeFile(file(id, "scenario.json"), `${JSON.stringify(next(current), null, 1)}\n`);
}

export function changeVoice(id: string, patch: Partial<Omit<ScenarioVoice, "style">>): Promise<void> {
  return change(id, (current) => ({ ...current, voice: { ...current.voice, ...patch } }));
}

export function changeLine(id: string, beat: number, say: string): Promise<void> {
  return change(id, (current) => {
    if (!current.beats[beat]) throw new Error("this moment does not exist any more");
    return { ...current, beats: current.beats.map((item, i) => (i === beat ? { ...item, say } : item)) };
  });
}

export function currentCard(id: string): Promise<ScenarioCard | null> {
  return card(file(id, "scenario.json"));
}

export async function saveRef(id: string, fileName: string, bytes: Buffer): Promise<string> {
  if (!IMAGE.test(fileName)) throw new Error("use a JPG, PNG or WebP image");
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new Error("the image must be under 25 MB");
  await mkdir(file(id, "refs"), { recursive: true });
  const raw = file(id, "refs", `.upload-${Math.random().toString(36).slice(2, 10)}`);
  const name = `ref-${String((await listRefs(id)).length + 1).padStart(2, "0")}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  await writeFile(raw, bytes);
  try {
    await run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-frames:v", "1", "-vf", "scale='min(1400,iw)':'min(1400,ih)':force_original_aspect_ratio=decrease", "-q:v", "3", file(id, "refs", name)]);
  } catch {
    throw new Error("this image cannot be read");
  } finally {
    await rm(raw, { force: true });
  }
  return name;
}

export async function knownRefs(id: string, names: readonly string[]): Promise<string[]> {
  const found = await Promise.all(names.filter((name) => REF.test(name)).map(async (name) => ((await stat(file(id, "refs", name)).catch(() => null))?.isFile() ? name : null)));
  return found.filter((name): name is string => name !== null);
}
