import type { z } from "zod";
import type { Area, Box, Placement } from "../compile/safe.ts";
import type { SceneType, Slot } from "../plan/resolve.ts";
import type { Theme } from "../theme/theme.ts";
import type { Manifest } from "./assembly-motion.ts";

export interface LoadedModel {
  readonly url: string;
  readonly manifest: Manifest;
}

export interface SceneContext {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly start: number;
  readonly duration: number;
  readonly theme: Theme;
  readonly cues: Readonly<Record<string, readonly number[]>>;
  readonly box: Box;
  readonly content: Placement;
  readonly picture: Area;
  readonly safe: Area;
  readonly behind?: boolean;
  readonly models?: ReadonlyMap<string, LoadedModel>;
  readonly finish?: string;
}

export interface SceneMarkup {
  readonly css: string;
  readonly html: string;
  readonly script: string;
  readonly three?: boolean;
  readonly around?: readonly Area[];
  readonly cameras?: readonly number[];
  readonly files?: ReadonlyMap<string, string>;
}

export interface SceneKind<S extends z.ZodType = z.ZodType> extends SceneType {
  readonly props: S;
  box(props: z.output<S>, slot: Slot, theme: Theme): Box;
  render(props: z.output<S>, ctx: SceneContext): SceneMarkup;
  check?(props: z.output<S>, cueCounts: Readonly<Record<string, number>>): readonly string[];
}

export function defineScene<S extends z.ZodType>(kind: SceneKind<S>): SceneKind<S> {
  return kind;
}
