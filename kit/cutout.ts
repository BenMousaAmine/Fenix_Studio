import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { ResolvedPlan, ResolvedShot } from "./plan/resolve.ts";
import { python, PYTHON } from "./prepare.ts";

const Report = z.object({ report: z.object({ quality: z.object({ edge: z.number(), flicker: z.number() }).optional() }) });

export const ROUGH = { edge: 14, flicker: 0.05 } as const;

export interface CutOut {
  readonly plan: ResolvedPlan;
  readonly file: string | null;
  readonly warnings: readonly string[];
}

const needs = (shot: ResolvedShot): boolean => shot.layout === "behind" || shot.layout === "card";

function asSplit(plan: ResolvedPlan): ResolvedPlan {
  return { ...plan, shots: plan.shots.map((shot) => (shot.layout === "card" ? { ...shot, layout: "split" } : shot)) };
}

export async function cutOut(plan: ResolvedPlan, given: string | null, video: string): Promise<CutOut> {
  const shots = plan.shots.filter(needs);
  if (shots.length === 0) return { plan, file: null, warnings: [] };
  const file = given ?? path.join(path.dirname(video), "person.webm");
  const behind = shots.some((shot) => shot.layout === "behind");
  if (!given) {
    const ranges = shots.map((shot) => `${(shot.start / plan.fps).toFixed(2)}-${(shot.end / plan.fps).toFixed(2)}`).join(",");
    const failed = await python(PYTHON.matte, "matte.py", [video, "-o", file, "--ranges", ranges]).then(
      () => null,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    if (failed !== null && behind) throw new Error(`the speaker could not be cut out for the behind shots: ${failed}`);
    if (failed !== null) return { plan: asSplit(plan), file: null, warnings: [`the speaker could not be cut out, the card shots became split shots: ${failed}`] };
  }
  const quality = await readFile(file.replace(/\.webm$/, ".json"), "utf8").then((text) => Report.parse(JSON.parse(text)).report.quality, () => undefined);
  const rough = quality !== undefined && (quality.edge > ROUGH.edge || quality.flicker > ROUGH.flicker);
  if (!rough) return { plan, file, warnings: [] };
  return { plan: asSplit(plan), file: behind ? file : null, warnings: [`the edges of the cut out speaker are rough (edge ${quality.edge} px, flicker ${quality.flicker}): the card shots became split shots`] };
}
