import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { LEAST_BITRATE } from "./deliver.ts";
import { check } from "./hyperframes.ts";
import { ffmpeg, loudness, MIX_LUFS, speechTrack } from "./media/ffmpeg.ts";
import { python, PYTHON } from "./prepare.ts";

const run = promisify(execFile);

export const CHECKS = ["format", "duration", "bitrate", "colour", "loudness", "peak", "black", "frozen", "bands", "sound_sync", "picture_sync", "words", "safe"] as const;
export type CheckId = (typeof CHECKS)[number];

export interface Check {
  readonly id: CheckId;
  readonly ok: boolean;
  readonly value: string;
  readonly target: string;
  readonly at: readonly number[];
}

export interface Verdict {
  readonly file: string;
  readonly ok: boolean;
  readonly checks: readonly Check[];
}

const LIMITS = { duration: 0.1, loudness: 1, peak: -1, bands: 5, sound: 0.04, frames: 1, words: 0.95 } as const;

const Probe = z.object({
  streams: z.array(
    z.object({
      codec_type: z.string(),
      codec_name: z.string().default(""),
      profile: z.string().default(""),
      width: z.number().default(0),
      height: z.number().default(0),
      pix_fmt: z.string().default(""),
      bit_rate: z.coerce.number().default(0),
      sample_rate: z.coerce.number().default(0),
      color_space: z.string().default("unknown"),
      color_transfer: z.string().default("unknown"),
      color_primaries: z.string().default("unknown"),
      color_range: z.string().default("unknown"),
    }),
  ),
  format: z.object({ duration: z.coerce.number() }),
});

const Timeline = z.object({
  duration: z.number(),
  fps: z.number().default(30),
  footage: z.boolean().default(false),
  spoken: z.string().default(""),
  held: z.number().optional(),
  shots: z.array(z.object({ start: z.number(), end: z.number(), layout: z.string() })).default([]),
});

const GLANCE = 0.25;

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

const letters = (text: string): string[] => [...text.normalize("NFC").toLowerCase().replace(/[^\p{L}]+/gu, "")];

export function agreement(expected: string, heard: string): number {
  const [want, got] = [letters(expected), letters(heard)];
  if (want.length === 0) return 1;
  let row = new Array<number>(got.length + 1).fill(0);
  for (const letter of want) {
    const next = [0];
    got.forEach((other, j) => next.push(letter === other ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!)));
    row = next;
  }
  return row[got.length]! / want.length;
}

export function lasting(times: readonly number[]): number[] {
  const start = [...times].sort((a, b) => a - b).find((time, i, all) => (all[i + 1] ?? Infinity) - time <= GLANCE * 1.5);
  return start === undefined ? [] : [round(start)];
}

export function kept(spoken: string, mix: string, voice: string): number {
  const alone = agreement(spoken, voice);
  return alone === 0 ? 0 : Math.min(1, agreement(spoken, mix) / alone);
}

async function moments(file: string, filter: string, pattern: RegExp): Promise<number[]> {
  const log = await ffmpeg(["-i", file, "-vf", filter, "-an", "-f", "null", "-"]);
  return [...log.matchAll(pattern)].map((match) => round(Number(match[1])));
}

async function bands(file: string, work: string): Promise<number | null> {
  const { stdout } = await run("ffmpeg", ["-hide_banner", "-filters"], { maxBuffer: 1 << 24 });
  if (!stdout.includes(" libvmaf ")) return null;
  const log = path.join(work, "cambi.json");
  await ffmpeg(["-v", "error", "-i", file, "-i", file, "-lavfi", `[0:v][1:v]libvmaf=feature=name=cambi:log_fmt=json:log_path=${log}:n_threads=8:n_subsample=10`, "-f", "null", "-"]);
  return z.object({ pooled_metrics: z.object({ cambi: z.object({ max: z.number() }) }) }).parse(JSON.parse(await readFile(log, "utf8"))).pooled_metrics.cambi.max;
}

const Lags = z.object({ sound_lag: z.number().optional(), picture_lag: z.number().optional(), picture_match: z.number().optional() });

export async function verify(file: string, buildDir: string | null = null): Promise<Verdict> {
  const target = path.resolve(file);
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-verify-"));
  const checks: Check[] = [];
  const add = (id: CheckId, ok: boolean, value: string, wanted: string, at: readonly number[] = []): void => void checks.push({ id, ok, value, target: wanted, at });
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", target]);
    const probe = Probe.parse(JSON.parse(stdout));
    const video = probe.streams.find((stream) => stream.codec_type === "video");
    const audio = probe.streams.find((stream) => stream.codec_type === "audio");
    if (!video) throw new Error(`${file} has no video`);
    const shape = `${video.width}×${video.height} ${video.codec_name} ${video.profile} ${video.pix_fmt}`;
    const sound = audio ? `, ${audio.codec_name} ${audio.sample_rate / 1000} kHz` : "";
    add("format", shape === "1080×1920 h264 High yuv420p" && (!audio || (audio.codec_name === "aac" && audio.sample_rate === 48000)), `${shape}${sound}`, "1080×1920 h264 High yuv420p, aac 48 kHz");
    add("bitrate", video.bit_rate >= LEAST_BITRATE, `${round(video.bit_rate / 1e6, 1)} Mbps`, `≥ ${LEAST_BITRATE / 1e6} Mbps`);
    const colours = [video.color_primaries, video.color_transfer, video.color_space, video.color_range];
    add("colour", colours.join(" ") === "bt709 bt709 bt709 tv", [...new Set(colours)].join(" "), "bt709 tv");
    if (audio) {
      const mix = await loudness(target);
      add("loudness", Math.abs(mix.integrated - MIX_LUFS) <= LIMITS.loudness, `${mix.integrated} LUFS`, `${MIX_LUFS} ±${LIMITS.loudness} LUFS`);
      add("peak", mix.truePeak <= LIMITS.peak, `${mix.truePeak} dBTP`, `≤ ${LIMITS.peak} dBTP`);
    }
    const black = await moments(target, "blackdetect=d=0.03:pix_th=0.03:pic_th=0.985", /black_start:([\d.]+)/g);
    add("black", black.length === 0, String(black.length), "0", black);
    const held = buildDir ? (await timelineOf(path.resolve(buildDir))).held : undefined;
    const frozen = (await moments(target, "freezedetect=n=0.0004:d=0.45", /freeze_start: ([\d.]+)/g)).filter((at) => held === undefined || at < held - 0.2);
    add("frozen", frozen.length === 0, String(frozen.length), "0", frozen);
    const banding = await bands(target, work);
    if (banding !== null) add("bands", banding < LIMITS.bands, String(round(banding)), `< ${LIMITS.bands} CAMBI`);
    if (buildDir) await against(target, path.resolve(buildDir), probe.format.duration, audio !== undefined, work, add);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  checks.sort((a, b) => CHECKS.indexOf(a.id) - CHECKS.indexOf(b.id));
  return { file: path.basename(target), ok: checks.every((item) => item.ok), checks };
}

const timelineOf = async (build: string): Promise<z.output<typeof Timeline>> => Timeline.parse(JSON.parse(await readFile(path.join(build, "timeline.json"), "utf8")));

async function against(file: string, build: string, duration: number, audible: boolean, work: string, add: (id: CheckId, ok: boolean, value: string, wanted: string, at?: readonly number[]) => void): Promise<void> {
  const timeline = await timelineOf(build);
  add("duration", Math.abs(duration - timeline.duration) <= LIMITS.duration, `${round(duration)} s`, `${round(timeline.duration)} s`);
  const voice = path.join(build, "assets", "voice.wav");
  const plate = path.join(build, "assets", "plate.mp4");
  const spoken = audible && (await exists(voice));
  const mix = path.join(work, "mix.wav");
  const clean = path.join(work, "voice.wav");
  if (spoken) await Promise.all([speechTrack(file, mix), speechTrack(voice, clean)]);
  const spans = timeline.shots.filter((shot) => shot.layout === "speaker").map((shot) => [shot.start, shot.end]);
  const filmed = timeline.footage && spans.length > 0 && (await exists(plate));
  if (spoken || filmed) {
    const job = path.join(work, "job.json");
    await writeFile(job, JSON.stringify({ file, fps: timeline.fps, ...(spoken ? { mix, voice: clean } : {}), ...(filmed ? { plate, spans } : {}) }));
    const lags = Lags.parse(JSON.parse(await python(PYTHON.media, "verify.py", [job])));
    if (lags.sound_lag !== undefined) add("sound_sync", Math.abs(lags.sound_lag) <= LIMITS.sound, `${Math.round(lags.sound_lag * 1000)} ms`, `±${LIMITS.sound * 1000} ms`);
    if (lags.picture_lag !== undefined) add("picture_sync", Math.abs(lags.picture_lag) <= LIMITS.frames, `${lags.picture_lag}`, `±${LIMITS.frames}`);
  }
  if (spoken && timeline.spoken) {
    const heard = [...(await python(PYTHON.whisper, "listen.py", [mix, clean])).matchAll(/^TEXT (.*)$/gm)].map((match) => match[1] ?? "");
    const share = kept(timeline.spoken, heard[0] ?? "", heard[1] ?? "");
    add("words", share >= LIMITS.words, `${round(share * 100, 0)}%`, `≥ ${LIMITS.words * 100}%`);
  }
  const found = (await check(build, Math.ceil(timeline.duration / GLANCE) + 1)).findings.filter((finding) => finding.code === "outside_safe_zone");
  const outside = found.flatMap((finding) => lasting(finding.times));
  add("safe", outside.length === 0, String(outside.length), "0", outside);
}
