import { neutral } from "./neutral.ts";
import type { Theme } from "./theme.ts";

export interface Look {
  readonly mode: "dark" | "light";
  readonly background?: string | undefined;
  readonly accent?: string | undefined;
}

type Rgb = readonly [number, number, number];

const MIDDLE = 0.18;

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const hex = (value: Rgb): string => `#${value.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

export function mix(a: string, b: string, amount: number): string {
  const from = rgb(a);
  const to = rgb(b);
  return hex([0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * amount) as unknown as Rgb);
}

export function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function readable(color: string, on: string, least: number): string {
  const toward = luminance(on) > MIDDLE ? "#000000" : "#FFFFFF";
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, toward, step / 20);
    if (contrast(candidate, on) >= least) return candidate;
  }
  return toward;
}

const alpha = (color: string, value: number): string => `rgba(${rgb(color).join(",")},${value})`;

export function themeFor(look: Look | null | undefined): Theme {
  if (!look || (look.mode === "dark" && !look.background && !look.accent)) return neutral;
  const base = neutral.palette;
  const ground = look.background ?? (look.mode === "light" ? "#F4F5F7" : neutral.ground);
  const light = luminance(ground) > MIDDLE;
  const ink = readable(light ? "#14161A" : base.ink, ground, 4.5);
  const accent = look.accent ?? (light ? "#0E9F94" : base.concept);
  const concept = readable(accent, ground, 3);
  const loss = readable(light ? "#E0353B" : base.loss, ground, 3);
  const payoff = readable(light ? "#15924A" : base.payoff, ground, 3);
  const glow = look.accent || light ? alpha(accent, light ? 0.1 : 0.16) : "rgba(56,189,248,.16)";
  const dots = light ? alpha(ink, 0.07) : "rgba(148,163,184,.13)";
  const top = mix(ground, "#FFFFFF", light ? 0.45 : 0.045);
  const bottom = mix(ground, light ? ink : "#000000", light ? 0.05 : 0.12);
  const background = `radial-gradient(circle at 50% 6%,${glow},transparent 46%),radial-gradient(circle at 2px 2px,${dots} 1.6px,transparent 1.8px) 0 0/36px 36px,linear-gradient(180deg,${top},${bottom})`;
  return {
    ...neutral,
    name: light ? "light" : "dark",
    mode: light ? "light" : "dark",
    ground,
    palette: {
      ...base,
      ink,
      muted: readable(light ? mix(ink, ground, 0.42) : base.muted, ground, 4.5),
      surface: mix(ground, "#FFFFFF", light ? 0.8 : 0.08),
      edge: light ? mix(ground, ink, 0.16) : mix(ground, "#FFFFFF", 0.2),
      concept,
      loss,
      payoff,
      success: light ? "#16A34A" : base.success,
    },
    panel: { ...neutral.panel, background, edge: light ? alpha(ink, 0.14) : neutral.panel.edge },
    full: { background },
    caption: { ...neutral.caption, tones: { ...neutral.caption.tones, concept: readable(accent, "#0B0F17", 4.5) } },
  };
}
