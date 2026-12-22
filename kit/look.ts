import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { build } from "./build.ts";
import { snapshots } from "./hyperframes.ts";
import { python, PYTHON } from "./prepare.ts";
import { Manifest } from "./scenes/assembly-motion.ts";

const MOST = 12;
const SETTLE = 0.4;
const APART = 0.5;

const Timeline = z.object({
  duration: z.number(),
  beats: z.array(z.number()).default([]),
  shots: z.array(z.object({ start: z.number(), end: z.number() })).min(1),
});

export interface Sheet {
  readonly file: string;
  readonly times: readonly number[];
}

const round = (value: number): number => Math.round(value * 100) / 100;

export function moments(timeline: z.input<typeof Timeline>, most = MOST): number[] {
  const last = timeline.duration - 0.1;
  const must = timeline.shots.map((shot) => Math.min(last, Math.max(shot.start + Math.min(SETTLE, (shot.end - shot.start) / 2), shot.end - 0.2)));
  const extra = (timeline.beats ?? []).map((beat) => Math.min(last, beat + SETTLE));
  const chosen = must.filter((time, i) => must.findIndex((other) => Math.abs(other - time) < 0.05) === i).slice(0, most);
  while (chosen.length < most) {
    let best: number | null = null;
    let room = APART;
    for (const time of extra) {
      const gap = Math.min(...chosen.map((other) => Math.abs(other - time)));
      if (gap > room) {
        room = gap;
        best = time;
      }
    }
    if (best === null) break;
    chosen.push(best);
  }
  return chosen.map(round).sort((a, b) => a - b);
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  );
}

async function nextFile(dir: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  const used = (await readdir(dir)).map((name) => Number(/^look-(\d+)\.jpg$/.exec(name)?.[1] ?? 0));
  return path.join(dir, `look-${String(Math.max(0, ...used) + 1).padStart(2, "0")}.jpg`);
}

export async function sheet(buildDir: string, shots: readonly { readonly time: number; readonly label: string }[], out: string, layout: { readonly columns: number; readonly width: number; readonly crop?: readonly [number, number] }): Promise<void> {
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-look-"));
  try {
    const files = await snapshots(buildDir, shots.map((shot) => shot.time), path.join(work, "frames"));
    const job = path.join(work, "sheet.json");
    await writeFile(job, JSON.stringify({ ...layout, out, frames: shots.map((shot, i) => ({ file: files[i], label: shot.label })) }));
    await python(PYTHON.media, "sheet.py", [job]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function lookAtVideo(buildDir: string, at: readonly number[] = []): Promise<Sheet> {
  const dir = path.resolve(buildDir);
  const timeline = Timeline.parse(JSON.parse(await readFile(path.join(dir, "timeline.json"), "utf8")));
  const asked = at.map((time) => round(Math.min(Math.max(0, time), timeline.duration - 0.05))).slice(0, MOST);
  const times = asked.length > 0 ? asked : moments(timeline);
  const file = await nextFile(path.join(path.dirname(dir), "look"));
  const columns = times.length <= 3 ? times.length : Math.min(6, Math.ceil(times.length / 2));
  await sheet(dir, times.map((time) => ({ time, label: `${time.toFixed(2)} s` })), file, { columns, width: times.length <= 3 ? 720 : 360 });
  return { file, times };
}

export async function lookAtModel(modelDir: string): Promise<Sheet> {
  const dir = path.resolve(modelDir);
  const manifest = Manifest.parse(JSON.parse(await readFile(path.join(dir, "parts.json"), "utf8")));
  const groups = [...new Set(manifest.parts.map((part) => part.group))];
  const named = groups.slice(0, 8).map((group) => ({ parts: [group], label: group }));
  const poses = Object.keys(manifest.poses ?? {}).slice(0, 6);
  const turn = Math.PI / 2;
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-model-"));
  try {
    const plan = path.join(work, "plan.json");
    await writeFile(
      plan,
      JSON.stringify({
        version: 1,
        title: "model",
        duration: 10 + poses.length + 0.5,
        hold: 0,
        scenes: {
          m: { use: "assembly-3d", props: { model: dir, stage: "light", spin: 1, steps: named, shots: [{ frame: "wide" }] }, cues: { explode: 5, labels: named.map(() => 6.2) } },
          ...(poses.length > 0 ? { p: { use: "stage-3d", props: { actors: { m: { model: dir } }, moves: poses.map((pose, i) => ({ at: 10.2 + i, actor: "m", do: "pose", pose, for: 0.4 })), shots: [{ at: 10, look: "m", from: [35, 12], move: "hold", fill: 0.9 }], light: "look" } } } : {}),
        },
        shots: [{ at: 0, layout: "full", scene: "m" }, ...(poses.length > 0 ? [{ at: 10, layout: "full", scene: "p" }] : [])],
      }),
    );
    const result = await build(plan, path.join(work, "build"));
    const file = await nextFile(path.join(path.dirname(dir), "..", "look"));
    const shots = [0, 1, 2, 3]
      .map((i) => ({ time: round(i * turn), label: `assembled, turned ${i * 90}` }))
      .concat([{ time: 6.9, label: "exploded" }, { time: round(6.9 + turn), label: "exploded, turned 90" }])
      .concat(poses.map((pose, i) => ({ time: round(10.85 + i), label: `pose ${pose}` })));
    await sheet(result.outDir, shots, file, { columns: 3, width: 640, crop: [0.14, 0.86] });
    return { file, times: shots.map((shot) => shot.time) };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function look(target: string, at: readonly number[] = []): Promise<Sheet> {
  if (await exists(path.join(target, "timeline.json"))) return lookAtVideo(target, at);
  if (await exists(path.join(target, "parts.json"))) return lookAtModel(target);
  throw new Error(`${target} is neither a build (timeline.json) nor a model (parts.json)`);
}
