import "server-only";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { readJob, runKit } from "./jobs";
import { projectDir, ROOT } from "./paths";
import type { ScenarioCard, Spoken, VoiceSample, VoiceState, VoiceTake } from "./types";

const run = promisify(execFile);
const MAX_BYTES = 200 * 1024 * 1024;
const SILENCE = -42;
const VOICES = path.join(ROOT, "kit", "assets", "voices");

const Samples = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    note: z.object({ en: z.string(), it: z.string(), fr: z.string() }),
    samples: z.object({ it: z.string(), en: z.string(), fr: z.string() }),
  }),
);

export const voiceDir = (id: string): string => path.join(projectDir(id), "voice");
const digest = (value: string): string => createHash("sha1").update(value).digest("hex").slice(0, 12);
const recordedTake = (text: string): string => `takes/rec-${digest(text.trim())}.wav`;
const generatedTake = (text: string, speaker: string, style: string): string => `takes/gen-${digest(JSON.stringify([text.trim(), speaker, style]))}.wav`;

function takeOf(card: ScenarioCard, text: string): string | null {
  if (card.voice.mode === "recorded") return recordedTake(text);
  if (card.voice.mode === "generated" && card.voice.speaker) return generatedTake(text, card.voice.speaker, card.voice.style);
  return null;
}

async function take(id: string, name: string): Promise<VoiceTake | null> {
  const info = await stat(path.join(voiceDir(id), name)).catch(() => null);
  if (!info?.isFile()) return null;
  return { url: `/api/projects/${id}/files/voice/${name}?v=${Math.round(info.mtimeMs)}`, seconds: Math.max(0, info.size - 44) / 96000 };
}

export async function voiceState(id: string, card: ScenarioCard | null): Promise<VoiceState> {
  const job = await readJob(voiceDir(id));
  const said = card && card.voice.mode !== "none" ? card.beats.flatMap((beat, index) => (beat.say.trim() ? [{ beat: index, text: beat.say.trim() }] : [])) : [];
  const lines = await Promise.all(
    said.map(async (line) => {
      const name = card ? takeOf(card, line.text) : null;
      return { ...line, take: name ? await take(id, name) : null };
    }),
  );
  const whole = card?.voice.mode === "recorded" ? await take(id, "whole.wav") : null;
  return {
    lines,
    whole,
    ready: lines.length > 0 && (whole !== null || lines.every((line) => line.take !== null)),
    running: job?.status === "running",
    progress: job?.status === "running" ? (job.progress ?? null) : null,
    error: job?.status === "failed" ? (job.error?.split("\n").at(-1) ?? "the voice could not be made") : null,
  };
}

async function convert(id: string, bytes: Buffer, target: string): Promise<void> {
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new Error("the recording is empty or too big");
  const dir = voiceDir(id);
  await mkdir(path.join(dir, "takes"), { recursive: true });
  const raw = path.join(dir, `.raw-${Math.random().toString(36).slice(2, 10)}`);
  await writeFile(raw, bytes);
  try {
    await run("ffmpeg", ["-y", "-v", "error", "-i", raw, "-vn", "-af", "highpass=f=70", "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", path.join(dir, target)]);
  } catch {
    throw new Error("this audio cannot be read");
  } finally {
    await rm(raw, { force: true });
  }
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", path.join(dir, target), "-af", "volumedetect", "-f", "null", "-"]);
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(stderr)?.[1] ?? -91);
  if (peak < SILENCE) {
    await rm(path.join(dir, target), { force: true });
    throw new Error("silent");
  }
}

export function saveTake(id: string, text: string, bytes: Buffer): Promise<void> {
  return convert(id, bytes, recordedTake(text));
}

export function saveWhole(id: string, bytes: Buffer): Promise<void> {
  return convert(id, bytes, "whole.wav");
}

export function dropWhole(id: string): Promise<void> {
  return rm(path.join(voiceDir(id), "whole.wav"), { force: true });
}

export async function dropTake(id: string, card: ScenarioCard, text: string): Promise<void> {
  const name = takeOf(card, text);
  if (name) await rm(path.join(voiceDir(id), name), { force: true });
}

async function writeScript(id: string, card: ScenarioCard, language: Spoken): Promise<string> {
  const voices = card.voice;
  const whole = await take(id, "whole.wav");
  const recorded = voices.mode === "recorded";
  const script = {
    language,
    ...(recorded ? {} : { speaker: voices.speaker ?? "", style: voices.style }),
    ...(recorded && whole ? { whole: "whole.wav" } : {}),
    lines: card.beats.map((beat, index) => ({
      id: String(index + 1),
      from: beat.from,
      to: Math.max(beat.to, beat.from),
      text: beat.say.trim(),
      ...(recorded && beat.say.trim() ? { take: recordedTake(beat.say) } : {}),
    })),
  };
  await mkdir(voiceDir(id), { recursive: true });
  const target = path.join(voiceDir(id), "script.json");
  await writeFile(target, JSON.stringify(script, null, 1));
  return target;
}

export async function startSpeaking(id: string, card: ScenarioCard, language: Spoken): Promise<void> {
  if (card.voice.mode !== "generated" || !card.voice.speaker) throw new Error("choose a voice first");
  await runKit(voiceDir(id), "voice", ["speak", await writeScript(id, card, language)]);
}

export async function startNarration(id: string, card: ScenarioCard, language: Spoken, then: (ok: boolean) => Promise<void>): Promise<void> {
  await runKit(voiceDir(id), "voice", ["narrate", await writeScript(id, card, language)], then);
}

export async function listVoices(): Promise<VoiceSample[]> {
  return readFile(path.join(VOICES, "voices.json"), "utf8").then(
    (text) => Samples.parse(JSON.parse(text)),
    () => [],
  );
}

export function sampleFile(name: string): string | null {
  return /^[a-z0-9-]+\.mp3$/.test(name) ? path.join(VOICES, name) : null;
}
