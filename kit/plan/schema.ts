import { z } from "zod";
import { LOOK_NAMES } from "../theme/looks/index.ts";
import { PlanError, zodIssues } from "./errors.ts";

const wordIndex = z.int().nonnegative();

export const WordRef = z.strictObject({
  word: wordIndex,
  text: z.string().min(1).optional(),
  edge: z.enum(["start", "end"]).default("start"),
  offset: z.number().default(0),
});

export const TimeRef = z.union([z.number().nonnegative(), WordRef], {
  error: "expected seconds (a number) or a word reference { word, text?, edge?, offset? }",
});

export const SceneId = z.string().regex(/^[a-z][a-z0-9-]*$/, {
  error: "use lowercase letters, digits and dashes, starting with a letter",
});

export const Transition = z.enum(["cut", "look", "zoom", "whip", "push", "wipe", "flash"]);

const opening = { at: TimeRef, transition: Transition.optional() };
const framing = { zoom: z.number().min(1).max(1.5).default(1), push: z.number().min(0).max(0.2).default(0) };

export const Shot = z.discriminatedUnion("layout", [
  z.strictObject({ ...opening, layout: z.literal("split"), scene: SceneId }),
  z.strictObject({ ...opening, layout: z.literal("card"), scene: SceneId }),
  z.strictObject({ ...opening, layout: z.literal("full"), scene: SceneId }),
  z.strictObject({ ...opening, layout: z.literal("inset"), scene: SceneId }),
  z.strictObject({ ...opening, layout: z.literal("speaker"), ...framing }),
  z.strictObject({ ...opening, layout: z.literal("lower"), title: z.string().min(1).max(40), note: z.string().min(1).max(60).optional(), ...framing }),
  z.strictObject({ ...opening, layout: z.literal("behind"), scene: SceneId, ...framing }),
]);

export const CaptionStyle = z.enum(["label", "look", "active", "kinetic", "subtitle"]);

export const Cue = z.union([TimeRef, z.array(TimeRef).min(1)], {
  error: "expected a time or a list of times",
});

export const Scene = z.strictObject({
  use: z.string().min(1),
  props: z.record(z.string(), z.unknown()).default({}),
  cues: z.record(z.string(), Cue).default({}),
});

export const Tone = z.enum(["plain", "concept", "loss", "payoff"]);

export const Platform = z.enum(["reels", "tiktok", "shorts"]);

export const Caption = z.strictObject({
  words: z.tuple([wordIndex, wordIndex]),
  text: z.string().min(1).optional(),
  tone: Tone.default("plain"),
});

export const Sfx = z.strictObject({
  sound: z.string().min(1),
  at: TimeRef,
  volume: z.number().positive().max(2).default(0.4),
  duration: z.number().positive().optional(),
});

export const Music = z.strictObject({
  track: z.string().min(1),
  offset: z.number().nonnegative().default(0),
  level: z.number().max(0).default(-11),
});

export const Input = z.strictObject({
  video: z.string().min(1),
  voice: z.string().min(1),
  words: z.string().min(1),
  face: z.string().min(1),
  person: z.string().min(1).optional(),
});

export const Narration = z.strictObject({ audio: z.string().min(1), words: z.string().min(1) });

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: "use a hex colour like #2EE6D6" });

export const Look = z.strictObject({
  preset: z.enum(LOOK_NAMES).optional(),
  mode: z.enum(["dark", "light"]).optional(),
  background: Hex.optional(),
  accent: Hex.optional(),
});

export const Plan = z.strictObject({
  version: z.literal(1),
  title: z.string().min(1),
  fps: z.literal([24, 25, 30, 60]).default(30),
  hold: z.number().min(0).max(5).default(1),
  platforms: z.array(Platform).min(1).default(["reels", "tiktok", "shorts"]),
  input: Input.optional(),
  narration: Narration.optional(),
  duration: z.number().positive().max(600).optional(),
  look: Look.optional(),
  cover: TimeRef.optional(),
  finish: z.enum(["raster", "eevee", "cycles"]).optional(),
  music: Music.optional(),
  scenes: z.record(SceneId, Scene).default({}),
  shots: z.array(Shot).min(1),
  captions: z.array(Caption).default([]),
  captionStyle: CaptionStyle.default("label"),
  punch: z.boolean().default(false),
  sfx: z.array(Sfx).default([]),
});

export type TimeRef = z.output<typeof TimeRef>;
export type Shot = z.output<typeof Shot>;
export type Transition = z.output<typeof Transition>;
export type CaptionStyle = z.output<typeof CaptionStyle>;
export type Scene = z.output<typeof Scene>;
export type Tone = z.output<typeof Tone>;
export type Platform = z.output<typeof Platform>;
export type Caption = z.output<typeof Caption>;
export type Sfx = z.output<typeof Sfx>;
export type Music = z.output<typeof Music>;
export type Input = z.output<typeof Input>;
export type Plan = z.output<typeof Plan>;
export type PlanInput = z.input<typeof Plan>;

export function parsePlan(raw: unknown): Plan {
  const result = Plan.safeParse(raw);
  if (!result.success) throw new PlanError("plan", zodIssues(result.error));
  return result.data;
}
