import { createHash } from "node:crypto";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ffmpeg } from "./media/ffmpeg.ts";
import { FPS, python, PYTHON, transcriptText } from "./prepare.ts";

const Line = z.object({ id: z.string().min(1), from: z.number().min(0), to: z.number().min(0), text: z.string(), take: z.string().optional() });

export const Script = z.object({
  language: z.enum(["it", "en", "fr"]),
  speaker: z.string().optional(),
  style: z.string().optional(),
  whole: z.string().optional(),
  lines: z.array(Line).min(1),
});

const Timing = z.object({
  duration: z.number(),
  lines: z.array(z.object({ id: z.string(), from: z.number(), to: z.number(), start: z.number().nullable(), end: z.number().nullable() })),
});

const Words = z.object({ segments: z.array(z.object({ words: z.array(z.object({ word: z.string(), start: z.number(), end: z.number() })) })) });

export interface Narration {
  readonly duration: number;
  readonly words: number;
  readonly doubts: readonly { readonly line: string; readonly matched: number }[];
}

export async function toVoice(source: string, target: string): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true });
  await ffmpeg(["-y", "-v", "error", "-i", source, "-vn", "-af", "highpass=f=70", "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", target]);
}

export function takeName(text: string, speaker: string, style: string): string {
  return `gen-${createHash("sha1").update(JSON.stringify([text.trim(), speaker, style])).digest("hex").slice(0, 12)}.wav`;
}

async function readScript(file: string): Promise<z.infer<typeof Script>> {
  return Script.parse(JSON.parse(await readFile(file, "utf8")));
}

export async function speak(scriptFile: string, onLine: (done: number, total: number) => void = () => undefined): Promise<number> {
  const file = path.resolve(scriptFile);
  const script = await readScript(file);
  const speaker = script.speaker;
  if (!speaker) throw new Error("the script names no speaker");
  const dir = path.dirname(file);
  const style = script.style ?? "";
  const wanted = script.lines.filter((line) => line.text.trim()).map((line) => ({ text: line.text.trim(), take: path.join("takes", takeName(line.text, speaker, style)) }));
  const missing: { text: string; take: string }[] = [];
  for (const item of wanted) {
    const there = await access(path.join(dir, item.take)).then(() => true, () => false);
    if (!there && !missing.some((other) => other.take === item.take)) missing.push(item);
  }
  onLine(0, missing.length);
  if (missing.length > 0) {
    const job = path.join(dir, "speak.json");
    await mkdir(path.join(dir, "takes"), { recursive: true });
    await writeFile(job, JSON.stringify({ language: script.language, speaker, style, lines: missing.map((item) => ({ text: item.text, seed: Math.floor(Math.random() * 1e9), out: path.join(dir, `${item.take}.raw.wav`) })) }));
    await python(PYTHON.voice, "speak.py", [job]);
    for (const [index, item] of missing.entries()) {
      await toVoice(path.join(dir, `${item.take}.raw.wav`), path.join(dir, item.take));
      await rm(path.join(dir, `${item.take}.raw.wav`), { force: true });
      onLine(index + 1, missing.length);
    }
  }
  return missing.length;
}

export async function narrate(scriptFile: string, onLine: (done: number, total: number) => void = () => undefined): Promise<Narration> {
  const file = path.resolve(scriptFile);
  const script = await readScript(file);
  const dir = path.dirname(file);
  const speaker = script.speaker;
  if (speaker) {
    await speak(file, onLine);
    script.lines = script.lines.map((line) => (line.text.trim() ? { ...line, take: `takes/${takeName(line.text, speaker, script.style ?? "")}` } : line));
  }
  if (!script.whole) {
    for (const line of script.lines) if (line.text.trim() && !line.take) throw new Error(`line ${line.id} has no recording yet`);
  }
  const ready = path.join(dir, "ready.json");
  await writeFile(ready, JSON.stringify(script));
  const result = JSON.parse((await python(PYTHON.whisper, "narrate.py", [ready, "--out", dir])).trim().split("\n").at(-1) ?? "{}") as Narration;
  const timing = Timing.parse(JSON.parse(await readFile(path.join(dir, "timing.json"), "utf8")));
  const words = Words.parse(JSON.parse(await readFile(path.join(dir, "words.json"), "utf8")));
  const segments = words.segments.map((segment) => segment.words.map((word) => ({ ...word, probability: 1 })));
  await writeFile(path.join(dir, "transcript.txt"), transcriptText(segments, Math.round(timing.duration * FPS), FPS));
  return result;
}
