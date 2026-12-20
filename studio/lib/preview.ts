import "server-only";
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { projectDir, ROOT } from "./paths";
import type { PreviewInfo } from "./types";

const run = promisify(execFile);

const TILE_WIDTH = 54;
const TILE_HEIGHT = 96;
const MAX_TILES = 240;
const PEAK_STEP = 0.05;

const Meta = z.object({
  interval: z.number(),
  count: z.number(),
  tileWidth: z.number(),
  tileHeight: z.number(),
  peaks: z.array(z.number()),
  peakStep: z.number(),
});

const working = ((globalThis as { __fenixPreview?: Set<string> }).__fenixPreview ??= new Set<string>());

const file = (id: string, ...parts: string[]): string => path.join(projectDir(id), ...parts);

export async function capture(id: string, times: readonly number[], out: string): Promise<string[]> {
  const desk = await mkdtemp(path.join(os.tmpdir(), "fenix-capture-"));
  try {
    await cp(file(id, "build"), desk, { recursive: true, mode: constants.COPYFILE_FICLONE, filter: (source) => path.basename(source) !== ".hyperframes" });
    await run(path.join(ROOT, "node_modules", ".bin", "hyperframes"), ["snapshot", "--at", times.map((time) => time.toFixed(2)).join(","), "--no-end", "-o", out, "."], {
      cwd: desk,
      env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_NO_UPDATE_CHECK: "1", HYPERFRAMES_NO_AUTO_INSTALL: "1", HYPERFRAMES_SKIP_SKILLS: "1" },
    });
    return (await readdir(out)).filter((name) => name.endsWith(".png")).sort();
  } finally {
    await rm(desk, { recursive: true, force: true });
  }
}

export async function makePoster(id: string): Promise<void> {
  const duration = await readFile(file(id, "build", "timeline.json"), "utf8").then(
    (text) => z.object({ duration: z.number() }).parse(JSON.parse(text)).duration,
    () => null,
  );
  if (duration === null) return;
  const shots = file(id, ".poster");
  try {
    const [still] = await capture(id, [duration * 0.5], shots);
    if (still) await run("ffmpeg", ["-v", "error", "-y", "-i", path.join(shots, still), "-vf", "scale=360:-2", file(id, "thumb.jpg")]);
  } finally {
    await rm(shots, { recursive: true, force: true });
  }
}

export async function readPreview(id: string): Promise<PreviewInfo | null> {
  return readFile(file(id, "preview", "meta.json"), "utf8").then(
    (text) => Meta.parse(JSON.parse(text)),
    () => null,
  );
}

function peaksOf(wav: Buffer): number[] {
  const marker = wav.indexOf("data");
  if (marker < 0) return [];
  const rate = wav.readUInt32LE(24);
  const first = marker + 8;
  const total = Math.floor(Math.min(wav.readUInt32LE(marker + 4), wav.length - first) / 2);
  const window = Math.max(1, Math.round(rate * PEAK_STEP));
  const values: number[] = [];
  for (let i = 0; i < total; i += window) {
    let sum = 0;
    const end = Math.min(total, i + window);
    for (let k = i; k < end; k++) {
      const sample = wav.readInt16LE(first + k * 2) / 32768;
      sum += sample * sample;
    }
    values.push(Math.sqrt(sum / (end - i)));
  }
  const top = Math.max(...values, 1e-6);
  return values.map((value) => Math.round(Math.min(1, value / top) * 1000) / 1000);
}

async function build(id: string): Promise<void> {
  const master = file(id, "work", "master.mov");
  const out = file(id, "preview");
  const temp = file(id, "preview.part");
  await rm(temp, { recursive: true, force: true });
  await mkdir(temp, { recursive: true });
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", master]);
  const duration = Number(stdout.trim());
  const interval = Math.max(0.5, Math.ceil((duration / MAX_TILES) * 10) / 10);
  const count = Math.max(1, Math.ceil(duration / interval));
  await run("ffmpeg", [
    "-v", "error", "-y", "-i", master,
    "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-g", "15",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", path.join(temp, "proxy.mp4"),
  ]);
  await run("ffmpeg", [
    "-v", "error", "-y", "-i", master,
    "-vf", `fps=1/${interval},scale=${TILE_WIDTH}:${TILE_HEIGHT},tile=${count}x1`,
    "-frames:v", "1", "-q:v", "5", path.join(temp, "filmstrip.jpg"),
  ]);
  const peaks = peaksOf(await readFile(file(id, "work", "speech.wav")));
  const meta: PreviewInfo = { interval, count, tileWidth: TILE_WIDTH, tileHeight: TILE_HEIGHT, peaks, peakStep: PEAK_STEP };
  await writeFile(path.join(temp, "meta.json"), JSON.stringify(meta));
  await rm(out, { recursive: true, force: true });
  await rename(temp, out);
}

export async function ensurePreview(id: string): Promise<void> {
  if (working.has(id)) return;
  const ready = await stat(file(id, "preview", "meta.json")).then(
    () => true,
    () => false,
  );
  const master = await stat(file(id, "work", "master.mov")).then(
    () => true,
    () => false,
  );
  if (ready || !master) return;
  working.add(id);
  build(id)
    .catch((error: unknown) => console.error(`preview for ${id} failed`, error))
    .finally(() => working.delete(id));
}
