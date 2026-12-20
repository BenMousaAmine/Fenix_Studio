import { escapeHtml } from "../compile/html.ts";
import type { Tone } from "../plan/schema.ts";
import { neutral } from "../theme/neutral.ts";
import type { Advances, Motion, Theme } from "../theme/theme.ts";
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

const ENTRY = new Set(["x", "y", "scale", "rotation", "filter", "opacity", "autoAlpha"]);
const FAR = 150;

const num = (value: string | number | boolean | undefined, fallback: number): number => (typeof value === "number" ? value : fallback);

function eased(motion: Motion, ease: string): string {
  return motion.ease[ease] ?? motion.ease[ease.replace(/\(.*$/, "")] ?? ease;
}

interface Entry {
  readonly from: Vars;
  readonly to: Vars;
  readonly tempo: number;
  readonly ease: string;
}

function arrival(motion: Motion, from: Vars, to: Vars, ease: string): Entry {
  const plain = { from, to, tempo: 1, ease: eased(motion, ease) };
  const key = "autoAlpha" in from ? "autoAlpha" : "opacity";
  const keys = [...Object.keys(from), ...Object.keys(to)];
  const enters = from[key] === 0 && num(to[key], 0) > 0;
  const leaves = num(from[key], 0) > 0 && to[key] === 0;
  if (motion.arrive === "rise" || !(enters || leaves) || !keys.every((name) => ENTRY.has(name)) || keys.every((name) => name === key)) return plain;
  const { filter: _from, ...start } = from;
  const { filter: _to, ...end } = to;
  if (leaves) return { ...plain, from: start, to: end };
  const far = Math.abs(num(from["y"], 0) - num(to["y"], 0)) >= FAR;
  const rest = { ...end, y: num(to["y"], 0), scale: num(to["scale"], 1), rotation: num(to["rotation"], 0) };
  const hidden = { ...rest, [key]: 0 };
  if (motion.arrive === "wipe") return { from: { ...rest, clipPath: "inset(-200px 100% -200px -200px)" }, to: { ...rest, clipPath: "inset(-200px -40% -200px -200px)" }, tempo: motion.tempo, ease: "power2.out" };
  if (far) return { ...plain, from: { ...hidden, y: num(from["y"], 0) }, to: rest, tempo: motion.tempo };
  if (motion.arrive === "snap") return { from: hidden, to: rest, tempo: motion.tempo * 0.7, ease: "steps(3)" };
  if (motion.arrive === "spring") return { from: { ...hidden, y: rest.y + 46, scale: rest.scale * 0.92 }, to: rest, tempo: motion.tempo, ease: "back.out(1.5)" };
  return { from: { ...hidden, y: rest.y - 26, scale: rest.scale * 1.14, rotation: rest.rotation - 4 }, to: rest, tempo: motion.tempo, ease: "back.out(1.3)" };
}

export function animator(motion: Motion = neutral.motion): Animator {
  const init: string[] = [];
  const lines: string[] = [];
  const touched = new Set<string>();
  const json = (value: unknown): string => JSON.stringify(value);
  const set = (target: string, vars: Vars, at: number): void => {
    touched.add(target);
    const { filter, ...bare } = vars;
    const kept = motion.arrive !== "rise" && filter !== undefined && vars["autoAlpha"] === 0 ? bare : vars;
    if (at <= 0) init.push(`gsap.set(${json(target)}, ${json(kept)});`);
    else lines.push(`tl.set(${json(target)}, ${json(kept)}, ${t6(at)});`);
  };
  return {
    set,
    fromTo(target, from, to, at, duration, ease = "power2.out", extra = {}) {
      const entry = arrival(motion, from, to, ease);
      if (at <= 0) init.push(`gsap.set(${json(target)}, ${json(entry.from)});`);
      else if (from["opacity"] === 0 && !touched.has(target)) init.push(`gsap.set(${json(target)}, {"opacity":0});`);
      touched.add(target);
      const vars = { ...entry.to, duration: t6(duration * entry.tempo), ease: entry.ease, immediateRender: false, ...extra };
      lines.push(`tl.fromTo(${json(target)}, ${json(entry.from)}, ${json(vars)}, ${t6(Math.max(0, at))});`);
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

export const round = (theme: Theme, px: number): number => Math.round(px * theme.shape.round);

export const pill = (theme: Theme): number => (theme.shape.round < 0.5 ? round(theme, 40) : 999);

export const cast = (theme: Theme, offset: string, alpha: number): string => theme.shape.cast?.(alpha) ?? `${offset} ${shade(theme, alpha)}`;

export const heavy = (theme: Theme, weight: number): number => theme.set.displayWeight ?? weight;

export const strong = (theme: Theme, weight: number): number => Math.max(400, weight - theme.set.lighten);

export const track = (theme: Theme, given: string): string => theme.set.tracking ?? given;

const capital = (theme: Theme, scene: boolean): boolean => theme.set.caps === "all" || (theme.set.caps === "scene" && scene);

export const caps = (theme: Theme, scene = true): string => (capital(theme, scene) ? "text-transform:uppercase;" : "");

export const cased = (theme: Theme, text: string, scene = true): string => (capital(theme, scene) ? text.toUpperCase() : text);

export const paint = (theme: Theme, color: string, share: number): string => (theme.shape.gloss ? `linear-gradient(180deg,color-mix(in srgb,${color} ${share}%,#fff),${color})` : color);

export function textWidth(text: string, advances: Advances): number {
  return Math.max(...text.split("\n").map((line) => [...line].reduce((sum, char) => sum + (advances[char] ?? 0.7), 0)), 0.2);
}

export function fitLines(text: string, maxWidth: number, size: number, most: number, advances: Advances): number {
  const space = advances[" "] ?? 0.3;
  const rows = (at: number): number =>
    text.split("\n").reduce((sum, line) => {
      let used = 0;
      let count = 1;
      for (const word of line.split(" ")) {
        const wide = textWidth(word, advances) * at;
        if (used > 0 && used + space * at + wide > maxWidth) {
          count++;
          used = wide;
        } else used += (used > 0 ? space * at : 0) + wide;
      }
      return sum + count;
    }, 0);
  let chosen = fitFont(text.replace(/ /g, "\n"), maxWidth, size, 0, advances);
  while (chosen > 36 && rows(chosen) > most) chosen--;
  return chosen;
}

export function fitFont(text: string, maxWidth: number, size: number, em = 0.66, advances: Advances | null = null): number {
  if (advances) return Math.min(size, Math.floor((maxWidth * 0.985) / textWidth(text, advances)));
  const longest = Math.max(...text.split("\n").map((line) => [...line].length), 1);
  return Math.min(size, Math.floor(maxWidth / (longest * em)));
}

const NARROW = new Set([..." .,:;!'|Iil1jt"]);
const WIDE = new Set([..."MWmw@%"]);

export function fitWide(text: string, maxWidth: number, size: number, em = 0.7, advances: Advances | null = null): number {
  if (advances) return fitFont(text, maxWidth, size, em, advances);
  const units = Math.max(...text.split("\n").map((line) => [...line].reduce((sum, char) => sum + (NARROW.has(char) ? 0.55 : WIDE.has(char) ? 1.25 : 1), 0)), 1);
  return Math.min(size, Math.floor(maxWidth / (units * em)));
}

export function cameraTimes(shots: number, times: readonly number[]): number[] {
  return times.length >= shots ? times.slice(0, shots) : [0, ...times].slice(0, shots);
}

export const CHROME = "data-layout-allow-safe-zone";

export const TYPE = { label: 44, body: 56, caption: 64, title: 96 } as const;

export const BASE_CSS = `.fx-content{position:absolute;transform-origin:0 0}
.fx-ch{display:none}
.fx-caret{display:inline-block;width:6px;height:.92em;vertical-align:-.1em;margin-left:6px;border-radius:3px}`;
