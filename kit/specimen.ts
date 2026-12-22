import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { build } from "./build.ts";
import { FENIX_BLOCKS, type FenixBlock } from "./catalog/fenix.ts";
import { PREVIEWS_DIR } from "./catalog/index.ts";
import { hyperframes } from "./hyperframes.ts";
import { sheet } from "./look.ts";
import type { ResolvedCaption } from "./plan/resolve.ts";
import { sceneKinds } from "./scenes/index.ts";
import type { Look } from "./theme/look.ts";
import type { LookName } from "./theme/looks/index.ts";

const run = promisify(execFile);
const FPS = 30;
const PACE = 0.75;
const SHOWN = 0.82;
const CAPTIONS = [
  { text: "Una parola", tone: "plain" },
  { text: "l'idea giusta", tone: "concept" },
  { text: "il problema", tone: "loss" },
  { text: "il risultato", tone: "payoff" },
] as const;

const round = (value: number): number => Math.round(value * 100) / 100;

export interface Specimen {
  readonly plan: unknown;
  readonly captions: readonly ResolvedCaption[];
  readonly frames: readonly { readonly time: number; readonly label: string }[];
}

export function specimenPlan(look: Look): Specimen {
  const frames: { time: number; label: string }[] = [];
  const captions: ResolvedCaption[] = [];
  const shots: unknown[] = [];
  let at = 0;
  const place = (block: FenixBlock): [string, unknown] => {
    const start = at;
    const length = round(block.duration * PACE);
    const cue = (time: number): number => round(start + time * PACE);
    shots.push({ at: start, layout: block.layout, scene: block.kind });
    frames.push({ time: round(start + length * SHOWN), label: block.kind });
    if (block.layout === "split") captions.push({ ...CAPTIONS[captions.length % CAPTIONS.length]!, start: Math.round(start * FPS), end: Math.round((start + length) * FPS) });
    at = round(start + length);
    const timed = Object.fromEntries((sceneKinds.get(block.kind)?.timed ?? []).map((name) => [name, ((block.props[name] ?? []) as readonly Readonly<Record<string, unknown>>[]).map((item) => ({ ...item, ...(typeof item["at"] === "number" ? { at: cue(item["at"]) } : {}), ...(typeof item["until"] === "number" ? { until: cue(item["until"]) } : {}) }))]));
    return [block.kind, { use: block.kind, props: { ...block.props, ...timed }, cues: Object.fromEntries(Object.entries(block.cues).map(([name, value]) => [name, typeof value === "number" ? cue(value) : value.map(cue)])) }];
  };
  const scenes = Object.fromEntries(FENIX_BLOCKS.map(place));
  return { plan: { version: 1, title: `Look ${look.preset ?? "house"}`, fps: FPS, duration: at, hold: 0, look, scenes, shots }, captions, frames };
}

export async function specimen(name: LookName, outDir?: string): Promise<{ sheet: string; video: string }> {
  const work = outDir ? path.resolve(outDir) : await mkdtemp(path.join(os.tmpdir(), `fenix-specimen-${name}-`));
  await mkdir(work, { recursive: true });
  try {
    const { plan, captions, frames } = specimenPlan({ preset: name });
    const planFile = path.join(work, "plan.json");
    await writeFile(planFile, `${JSON.stringify(plan, null, 1)}\n`);
    const { outDir: built } = await build(planFile, path.join(work, "build"), undefined, { captions, stand: true });
    const picture = path.join(work, "sheet.jpg");
    await sheet(built, frames, picture, { columns: 5, width: 360 });
    const raw = path.join(work, "render.mp4");
    const code = await hyperframes(["render", "--quiet", "--workers", "4", "--output", raw], built);
    if (code !== 0) throw new Error(`render of the look ${name} failed with code ${code}`);
    if (outDir) return { sheet: picture, video: raw };
    const cover = frames.find((frame) => frame.label === "headline")?.time ?? 1;
    await run("ffmpeg", ["-v", "error", "-y", "-ss", String(cover), "-i", raw, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "3", path.join(PREVIEWS_DIR, `look-${name}-poster.jpg`)]);
    const kept = { sheet: path.join(PREVIEWS_DIR, `look-${name}.jpg`), video: path.join(PREVIEWS_DIR, `look-${name}.mp4`) };
    await copyFile(picture, kept.sheet);
    await run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vf", "scale=540:-2", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", kept.video]);
    return kept;
  } finally {
    if (!outDir) await rm(work, { recursive: true, force: true });
  }
}
