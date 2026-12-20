import type { Tone } from "../plan/schema.ts";

export const CANVAS = { width: 1080, height: 1920 } as const;

export interface FontFile {
  readonly family: string;
  readonly file: string;
  readonly weight: string;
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
    readonly people: readonly string[];
  };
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
