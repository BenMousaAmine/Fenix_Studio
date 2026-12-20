import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { build } from "../build.ts";
import { hyperframes } from "../hyperframes.ts";
import { FENIX_BLOCKS, type FenixBlock } from "./fenix.ts";
import { PREVIEWS_DIR } from "./index.ts";

const run = promisify(execFile);
const WIDTH = 360;

function previewPlan(block: FenixBlock): unknown {
  return {
    version: 1,
    title: block.title.en,
    duration: block.duration,
    hold: 0,
    scenes: { s: { use: block.kind, props: block.props, cues: block.cues } },
    shots: [{ at: 0, layout: block.layout, scene: "s" }],
  };
}

async function renderOne(block: FenixBlock): Promise<void> {
  const work = await mkdtemp(path.join(os.tmpdir(), `fenix-preview-${block.kind}-`));
  try {
    const planFile = path.join(work, "plan.json");
    await writeFile(planFile, JSON.stringify(previewPlan(block)));
    const result = await build(planFile, path.join(work, "build"));
    const raw = path.join(work, "render.mp4");
    const code = await hyperframes(["render", "--quiet", "--workers", "4", "--output", raw], result.outDir);
    if (code !== 0) throw new Error(`render of ${block.kind} failed with code ${code}`);
    const panel = result.layouts.find((layout) => layout.slot === "panel")?.height;
    const crop = panel ? `crop=1080:${Math.min(1920, panel + 4)}:0:0,` : "";
    const filter = `${crop}scale=${WIDTH}:-2`;
    await run("ffmpeg", [
      "-v", "error", "-y", "-i", raw, "-vf", filter, "-an",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
      path.join(PREVIEWS_DIR, `${block.kind}.mp4`),
    ]);
    await run("ffmpeg", [
      "-v", "error", "-y", "-ss", (block.duration * 0.75).toFixed(2), "-i", raw, "-frames:v", "1", "-vf", filter, "-q:v", "4",
      path.join(PREVIEWS_DIR, `${block.kind}.jpg`),
    ]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function renderPreviews(only: readonly string[] = []): Promise<string[]> {
  await mkdir(PREVIEWS_DIR, { recursive: true });
  const chosen = FENIX_BLOCKS.filter((block) => only.length === 0 || only.includes(block.kind));
  const done: string[] = [];
  for (const block of chosen) {
    await renderOne(block);
    done.push(block.kind);
  }
  return done;
}
