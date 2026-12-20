import type { Area } from "../compile/safe.ts";
import { escapeHtml } from "../compile/html.ts";
import type { Tone } from "../plan/schema.ts";
import type { Theme } from "../theme/theme.ts";
import type { SceneContext } from "./types.ts";

export type Vars = Readonly<Record<string, string | number | boolean>>;

export interface Animator {
  set(target: string, vars: Vars, at: number): void;
  fromTo(target: string, from: Vars, to: Vars, at: number, duration: number, ease?: string, extra?: Vars): void;
  typeOn(prefix: string, text: string, start: number, end: number): void;
  script(): string;
}

function t6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function animator(): Animator {
  const init: string[] = [];
  const lines: string[] = [];
  const touched = new Set<string>();
  const json = (value: unknown): string => JSON.stringify(value);
  const set = (target: string, vars: Vars, at: number): void => {
    touched.add(target);
    if (at <= 0) init.push(`gsap.set(${json(target)}, ${json(vars)});`);
    else lines.push(`tl.set(${json(target)}, ${json(vars)}, ${t6(at)});`);
  };
  return {
    set,
    fromTo(target, from, to, at, duration, ease = "power2.out", extra = {}) {
      if (at <= 0) init.push(`gsap.set(${json(target)}, ${json(from)});`);
      else if (from["opacity"] === 0 && !touched.has(target)) init.push(`gsap.set(${json(target)}, {"opacity":0});`);
      touched.add(target);
      const vars = { ...to, duration: t6(duration), ease, immediateRender: false, ...extra };
      lines.push(`tl.fromTo(${json(target)}, ${json(from)}, ${json(vars)}, ${t6(Math.max(0, at))});`);
    },
    typeOn(prefix, text, start, end) {
      const count = [...text].length;
      for (let i = 0; i < count; i++) {
        set(`#${prefix}${i}`, { display: "inline" }, start + ((end - start) * i) / Math.max(count - 1, 1));
      }
    },
    script: () => [...init, ...lines].join("\n"),
  };
}

export function chars(prefix: string, text: string): string {
  return [...text].map((c, i) => `<span class="fx-ch" id="${prefix}${i}">${escapeHtml(c)}</span>`).join("");
}

export function lines(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br>");
}

export function cue(ctx: SceneContext, name: string, fallback: number): number {
  return ctx.cues[name]?.[0] ?? fallback;
}

export function cueList(ctx: SceneContext, name: string): readonly number[] {
  return ctx.cues[name] ?? [];
}

export function frames(ctx: SceneContext, count: number): number {
  return count / ctx.fps;
}

export function toneColor(theme: Theme, tone: Tone): string {
  return tone === "plain" ? theme.palette.ink : theme.palette[tone];
}

export function shade(theme: Theme, alpha: number): string {
  return theme.mode === "light" ? `rgba(32,38,50,${Math.round(alpha * 45) / 100})` : `rgba(0,0,0,${alpha})`;
}

export function tooMany(cueName: string, given: number, limit: number, what: string): string[] {
  return given > limit ? [`cue "${cueName}" has ${given} times, but the limit is ${limit} (${what})`] : [];
}

export const CHECK_SVG = '<svg viewBox="0 0 64 64"><path d="M12 34 L27 48 L53 16" pathLength="100"/></svg>';

export interface Pad {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

const NO_PAD: Pad = { top: 0, right: 0, bottom: 0, left: 0 };

export function framed(ctx: SceneContext, html: string, pad: Pad = NO_PAD, id = ""): string {
  const { x, y, scale } = ctx.content;
  const left = Math.round((x - pad.left * scale) * 100) / 100;
  const top = Math.round((y - pad.top * scale) * 100) / 100;
  const width = ctx.box.width + pad.left + pad.right;
  const height = ctx.box.height + pad.top + pad.bottom;
  return `<div class="fx-content"${id ? ` id="${id}"` : ""} style="left:${left}px;top:${top}px;width:${width}px;height:${height}px;transform:scale(${scale})">${html}</div>`;
}

export function center(ctx: SceneContext): string {
  const { x, y, scale } = ctx.content;
  return `${Math.round(x + (ctx.box.width * scale) / 2)}px ${Math.round(y + (ctx.box.height * scale) / 2)}px`;
}

export function fitFont(text: string, maxWidth: number, size: number, em = 0.66): number {
  const longest = Math.max(...text.split("\n").map((line) => [...line].length), 1);
  return Math.min(size, Math.floor(maxWidth / (longest * em)));
}

const NARROW = new Set([..." .,:;!'|Iil1jt"]);
const WIDE = new Set([..."MWmw@%"]);

export function fitWide(text: string, maxWidth: number, size: number, em = 0.7): number {
  const units = Math.max(...text.split("\n").map((line) => [...line].reduce((sum, char) => sum + (NARROW.has(char) ? 0.55 : WIDE.has(char) ? 1.25 : 1), 0)), 1);
  return Math.min(size, Math.floor(maxWidth / (units * em)));
}

export function cameraTimes(shots: number, times: readonly number[]): number[] {
  return times.length >= shots ? times.slice(0, shots) : [0, ...times].slice(0, shots);
}

export const CHROME = "data-layout-allow-safe-zone";

export const TYPE = { label: 44, body: 56, caption: 64, title: 96 } as const;

export function horizon(ctx: SceneContext, color: string): { readonly id: string; readonly css: string; readonly html: string; readonly around: Area } {
  const under = ctx.content.y + ctx.box.height * ctx.content.scale;
  const top = Math.round(Math.min(1400, Math.max(1000, under + 300)));
  const size = 2600;
  const ground = ctx.theme.ground;
  const id = `${ctx.id}-hz`;
  return {
    id,
    around: { left: 0, top: top + 60, right: ctx.width, bottom: ctx.height },
    css: `.fx-hz{position:absolute;left:${(ctx.width - size) / 2}px;top:${top}px;width:${size}px;height:${size}px;border-radius:50%;background:linear-gradient(180deg,color-mix(in srgb,${color} 62%,${ground}) 0%,color-mix(in srgb,${color} 46%,${ground}) 6%,color-mix(in srgb,${color} 34%,${ground}) 22%,color-mix(in srgb,${color} 22%,${ground}) 36%);box-shadow:0 -10px 90px color-mix(in srgb,${color} 45%,transparent),inset 0 4px 0 color-mix(in srgb,${color} 70%,#ffffff)}`,
    html: `<div class="fx-hz" id="${id}" ${CHROME}></div>`,
  };
}

export const BASE_CSS = `.fx-content{position:absolute;transform-origin:0 0}
.fx-ch{display:none}
.fx-caret{display:inline-block;width:6px;height:.92em;vertical-align:-.1em;margin-left:6px;border-radius:3px}`;
