import type { CaptionStyle, Tone, Transition } from "../plan/schema.ts";
import type { Rigs } from "./rigs.ts";

export const CANVAS = { width: 1080, height: 1920 } as const;

export interface FontFile {
  readonly family: string;
  readonly file: string;
  readonly weight: string;
}

export type Advances = Readonly<Record<string, number>>;

export interface Typeset {
  readonly display: Advances | null;
  readonly body: Advances | null;
  readonly displayWeight: number | null;
  readonly lighten: number;
  readonly caps: "scene" | "all" | "none";
  readonly tracking: string | null;
  readonly scale: number;
  readonly align: "center" | "left";
}

export interface Shape {
  readonly round: number;
  readonly disc: string;
  readonly tilt: number;
  readonly gloss: boolean;
  readonly glow: boolean;
  readonly side: string;
  readonly depth: number;
  readonly cast: ((alpha: number) => string) | null;
}

export interface Sheet {
  readonly page: string;
  readonly note: string;
  readonly ink: string;
  readonly noteInk: string;
  readonly soft: string;
  readonly faint: string;
  readonly line: string;
  readonly field: string;
  readonly caret: string;
  readonly button: string;
  readonly send: string;
  readonly chip: string;
}

export interface Surface {
  readonly metalness: number;
  readonly roughness: number;
  readonly clearcoat: number;
  readonly clearcoatRoughness: number;
}

export interface Stage {
  readonly rigs: Rigs;
  readonly follows: "product" | "look";
  readonly backdrop: Readonly<Record<"light" | "dark", string>>;
  readonly ink: Readonly<Record<"light" | "dark", string>>;
  readonly chip: Readonly<Record<"light" | "dark", string>>;
  readonly shadow: Readonly<Record<"light" | "dark", number>>;
  readonly floor: "none" | "grid" | "disc";
  readonly floorColor: string;
  readonly plinth: string;
  readonly plain: string;
  readonly surface: Surface | null;
}

export interface Motion {
  readonly arrive: "rise" | "spring" | "wipe" | "snap" | "settle";
  readonly tempo: number;
  readonly ease: Readonly<Record<string, string>>;
}

export interface Cutting {
  readonly transition: Exclude<Transition, "cut" | "look">;
  readonly captions: Exclude<CaptionStyle, "label" | "look">;
}

export interface Finish {
  readonly texture: string | null;
  readonly opacity: number;
  readonly blend: string;
  readonly shade: string;
}

export interface Theme {
  readonly name: string;
  readonly mode: "dark" | "light";
  readonly ground: string;
  readonly fonts: readonly FontFile[];
  readonly type: {
    readonly display: string;
    readonly body: string;
    readonly mono: string;
    readonly hand: string;
    readonly typewriter: string;
  };
  readonly palette: {
    readonly ink: string;
    readonly muted: string;
    readonly surface: string;
    readonly edge: string;
    readonly concept: string;
    readonly loss: string;
    readonly payoff: string;
    readonly success: string;
    readonly paper: string;
    readonly paperInk: string;
    readonly marker: string;
    readonly highlight: string;
    readonly select: string;
    readonly people: readonly string[];
  };
  readonly set: Typeset;
  readonly shape: Shape;
  readonly sheet: Sheet;
  readonly on: Readonly<Record<"concept" | "select" | "tag" | "stamp" | "success", string>>;
  readonly tag: { readonly background: string; readonly color: string };
  readonly foot: "horizon" | "window" | "masthead" | "section" | "cutouts";
  readonly motion: Motion;
  readonly cutting: Cutting;
  readonly stage: Stage;
  readonly versus: string;
  readonly finish: Finish | null;
  readonly minScale: number;
  readonly maxScale: number;
  readonly safeMargin: number;
  readonly panel: {
    readonly minHeight: number;
    readonly maxHeight: number;
    readonly inset: number;
    readonly background: string;
    readonly edge: string;
    readonly shadow: string;
  };
  readonly full: {
    readonly background: string;
  };
  readonly caption: {
    readonly font: string;
    readonly size: number;
    readonly weight: number;
    readonly lineHeight: number;
    readonly letterSpacing: string;
    readonly uppercase: boolean;
    readonly color: string;
    readonly box: string;
    readonly border: string;
    readonly radius: number;
    readonly padding: string;
    readonly shadow: string;
    readonly height: number;
    readonly tones: Readonly<Record<Tone, string>>;
    readonly fills: Readonly<Record<Tone, string>> | null;
    readonly extra: string;
    readonly wide: number;
    readonly enter: { readonly from: Readonly<Record<string, number>>; readonly seconds: number; readonly ease: string } | null;
    readonly seamGap: number;
    readonly y: {
      readonly full: number;
      readonly speaker: number;
      readonly speakerLow: number;
    };
  };
  readonly framing: {
    readonly eyeRatio: number;
    readonly eyeSlack: number;
    readonly eyeRoom: number;
    readonly chinLimit: number;
  };
}

export function fontFaces(theme: Theme): string {
  return theme.fonts
    .map((font) => `@font-face{font-family:"${font.family}";src:url("assets/fonts/${font.file}") format("woff2");font-weight:${font.weight}}`)
    .join("\n");
}
