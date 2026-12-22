import { execFile, spawn } from "node:child_process";
import { access, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { HDRI, build, type BuildResult } from "./build.ts";
import type { Platform } from "./plan/schema.ts";
import { sampleMotion, type MotionSpec } from "./scenes/assembly-motion.ts";
import { sampleStage, type StageSpec } from "./scenes/stage-motion.ts";

const run = promisify(execFile);
const SCRIPTS = { product: fileURLToPath(new URL("../media/blender_finish.py", import.meta.url)), stage: fileURLToPath(new URL("../media/blender_stage.py", import.meta.url)) } as const;
const CANDIDATES = [process.env["FENIX_BLENDER"], "/opt/homebrew/bin/blender", "/Applications/Blender.app/Contents/MacOS/Blender"];

export type Quality = "eevee" | "cycles";

interface Product {
  readonly fps: number;
  readonly spec: MotionSpec;
  readonly glb: string;
}

interface Stage {
  readonly fps: number;
  readonly stage: StageSpec;
}

type Motion = Product | Stage;

export async function findBlender(): Promise<string | null> {
  for (const candidate of CANDIDATES) {
    if (!candidate) continue;
    if (await access(candidate).then(() => true, () => false)) return candidate;
  }
  return null;
}

function blender(binary: string, script: keyof typeof SCRIPTS, args: readonly string[], onLine: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", SCRIPTS[script], "--", ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let tail = "";
    child.stdout.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString().split("\n")) if (line.startsWith("FRAME") || line.startsWith("DONE")) onLine(line);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      tail = (tail + chunk.toString()).slice(-2000);
    });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`blender exited with ${code}: ${tail.trim().split("\n").slice(-4).join("\n")}`))));
  });
}

export async function finish(
  planPath: string,
  outDir: string,
  quality: Quality,
  platforms?: readonly Platform[],
  onFrame: (done: number, total: number) => void = () => undefined,
): Promise<BuildResult> {
  const binary = await findBlender();
  if (!binary) throw new Error("Blender is not installed: install it or use the raster render");
  const first = await build(planPath, outDir, platforms);
  const motionDir = path.join(first.outDir, "motion");
  const files = (await readdir(motionDir).catch(() => [])).filter((file) => file.endsWith(".json"));
  if (files.length === 0) return first;
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-finish-"));
  try {
    const finishes = new Map<string, string>();
    const scenes = await Promise.all(
      files.map(async (file) => {
        const motion = JSON.parse(await readFile(path.join(motionDir, file), "utf8")) as Motion;
        return { sceneId: file.replace(/^scene-/, "").replace(/\.json$/, ""), motion, frames: "stage" in motion ? sampleStage(motion.stage, motion.fps) : sampleMotion(motion.spec, motion.fps) };
      }),
    );
    const total = scenes.reduce((sum, scene) => sum + scene.frames.length, 0);
    let before = 0;
    onFrame(0, total);
    for (const { sceneId, motion, frames } of scenes) {
      const data = path.join(work, `${sceneId}.json`);
      await writeFile(data, JSON.stringify({ ...motion, frames, root: first.outDir, hdri: HDRI }));
      const pngs = path.join(work, sceneId);
      const started = Date.now();
      await blender(binary, "stage" in motion ? "stage" : "product", ["stage" in motion ? first.outDir : path.join(first.outDir, motion.glb), data, pngs, quality], (line) => {
        const frame = /^FRAME (\d+)\//.exec(line);
        if (frame) onFrame(before + Number(frame[1]), total);
        if (line.startsWith("DONE")) console.log(`  ${sceneId}: ${frames.length} frames in ${((Date.now() - started) / 1000).toFixed(0)} s (${quality})`);
      });
      before += frames.length;
      const clip = path.join(work, `${sceneId}.webm`);
      await run("ffmpeg", [
        "-v", "error", "-y", "-framerate", String(motion.fps), "-i", path.join(pngs, "f%04d.png"),
        "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "10M", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", clip,
      ]);
      finishes.set(sceneId, clip);
    }
    return await build(planPath, outDir, platforms, { finishes });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
