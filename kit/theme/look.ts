import { alpha, luminance, MIDDLE, mix, readable } from "./colour.ts";
import { LOOKS, type LookName } from "./looks/index.ts";
import { coloursOf, type Tweaks } from "./looks/preset.ts";
import { neutral } from "./neutral.ts";
import type { Theme } from "./theme.ts";

export interface Look extends Tweaks {
  readonly preset?: LookName | undefined;
}

export function themeFor(look: Look | null | undefined): Theme {
  if (look?.preset) return LOOKS[look.preset].dress(coloursOf(LOOKS[look.preset], look));
  if (!look || (look.mode !== "light" && !look.background && !look.accent)) return neutral;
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
  const surface = mix(ground, "#FFFFFF", light ? 0.8 : 0.08);
  const versus = light
    ? `linear-gradient(180deg,color-mix(in srgb,${loss} 9%,${ground}),color-mix(in srgb,${loss} 15%,${ground}))`
    : `linear-gradient(180deg,color-mix(in srgb,${loss} 12%,${ground}),color-mix(in srgb,${loss} 6%,${ground}))`;
  return {
    ...neutral,
    name: light ? "light" : "dark",
    mode: light ? "light" : "dark",
    ground,
    palette: {
      ...base,
      ink,
      muted: readable(light ? mix(ink, ground, 0.42) : base.muted, ground, 4.5),
      surface,
      edge: light ? mix(ground, ink, 0.16) : mix(ground, "#FFFFFF", 0.2),
      concept,
      loss,
      payoff,
      select: loss,
      success: light ? "#16A34A" : base.success,
    },
    sheet: { ...neutral.sheet, chip: ground },
    on: { ...neutral.on, concept: ground, select: ground },
    tag: light ? { background: ink, color: ground } : { ...neutral.tag, color: ink },
    stage: {
      ...neutral.stage,
      follows: "look",
      backdrop: {
        light: light ? "radial-gradient(70% 40% at 50% 44%,rgba(255,255,255,.55) 0%,rgba(255,255,255,0) 100%)" : neutral.stage.backdrop.light,
        dark: light ? "radial-gradient(120% 80% at 50% 42%,#1d2940 0%,#0f1729 60%,#0b1120 100%)" : "radial-gradient(60% 34% at 50% 46%,rgba(255,255,255,.1) 0%,rgba(255,255,255,0) 100%)",
      },
      ink: { ...neutral.stage.ink, dark: light ? "#f8fafc" : ink },
      plinth: surface,
    },
    versus,
    panel: { ...neutral.panel, background, edge: light ? alpha(ink, 0.14) : neutral.panel.edge },
    full: { background },
    caption: { ...neutral.caption, tones: { ...neutral.caption.tones, concept: readable(accent, "#0B0F17", 4.5) } },
  };
}
