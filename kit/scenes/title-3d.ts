import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { Tone } from "../plan/schema.ts";
import type { Theme } from "../theme/theme.ts";
import { foot } from "./foot.ts";
import { animator, BASE_CSS, caps, cased, cue, fitFont, fitWide, framed, heavy, pill, strong, toneColor, track, TYPE } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 760;
const DEPTH = 22;
const KICKER = 92;

const Props = z.strictObject({
  kicker: text.optional(),
  lines: z.array(text).min(1).max(2),
  tone: Tone.default("concept"),
});

function geometry(props: z.output<typeof Props>, theme: Theme): { sizes: number[]; height: number; top: number } {
  const sizes = props.lines.map((line) => fitFont(cased(theme, line), Math.round(WIDTH * 0.8), Math.round(230 * theme.set.scale), 0.74, theme.set.display));
  const top = props.kicker ? KICKER : 0;
  return { sizes, top, height: top + Math.ceil(sizes.reduce((sum, size) => sum + size * 1.02, 0)) + 40 };
}

function mix(color: string, amount: number, side: string): string {
  return `color-mix(in srgb, ${color} ${Math.round((1 - amount) * 100)}%, ${side})`;
}

export const title3d = defineScene({
  name: "title-3d",
  slots: ["full"],
  props: Props,
  cues: { in: { many: false, required: false } },
  box: (props, _slot, theme) => {
    const { height } = geometry(props, theme);
    return { width: WIDTH, height, textHeight: height };
  },
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const { sizes, top, height } = geometry(props, theme);
    const step = Math.max(theme.shape.depth < 1 ? 1 : 2, Math.round((Math.max(...sizes) / 230) * 4 * theme.shape.depth));
    const color = props.tone === "plain" ? theme.palette.ink : toneColor(theme, props.tone);
    const enter = cue(ctx, "in", 0.1);
    const lines = props.lines.map((line, i) => `<div style="font-size:${sizes[i]}px">${escapeHtml(line)}</div>`).join("");
    const layers = Array.from({ length: DEPTH }, (_, i) => DEPTH - 1 - i)
      .map((k) => {
        const front = k === 0;
        const paint = front && !theme.shape.gloss ? `color:${color}` : front ? `background:linear-gradient(180deg,${theme.mode === "light" ? `color-mix(in srgb,${color} 72%,#ffffff)` : "#ffffff"} 0%,${color} 70%);-webkit-background-clip:text;background-clip:text;color:transparent` : `color:${mix(color, 0.35 + (k / DEPTH) * 0.55, theme.shape.side)}`;
        return `<div class="t3-layer"${front ? "" : ' aria-hidden="true" data-layout-ignore'} style="transform:translateZ(${-k * step}px);${paint}">${lines}</div>`;
      })
      .join("");
    const base = foot(ctx, color, props.lines.join(" "));
    const tl = animator(theme.motion);
    tl.fromTo(`#${base.id}`, { y: 180, opacity: 0 }, { y: 0, opacity: 1 }, enter, 0.8, "power3.out");
    if (props.kicker) tl.fromTo(`#${id}-k`, { y: 20, opacity: 0 }, { y: 0, opacity: 1 }, enter + 0.4, 0.3, "power3.out");
    tl.fromTo(`#${id}-rig`, { rotationX: 60, rotationY: -24, scale: 0.6, y: -80, opacity: 0 }, { rotationX: 12, rotationY: -10, scale: 1, y: 0, opacity: 1 }, enter, 0.9, "power3.out");
    const drift = Math.max(0.2, ctx.duration - enter - 0.9);
    tl.fromTo(`#${id}-rig`, { rotationX: 12, rotationY: -10 }, { rotationX: 7, rotationY: -3 }, enter + 0.9, drift, "sine.inOut");
    const css = `${BASE_CSS}
.t3-k{position:absolute;left:0;top:0;width:${WIDTH}px;height:${KICKER}px;display:flex;align-items:center;justify-content:center}
.t3-k span{white-space:nowrap;padding:10px 22px;border-radius:${pill(theme)}px;background:${theme.tag.background};font:${strong(theme, 800)} ${TYPE.body}px/1 "${theme.type.body}";letter-spacing:${theme.set.caps === "none" ? "-.01em" : ".14em"};${caps(theme)}color:${theme.tag.color}}
.t3-stage{position:absolute;left:0;top:${top}px;width:${WIDTH}px;height:${height - top}px;perspective:1600px;perspective-origin:50% 40%}
.t3-rig{position:absolute;inset:0;transform-style:preserve-3d}
.t3-layer:last-child{filter:drop-shadow(0 6px 10px rgba(0,0,0,.35))}
.t3-layer{position:absolute;left:${Math.round(WIDTH * 0.08)}px;top:20px;width:${Math.round(WIDTH * 0.84)}px;white-space:nowrap;text-align:center;font:${heavy(theme, 900)} 100px/1.02 "${theme.type.display}";${caps(theme)}letter-spacing:${track(theme, "-.01em")};backface-visibility:hidden}
${base.css}`;
    const kickerSize = props.kicker ? Math.max(TYPE.label, fitWide(cased(theme, props.kicker), WIDTH - 80 - (theme.set.body && theme.set.caps === "all" ? props.kicker.length * 8 : 0), TYPE.body, 0.86, theme.set.body)) : TYPE.body;
    const kicker = props.kicker ? `<div class="t3-k" id="${id}-k"><span style="font-size:${kickerSize}px">${escapeHtml(props.kicker)}</span></div>` : "";
    const html = `<div id="${id}-s">${base.html}${framed(ctx, `${kicker}<div class="t3-stage"><div class="t3-rig" id="${id}-rig">${layers}</div></div>`)}</div>`;
    return { css, html, script: tl.script(), around: [base.around] };
  },
});
