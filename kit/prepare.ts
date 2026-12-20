import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import { cutMedia, makeMaster, probeDuration, probeVideo, speechTrack } from "./media/ffmpeg.ts";
import { PlanError, zodIssues, type Issue } from "./plan/errors.ts";

const run = promisify(execFile);

export const FPS = 30;
const UNCERTAIN = 0.5;
const LINE_WORDS = 14;
const MEDIA = fileURLToPath(new URL("../media", import.meta.url));
export const PYTHON = {
  media: process.env["FENIX_PYTHON_MEDIA"] ?? path.join(os.homedir(), ".venvs", "media", "bin", "python"),
  whisper: process.env["FENIX_PYTHON_WHISPER"] ?? path.join(os.homedir(), ".venvs", "mlxw", "bin", "python"),
  matte: process.env["FENIX_PYTHON_MATTE"] ?? path.join(os.homedir(), ".venvs", "fenix-matte", "bin", "python"),
  voice: process.env["FENIX_PYTHON_VOICE"] ?? path.join(os.homedir(), ".venvs", "fenix-voice", "bin", "python"),
  cad: process.env["FENIX_PYTHON_CAD"] ?? path.join(os.homedir(), ".venvs", "fenix-cad", "bin", "python"),
};

const AnalysisWord = z.object({ word: z.string(), start: z.number(), end: z.number(), probability: z.number() });
const Analysis = z.object({
  duration: z.number(),
  language: z.string(),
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
  keeps: z.array(z.tuple([z.number(), z.number()])),
  words: z.array(AnalysisWord),
});
const Cut = z.object({
  keeps: z.array(z.tuple([z.number().nonnegative(), z.number().nonnegative()])).min(1),
  dropped: z.array(z.object({ start: z.number(), end: z.number(), reason: z.string(), text: z.string() })).default([]),
});
const Source = z.object({ path: z.string(), size: z.number(), modified: z.number() });
const FaceTrack = z.object({
  fps: z.number(),
  w: z.number(),
  h: z.number(),
  samples: z.array(z.tuple([z.number()], z.number().nullable())),
});

export type AnalysisWord = z.infer<typeof AnalysisWord>;
export type Analysis = z.infer<typeof Analysis>;
export type Cut = z.infer<typeof Cut>;
export type Span = readonly [number, number];
export type FaceTrack = z.infer<typeof FaceTrack>;

export interface CutWord {
  readonly word: string;
  readonly start: number;
  readonly end: number;
  readonly probability: number;
}

export interface PrepareResult {
  readonly dir: string;
  readonly source: number;
  readonly hdr: string | null;
  readonly frames: number;
  readonly keeps: readonly Span[];
  readonly dropped: Cut["dropped"];
  readonly words: number;
  readonly uncertain: number;
  readonly faces: { readonly samples: number; readonly found: number };
  readonly person: boolean;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

export function parseCut(raw: unknown): Cut {
  const result = Cut.safeParse(raw);
  if (!result.success) throw new PlanError("cut", zodIssues(result.error));
  return result.data;
}

export function proposedCut(analysis: Analysis): Cut {
  const dropped = analysis.chunks.flatMap((chunk) => {
    if (chunk.status === "noise" || chunk.status === "restart") {
      return [{ start: chunk.start, end: chunk.end, reason: chunk.status, text: chunk.text }];
    }
    if (chunk.status === "trimmed" && chunk.cut !== undefined) {
      return [{ start: chunk.cut, end: chunk.end, reason: "restart", text: chunk.dropped ?? "" }];
    }
    return [];
  });
  return { keeps: analysis.keeps, dropped };
}

export function frameKeeps(cut: Cut, duration: number, fps: number): Span[] {
  const last = Math.floor(duration * fps + 1e-6);
  const issues: Issue[] = [];
  const spans = cut.keeps.map(([start, end], i): Span => {
    const a = Math.round(start * fps);
    const b = Math.min(Math.round(end * fps), last);
    if (b <= a) issues.push({ path: `keeps[${i}]`, message: `is empty or outside the video (${start}-${end} s)` });
    return [a, b];
  });
  spans.forEach(([a], i) => {
    const previous = spans[i - 1];
    if (previous && a < previous[1]) {
      issues.push({ path: `keeps[${i}]`, message: "starts before the previous keep ends" });
    }
  });
  if (issues.length > 0) throw new PlanError("cut", issues);
  return spans;
}

export function remapWords(words: readonly AnalysisWord[], keeps: readonly Span[], fps: number): CutWord[][] {
  let offset = 0;
  return keeps.map(([a, b]) => {
    const start = a / fps;
    const end = b / fps;
    const base = offset / fps;
    offset += b - a;
    return words
      .filter((word) => {
        const middle = (word.start + word.end) / 2;
        return middle >= start && middle < end;
      })
      .map((word) => ({
        word: word.word,
        start: round(base + Math.max(word.start, start) - start),
        end: round(base + Math.min(word.end, end) - start),
        probability: word.probability,
      }));
  });
}

export function remapFace(track: FaceTrack, keeps: readonly Span[], fps: number): FaceTrack {
  let offset = 0;
  const samples = keeps.flatMap(([a, b]) => {
    const start = a / fps;
    const end = b / fps;
    const base = offset / fps;
    offset += b - a;
    return track.samples
      .filter(([t]) => t >= start && t < end)
      .map(([t, ...rest]): FaceTrack["samples"][number] => [round(base + t - start), ...rest]);
  });
  return { ...track, samples };
}

export function transcriptText(segments: readonly (readonly CutWord[])[], frames: number, fps: number): string {
  const lines: string[] = [];
  let index = 0;
  for (const segment of segments) {
    let line: { end: number; parts: string[] } | null = null;
    for (const word of segment) {
      line ??= { end: word.end, parts: [] };
      line.parts.push(`${index}:${word.probability < UNCERTAIN ? "~" : ""}${word.word}@${word.start.toFixed(2)}`);
      line.end = word.end;
      index += 1;
      if ((/[.?!…]$/.test(word.word) && !/^\d+\.$/.test(word.word)) || line.parts.length >= LINE_WORDS) {
        lines.push(`${line.parts.join(" ")} [${line.end.toFixed(2)}]`);
        line = null;
      }
    }
    if (line) lines.push(`${line.parts.join(" ")} [${line.end.toFixed(2)}]`);
  }
  const header =
    `# ${index} words, ${(frames / fps).toFixed(2)} s (${frames} frames at ${fps} fps). ` +
    "index:word@start in seconds, ~ marks an uncertain word, [t] is when the line's last word ends.";
  return `${[header, ...lines].join("\n")}\n`;
}

function cutJson(cut: Cut): string {
  const keeps = cut.keeps.map(([a, b]) => `  [${a}, ${b}]`).join(",\n");
  const dropped = cut.dropped.map((item) => `  ${JSON.stringify(item)}`).join(",\n");
  return `{\n "keeps": [\n${keeps}\n ],\n "dropped": [\n${dropped}\n ]\n}\n`;
}

async function exists(file: string): Promise<boolean> {
  return stat(file).then(
    () => true,
    () => false,
  );
}

export async function python(interpreter: string, script: string, args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await run(interpreter, [path.join(MEDIA, script), ...args], { maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    const stderr = error instanceof Error && "stderr" in error ? String(error.stderr).trim() : "";
    const detail = stderr ? stderr.split("\n").slice(-5).join("\n") : String(error);
    throw new Error(`${script} failed with ${interpreter}:\n${detail}`);
  }
}

async function claimDir(dir: string, source: string): Promise<void> {
  const file = path.join(dir, "work", "source.json");
  const info = await stat(source);
  const current = { path: source, size: info.size, modified: Math.round(info.mtimeMs) };
  const previous = await readFile(file, "utf8").then(
    (text) => Source.parse(JSON.parse(text)),
    () => null,
  );
  if (previous) {
    if (previous.path !== current.path || previous.size !== current.size || previous.modified !== current.modified) {
      throw new Error(`${dir} was prepared from ${previous.path}: choose another --out`);
    }
    return;
  }
  const entries = await readdir(path.join(dir, "input")).catch(() => []);
  if (entries.length > 0) throw new Error(`${dir}/input has files not made by fenix prepare: choose another --out`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(current));
}

export async function prepare(sourcePath: string, dirPath: string, language: string, matte = false): Promise<PrepareResult> {
  const source = path.resolve(sourcePath);
  const dir = path.resolve(dirPath);
  const info = await probeVideo(source);
  if (!info.audio) throw new Error(`${source} has no audio track`);
  await claimDir(dir, source);
  const work = (file: string): string => path.join(dir, "work", file);
  const input = (file: string): string => path.join(dir, "input", file);
  await mkdir(path.join(dir, "input"), { recursive: true });

  const master = work("master.mov");
  if (!(await exists(master))) {
    const lut = info.transfer ? work("hdr2sdr.cube") : null;
    if (lut && info.transfer) await python(PYTHON.media, "hdr.py", [info.transfer, lut]);
    await makeMaster(source, work("master.part.mov"), lut, FPS);
    await rename(work("master.part.mov"), master);
  }
  const speech = work("speech.wav");
  if (!(await exists(speech))) await speechTrack(master, speech);
  const faceFile = work("face.json");
  if (!(await exists(faceFile))) await python(PYTHON.media, "face_track.py", [master, "--out", faceFile]);
  const track = FaceTrack.parse(JSON.parse(await readFile(faceFile, "utf8")));

  const analysisFile = work("analysis.json");
  const cached = await readFile(analysisFile, "utf8").then(
    (text) => Analysis.parse(JSON.parse(text)),
    () => null,
  );
  const analysis =
    cached && cached.language === language
      ? cached
      : await python(PYTHON.whisper, "transcribe.py", [speech, "--out", analysisFile, "--lang", language]).then(
          async () => Analysis.parse(JSON.parse(await readFile(analysisFile, "utf8"))),
        );

  const cutFile = path.join(dir, "cut.json");
  if (!(await exists(cutFile))) await writeFile(cutFile, cutJson(proposedCut(analysis)));
  const cut = parseCut(JSON.parse(await readFile(cutFile, "utf8")));
  const keeps = frameKeeps(cut, await probeDuration(master), FPS);
  await cutMedia(master, keeps, FPS, input("plate.mp4"), input("voice.wav"));

  const segments = remapWords(analysis.words, keeps, FPS);
  const frames = keeps.reduce((sum, [a, b]) => sum + b - a, 0);
  const all = segments.flat();
  await writeFile(
    input("words.json"),
    JSON.stringify({
      language,
      text: all.map((word) => word.word).join(" "),
      segments: segments.map((words) => ({ text: words.map((word) => word.word).join(" "), words })),
    }),
  );
  await writeFile(input("transcript.txt"), transcriptText(segments, frames, FPS));
  const face = remapFace(track, keeps, FPS);
  await writeFile(input("face.json"), JSON.stringify(face));
  if (matte) await python(PYTHON.matte, "matte.py", [input("plate.mp4"), "-o", input("person.webm")]);
  return {
    dir,
    source: info.duration,
    hdr: info.transfer,
    frames,
    keeps,
    dropped: cut.dropped,
    words: all.length,
    uncertain: all.filter((word) => word.probability < UNCERTAIN).length,
    faces: { samples: face.samples.length, found: face.samples.filter((sample) => sample[1] !== null).length },
    person: matte,
  };
}
