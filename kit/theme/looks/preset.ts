import { readFileSync } from "node:fs";
import { alpha, luminance, MIDDLE, mix, over, readable } from "../colour.ts";
import { neutral } from "../neutral.ts";
import type { Advances, Theme } from "../theme.ts";

type Mode = "dark" | "light";
type Words = Readonly<Record<"en" | "it" | "fr", string>>;

export interface Palette {
  readonly ground: string;
  readonly surface: string;
  readonly ink: string;
  readonly muted: string;
  readonly edge: string;
  readonly concept: string;
  readonly loss: string;
  readonly payoff: string;
}

export interface Colours extends Palette {
  readonly mode: Mode;
}

export interface LookPreset {
  readonly name: string;
  readonly title: Words;
  readonly intent: Words;
  readonly reference: string;
  readonly home: Mode;
  readonly palettes: Readonly<Record<Mode, Palette>>;
  dress(colours: Colours): Theme;
}

export interface Tweaks {
  readonly mode?: Mode | undefined;
  readonly background?: string | undefined;
  readonly accent?: string | undefined;
}

const READ = 4.6;

const metrics = JSON.parse(readFileSync(new URL("../../assets/fonts/metrics.json", import.meta.url), "utf8")) as Readonly<Record<string, Advances>>;

export function advances(file: string, weight: number): Advances {
  const found = metrics[`${file}:${weight}`];
  if (!found) throw new Error(`no measured widths for ${file} at weight ${weight}: run media/font_metrics.py`);
  return found;
}

export function coloursOf(preset: LookPreset, tweaks: Tweaks): Colours {
  const ground = tweaks.background ?? preset.palettes[tweaks.mode ?? preset.home].ground;
  const mode: Mode = luminance(ground) > MIDDLE ? "light" : "dark";
  const base = preset.palettes[mode];
  const surface = tweaks.background ? mix(ground, "#FFFFFF", mode === "light" ? 0.7 : 0.08) : base.surface;
  const tone = (color: string): string => readable(readable(color, ground, READ), surface, READ);
  return {
    mode,
    ground,
    surface,
    ink: tone(base.ink),
    muted: tone(base.muted),
    edge: tweaks.background ? mix(ground, base.ink, 0.22) : base.edge,
    concept: tone(tweaks.accent ?? base.concept),
    loss: tone(base.loss),
    payoff: tone(base.payoff),
  };
}

export function dressed(c: Colours): Pick<Theme, "mode" | "ground" | "palette" | "sheet" | "on" | "tag" | "versus"> {
  const field = mix(c.surface, c.ink, 0.07);
  return {
    mode: c.mode,
    ground: c.ground,
    palette: {
      ink: c.ink,
      muted: c.muted,
      surface: c.surface,
      edge: c.edge,
      concept: c.concept,
      loss: c.loss,
      payoff: c.payoff,
      success: c.payoff,
      paper: c.surface,
      paperInk: c.ink,
      marker: c.loss,
      highlight: mix(c.surface, c.concept, 0.38),
      select: c.concept,
      people: [c.concept, mix(c.ink, c.surface, 0.3), mix(c.ink, c.surface, 0.55), mix(c.concept, c.surface, 0.45)],
    },
    sheet: {
      page: c.surface,
      note: c.surface,
      ink: c.ink,
      noteInk: c.ink,
      soft: c.muted,
      faint: readable(c.muted, field, READ),
      line: mix(c.surface, c.ink, 0.16),
      field,
      caret: c.concept,
      button: field,
      send: c.surface,
      chip: c.ink,
    },
    on: { concept: over(c.concept), select: over(c.concept), tag: over(c.loss), stamp: over(c.loss), success: over(c.payoff) },
    tag: { background: c.ink, color: c.ground },
    versus: mix(c.ground, c.loss, c.mode === "light" ? 0.14 : 0.16),
  };
}

export const edgeOf = (c: Colours, toward: string, amount: number): string => (c.mode === "light" ? mix(c.ink, toward, amount) : mix(c.ground, "#000000", 0.35));

export function stageInk(c: Colours): Pick<Theme["stage"], "ink" | "chip"> {
  const light = c.mode === "light" ? c : { ink: "#16181C", surface: "#FFFFFF" };
  const dark = c.mode === "dark" ? c : { ink: "#F6F7F9", surface: "#14161A" };
  return { ink: { light: light.ink, dark: dark.ink }, chip: { light: alpha(light.surface, 0.94), dark: alpha(dark.surface, 0.92) } };
}

export const house = neutral;
