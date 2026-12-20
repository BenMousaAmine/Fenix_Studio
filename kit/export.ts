import { mkdir, rename, rm, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { build, type BuildResult } from "./build.ts";
import { cover, render, writePost } from "./deliver.ts";
import { findBlender, finish, type Quality } from "./finish.ts";
import { loadLibrary, trialOnly } from "./library.ts";
import { bestEngine, type FinishTimes } from "./pace.ts";
import { parsePlan, type Platform } from "./plan/schema.ts";
import { verify, type Verdict } from "./verify.ts";

const EACH: readonly Platform[] = ["reels", "tiktok", "shorts"];

export type FinishChoice = "auto" | "raster" | Quality;

export interface ExportOptions {
  readonly each?: boolean;
  readonly finish?: FinishChoice;
  readonly product?: boolean;
}

const Timeline = z.object({ footage: z.boolean(), cover: z.number(), finish: z.object({ frames: z.number(), eevee: z.number(), cycles: z.number(), best: z.enum(["raster", "eevee", "cycles"]) }).optional() });

export function pickFinish(choice: FinishChoice, wanted: Quality | "raster" | undefined, times: FinishTimes | null, copies: number, blender: boolean): "raster" | Quality {
  const asked = choice === "auto" ? (wanted ?? "auto") : choice;
  if (asked !== "auto") {
    if (asked !== "raster" && times !== null && !blender) throw new Error("Blender is not installed: use --finish raster");
    return times === null ? "raster" : asked;
  }
  return blender ? bestEngine(times, copies) : "raster";
}

interface Progress {
  readonly target: string;
  readonly index: number;
  readonly targets: number;
  readonly phase: "3d" | "video" | "check";
  readonly quality: "raster" | Quality;
  readonly done: number;
  readonly total: number;
}

function report(progress: Progress): void {
  if (process.env["FENIX_PROGRESS"]) console.log(`@progress ${JSON.stringify(progress)}`);
}

async function facts(build: BuildResult): Promise<z.output<typeof Timeline>> {
  return Timeline.parse(JSON.parse(await readFile(path.join(build.outDir, "timeline.json"), "utf8")));
}

export function complaints(verdict: Verdict): string {
  return verdict.checks
    .filter((item) => !item.ok)
    .map((item) => `${item.id}: ${item.value}, it must be ${item.target}${item.at.length > 0 ? ` (at ${item.at.join(", ")} s)` : ""}`)
    .join("; ");
}

async function deliver(planPath: string, result: BuildResult, out: string, target: Platform | "all", note: (phase: "video" | "check") => void): Promise<{ file: string; refusal: string | null }> {
  const file = path.join(out, `video-${target}.mp4`);
  const refused = path.join(out, `refused-${target}.mp4`);
  const { footage, cover: moment } = await facts(result);
  await Promise.all([file, refused].map((old) => rm(old, { force: true })));
  note("video");
  await render(result.outDir, file, footage);
  note("check");
  const verdict = await verify(file, result.outDir);
  await writeFile(path.join(out, `verify-${target}.json`), `${JSON.stringify(verdict, null, 1)}\n`);
  if (!verdict.ok) {
    await rename(file, refused);
    return { file: refused, refusal: `the file for ${target} is not good enough to deliver (${refused}): ${complaints(verdict)}` };
  }
  await cover(result.outDir, moment, path.join(out, `cover-${target}.jpg`));
  await writePost(planPath, result.plan.title, target, path.join(out, `post-${target}.txt`));
  return { file, refusal: null };
}

export async function exportVideo(planPath: string, outDir: string, options: ExportOptions = {}): Promise<string[]> {
  const out = path.resolve(outDir);
  await mkdir(out, { recursive: true });
  const plan = parsePlan(JSON.parse(await readFile(path.resolve(planPath), "utf8")));
  if (options.product) {
    const trials = trialOnly(await loadLibrary(), plan.sfx.map((effect) => effect.sound), plan.music?.track ?? null);
    if (trials.length > 0) throw new Error(`this video uses sounds that are only for trials, without a licence to resell: ${trials.join(", ")}`);
  }
  const targets: readonly (Platform | "all")[] = options.each ? EACH : ["all"];
  const blender = (await findBlender()) !== null;
  const files: string[] = [];
  const refusals: string[] = [];
  for (const [index, target] of targets.entries()) {
    const work = path.join(out, `.build-${target}`);
    const platforms = target === "all" ? undefined : [target];
    let result = await build(planPath, work, platforms);
    const quality = pickFinish(options.finish ?? "auto", plan.finish, (await facts(result)).finish ?? null, targets.length, blender);
    const note = (phase: Progress["phase"], done = 0, total = 0): void => report({ target, index, targets: targets.length, phase, quality, done, total });
    if (quality !== "raster") {
      console.log(`3D finish for ${target}: ${quality}`);
      result = await finish(planPath, work, quality, platforms, (done, total) => note("3d", done, total));
    }
    const { file, refusal } = await deliver(planPath, result, out, target, note);
    await rm(work, { recursive: true, force: true });
    if (refusal) refusals.push(refusal);
    else files.push(file);
    console.log(refusal ?? `exported ${file}`);
  }
  if (refusals.length > 0) throw new Error(refusals.join("\n"));
  return files;
}
