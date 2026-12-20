import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { hyperframes, snapshots } from "./hyperframes.ts";
import { ffmpeg, loudness, MIX_LUFS, type Loudness } from "./media/ffmpeg.ts";
import type { Platform } from "./plan/schema.ts";

const run = promisify(execFile);

export const LEAST_BITRATE = 8_000_000;
const GRAIN = { footage: 2, graphics: 3 } as const;
const PEAK_ROOM = -1.4;
const CLOSE_ENOUGH = 0.3;
const SHORTS_TITLE = 100;
const COLOUR = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];

async function bitrate(file: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=bit_rate", "-of", "csv=p=0", file]);
  return Number(stdout.trim()) || 0;
}

async function sounds(file: string): Promise<boolean> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file]);
  return stdout.trim() !== "";
}

export function mastering(mix: Loudness): readonly string[] {
  if (Math.abs(mix.integrated - MIX_LUFS) <= CLOSE_ENOUGH && mix.truePeak <= PEAK_ROOM) return ["-c:a", "copy"];
  const gain = (MIX_LUFS - mix.integrated).toFixed(2);
  return ["-af", `volume=${gain}dB,aresample=192000,alimiter=limit=0.8:attack=2:release=60:level=false,aresample=48000`, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2"];
}

export async function encode(source: string, target: string, footage: boolean): Promise<void> {
  const audio = (await sounds(source)) ? mastering(await loudness(source)) : ["-an"];
  const grain = `noise=c0s=${footage ? GRAIN.footage : GRAIN.graphics}:c0f=t+u:all_seed=7,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv`;
  const pass = (rate: readonly string[]): Promise<string> =>
    ffmpeg(["-y", "-v", "error", "-i", source, "-vf", grain, "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p", ...rate, ...COLOUR, ...audio, "-movflags", "+faststart", target]);
  await pass(["-crf", "14", "-maxrate", "25M", "-bufsize", "50M"]);
  if ((await bitrate(target)) < LEAST_BITRATE) await pass(["-b:v", "10M", "-minrate", "9M", "-maxrate", "16M", "-bufsize", "20M"]);
}

export async function render(buildDir: string, target: string, footage: boolean): Promise<void> {
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-render-"));
  try {
    const raw = path.join(work, "raw.mp4");
    const code = await hyperframes(["render", "--quiet", "--workers", "4", "--crf", "4", "--output", raw], buildDir);
    if (code !== 0) throw new Error(`the render failed with code ${code}`);
    await encode(raw, target, footage);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function cover(buildDir: string, at: number, target: string): Promise<void> {
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-cover-"));
  try {
    const [frame] = await snapshots(buildDir, [at], path.join(work, "frame"));
    if (path.extname(target) === ".png") await copyFile(frame!, target);
    else await ffmpeg(["-y", "-v", "error", "-i", frame!, "-q:v", "2", target]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

const Scenario = z.object({ post: z.object({ title: z.string().trim().min(1), description: z.string().trim().default("") }) });

export function postText(post: { readonly title: string; readonly description: string }, platform: Platform | "all"): string {
  const title = platform === "shorts" && [...post.title].length > SHORTS_TITLE ? `${[...post.title].slice(0, SHORTS_TITLE - 1).join("").trimEnd()}…` : post.title;
  return `${[title, post.description].filter(Boolean).join("\n\n")}\n`;
}

export async function writePost(planPath: string, title: string, platform: Platform | "all", target: string): Promise<void> {
  const written = await readFile(path.join(path.dirname(path.resolve(planPath)), "scenario.json"), "utf8")
    .then((text) => Scenario.safeParse(JSON.parse(text)).data?.post ?? null)
    .catch(() => null);
  await writeFile(target, postText(written ?? { title, description: "" }, platform));
}
