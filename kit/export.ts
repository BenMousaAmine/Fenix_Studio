import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { build } from "./build.ts";
import { findBlender, finish, motionSeconds, type Quality } from "./finish.ts";
import { hyperframes } from "./hyperframes.ts";
import type { Platform } from "./plan/schema.ts";

const EACH: readonly Platform[] = ["reels", "tiktok", "shorts"];
const CYCLES_BUDGET = 12;

export type FinishChoice = "auto" | "raster" | Quality;

export async function pickFinish(choice: FinishChoice, seconds: number, blender: boolean): Promise<"raster" | Quality> {
  if (choice !== "auto") {
    if (choice !== "raster" && !blender) throw new Error("Blender is not installed: use --finish raster");
    return choice;
  }
  if (seconds <= 0 || !blender) return "raster";
  return seconds <= CYCLES_BUDGET ? "cycles" : "eevee";
}

interface Progress {
  readonly target: string;
  readonly index: number;
  readonly targets: number;
  readonly phase: "3d" | "video";
  readonly quality: "raster" | Quality;
  readonly done: number;
  readonly total: number;
}

function report(progress: Progress): void {
  if (process.env["FENIX_PROGRESS"]) console.log(`@progress ${JSON.stringify(progress)}`);
}

export async function exportVideo(planPath: string, outDir: string, each: boolean, choice: FinishChoice = "auto"): Promise<string[]> {
  const out = path.resolve(outDir);
  await mkdir(out, { recursive: true });
  const targets: readonly (Platform | "all")[] = each ? EACH : ["all"];
  const blender = (await findBlender()) !== null;
  const files: string[] = [];
  for (const [index, target] of targets.entries()) {
    const work = path.join(out, `.build-${target}`);
    const platforms = target === "all" ? undefined : [target];
    let result = await build(planPath, work, platforms);
    const quality = await pickFinish(choice, (await motionSeconds(result.outDir)) * targets.length, blender);
    if (quality !== "raster") {
      console.log(`3D finish for ${target}: ${quality}`);
      result = await finish(planPath, work, quality, platforms, (done, total) => report({ target, index, targets: targets.length, phase: "3d", quality, done, total }));
    }
    report({ target, index, targets: targets.length, phase: "video", quality, done: 0, total: 0 });
    const file = path.join(out, `video-${target}.mp4`);
    await rm(file, { force: true });
    const code = await hyperframes(["render", "--quiet", "--workers", "4", "--output", file], result.outDir);
    if (code !== 0) throw new Error(`render for ${target} failed with code ${code}`);
    await rm(work, { recursive: true, force: true });
    files.push(file);
    console.log(`exported ${file}`);
  }
  return files;
}
