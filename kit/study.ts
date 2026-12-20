import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { loudness, probeVideo, speechTrack } from "./media/ffmpeg.ts";
import { python, PYTHON } from "./prepare.ts";

const Analysis = z.object({
  words: z.array(z.object({ start: z.number(), end: z.number() })),
  chunks: z.array(z.object({ start: z.number(), end: z.number(), status: z.string() })),
});

export interface StudyResult {
  readonly dir: string;
  readonly shots: number;
  readonly average: number;
}

export async function study(sourcePath: string, dirPath: string, language: string): Promise<StudyResult> {
  const source = path.resolve(sourcePath);
  const dir = path.resolve(dirPath);
  await mkdir(dir, { recursive: true });
  await python(PYTHON.media, "study.py", [source, "--out", dir]);
  const visual = JSON.parse(await readFile(path.join(dir, "visual.json"), "utf8")) as Record<string, unknown>;
  const info = await probeVideo(source);
  let sound: Record<string, unknown> = { audio: false };
  if (info.audio) {
    const level = await loudness(source);
    const wav = path.join(dir, "speech.wav");
    await speechTrack(source, wav);
    await python(PYTHON.whisper, "transcribe.py", [wav, "--out", path.join(dir, "speech.json"), "--lang", language]);
    const analysis = Analysis.parse(JSON.parse(await readFile(path.join(dir, "speech.json"), "utf8")));
    const spoken = analysis.chunks.filter((chunk) => chunk.status !== "noise" && chunk.status !== "short").reduce((sum, chunk) => sum + chunk.end - chunk.start, 0);
    sound = {
      audio: true,
      loudness: level.integrated,
      true_peak: level.truePeak,
      words: analysis.words.length,
      speech_seconds: Math.round(spoken * 100) / 100,
      words_per_minute: spoken > 0 ? Math.round((analysis.words.length / spoken) * 60) : 0,
      speech_share: Math.round((spoken / info.duration) * 1000) / 1000,
    };
  }
  await writeFile(path.join(dir, "metrics.json"), `${JSON.stringify({ ...visual, sound }, null, 1)}\n`);
  const shot = z.object({ count: z.number(), average: z.number() }).parse(visual["shot"]);
  return { dir, shots: shot.count, average: shot.average };
}
