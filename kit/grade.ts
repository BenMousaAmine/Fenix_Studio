import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { GradeFiles } from "./media/ffmpeg.ts";

const amount = (least: number, most: number) => z.number().min(least).max(most);

export const Adjust = z.strictObject({
  exposure: amount(-1.5, 1.5).optional(),
  temperature: amount(-1, 1).optional(),
  tint: amount(-1, 1).optional(),
  highlights: amount(0, 1).optional(),
  contrast: amount(0, 0.5).optional(),
  saturation: amount(0.5, 1.5).optional(),
  vignette: amount(0, 0.6).optional(),
  sharpen: amount(0, 1.2).optional(),
});

const Auto = z.object({ exposure: z.number(), temperature: z.number(), tint: z.number(), highlights: z.number(), contrast: z.number(), saturation: z.number(), vignette: z.number(), sharpen: z.number() });
const Seen = z.object({ blown: z.number(), skin_light: z.number().optional(), skin_hue: z.number().optional(), skin_chroma: z.number().optional(), skin_spread: z.number().optional() });
const Computed = z.object({ auto: Auto, steps: z.array(z.number()), before: Seen, after: Seen });

export type Grade = z.infer<typeof Computed> & { readonly adjust: z.infer<typeof Adjust> };

const gradeFile = (dir: string): string => path.join(dir, "grade.json");

export async function readAdjust(dir: string): Promise<z.infer<typeof Adjust>> {
  const raw = await readFile(gradeFile(dir), "utf8").catch(() => null);
  return raw === null ? {} : z.object({ adjust: Adjust.default({}) }).parse(JSON.parse(raw)).adjust;
}

export interface GradeJob {
  readonly dir: string;
  readonly master: string;
  readonly face: unknown;
  readonly keeps: readonly (readonly [number, number])[];
  readonly fps: number;
  readonly sharpness: number | null;
}

export async function gradeFor(job: GradeJob, run: (args: readonly string[]) => Promise<string>): Promise<{ grade: Grade; files: GradeFiles }> {
  const { dir, ...rest } = job;
  const out = path.join(dir, "work", "grade");
  const adjust = await readAdjust(dir);
  await mkdir(out, { recursive: true });
  const file = path.join(out, "job.json");
  await writeFile(file, JSON.stringify({ ...rest, adjust, out }));
  const grade: Grade = { ...Computed.parse(JSON.parse(await run([file]))), adjust };
  await writeFile(gradeFile(dir), `${JSON.stringify(grade, null, 1)}\n`);
  return {
    grade,
    files: {
      cubes: job.keeps.map((_, i) => path.join(out, `grade-${String(i).padStart(2, "0")}.cube`)),
      sharpen: adjust.sharpen ?? grade.auto.sharpen,
      vignette: adjust.vignette ?? grade.auto.vignette,
    },
  };
}
