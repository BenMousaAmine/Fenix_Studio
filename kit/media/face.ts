import { z } from "zod";
import { PlanError, zodIssues } from "../plan/errors.ts";

const FaceTrack = z.object({
  fps: z.number().positive(),
  w: z.number().positive(),
  h: z.number().positive(),
  samples: z.array(
    z.union([
      z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
      z.tuple([z.number(), z.null()]),
    ]),
  ),
});

export interface FaceBox {
  readonly t: number;
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly eyes: number;
  readonly mouth: number;
}

export interface FaceStats {
  readonly top: number;
  readonly bottom: number;
  readonly eyes: number;
  readonly centerX: number;
}

export function parseFace(raw: unknown, width: number, height: number): FaceBox[] {
  const result = FaceTrack.safeParse(raw);
  if (!result.success) throw new PlanError("face track", zodIssues(result.error));
  const sx = width / result.data.w;
  const sy = height / result.data.h;
  return result.data.samples.flatMap((sample) =>
    sample.length === 7
      ? [
          {
            t: sample[0],
            top: sample[1] * sy,
            bottom: sample[2] * sy,
            left: sample[3] * sx,
            right: sample[4] * sx,
            eyes: sample[5] * sy,
            mouth: sample[6] * sy,
          },
        ]
      : [],
  );
}

export function faceStats(boxes: readonly FaceBox[], start: number, end: number): FaceStats | null {
  const inside = boxes.filter((box) => box.t >= start - 0.05 && box.t <= end + 0.05);
  const middle = (start + end) / 2;
  const nearest = boxes.reduce<FaceBox | null>(
    (best, box) => (best === null || Math.abs(box.t - middle) < Math.abs(best.t - middle) ? box : best),
    null,
  );
  const rows = inside.length > 0 ? inside : nearest ? [nearest] : [];
  if (rows.length === 0) return null;
  return {
    top: Math.min(...rows.map((box) => box.top)),
    bottom: Math.max(...rows.map((box) => box.bottom)),
    eyes: rows.reduce((sum, box) => sum + box.eyes, 0) / rows.length,
    centerX: rows.reduce((sum, box) => sum + (box.left + box.right) / 2, 0) / rows.length,
  };
}
