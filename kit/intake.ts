import { z } from "zod";
import { STANDARDS } from "./standards.ts";

const maybe = z.number().nullable().optional();

export const Measured = z.object({
  face: z.object({ found: z.number(), share: maybe, headroom: maybe, eyes: maybe, chin: maybe, aside: maybe, distance: maybe }),
  picture: z.object({ blown: maybe, crushed: maybe, skin_light: maybe, skin_hue: maybe, skin_drift: maybe, backdrop: maybe, sharpness: maybe, softest: maybe }),
  sound: z.object({ floor: z.number(), voice: z.number(), gap: z.number(), tail: maybe, clipped: z.number() }),
});

export type Measured = z.infer<typeof Measured>;

export const TOPICS = ["distance", "framing", "eyes", "highlights", "shadows", "skin", "backdrop", "sharpness", "resolution", "noise", "echo", "clipping"] as const;
export type Topic = (typeof TOPICS)[number];
export type Verdict = "good" | "fair" | "redo";

export interface Advice {
  readonly id: Topic;
  readonly verdict: Verdict;
  readonly value: number;
}

export interface Intake {
  readonly version: 1;
  readonly source: { readonly width: number; readonly height: number; readonly hdr: boolean };
  readonly measured: Measured;
  readonly advice: readonly Advice[];
}

type Limits = readonly [number, number];

const most = (value: number, [good, fair]: Limits): Verdict => (value <= good ? "good" : value <= fair ? "fair" : "redo");
const least = (value: number, [good, fair]: Limits): Verdict => (value >= good ? "good" : value >= fair ? "fair" : "redo");
const outside = (value: number, low: number, high: number): number => Math.max(low - value, value - high, 0);

export function advise(measured: Measured, source: Intake["source"]): Advice[] {
  const { face, picture, sound } = measured;
  const { intake, face: standard } = STANDARDS;
  const found: (Advice | null)[] = [
    face.distance == null ? null : { id: "distance", value: face.distance, verdict: least(face.distance, intake.distance) },
    face.share == null ? null : { id: "framing", value: face.share, verdict: (face.headroom ?? 1) <= intake.edge || (face.chin ?? 0) >= 1 - intake.edge ? "redo" : most(outside(face.share, standard.least, standard.most), intake.framing) },
    face.eyes == null ? null : { id: "eyes", value: face.eyes, verdict: most(outside(face.eyes, standard.eyesTop, standard.eyesBottom), intake.eyes) },
    picture.blown == null ? null : { id: "highlights", value: picture.blown, verdict: most(picture.blown, intake.highlights) },
    picture.crushed == null ? null : { id: "shadows", value: picture.crushed, verdict: most(picture.crushed, intake.shadows) },
    picture.skin_hue == null ? null : { id: "skin", value: picture.skin_hue, verdict: most(Math.abs(picture.skin_hue - intake.skinHue), intake.skin) },
    picture.backdrop == null ? null : { id: "backdrop", value: picture.backdrop, verdict: most(picture.backdrop, intake.backdrop) },
    picture.sharpness == null ? null : { id: "sharpness", value: picture.sharpness, verdict: least(picture.sharpness, intake.sharpness) },
    { id: "resolution", value: source.width / 1080, verdict: least(source.width / 1080, intake.resolution) },
    { id: "noise", value: sound.floor, verdict: most(sound.floor, intake.noise) },
    sound.tail == null ? null : { id: "echo", value: sound.tail, verdict: most(sound.tail, intake.echo) },
    { id: "clipping", value: sound.clipped, verdict: most(sound.clipped, intake.clipping) },
  ];
  return found.filter((item): item is Advice => item !== null).map((item) => ({ ...item, value: Math.round(item.value * 1000) / 1000 }));
}
