import type { ResolvedShot } from "../plan/resolve.ts";
import type { Cutting, Theme } from "../theme/theme.ts";
import { CANVAS } from "../theme/theme.ts";
import { seconds } from "./html.ts";

export type Layer = "full" | "panel";

export interface Cut {
  readonly style: Cutting["transition"];
  readonly layer: Layer | null;
  readonly arriving: boolean;
  readonly before: number;
  readonly after: number;
}

const OUT = 4 / 30;
const IN: Readonly<Record<Cutting["transition"], number>> = { zoom: 0.3, whip: 0.27, push: 0.3, wipe: 0.33, flash: 0.23 };
const ZOOM = 1.16;
const WHIP = { scale: 1.5, shift: 160, blur: 40 } as const;
const FLASH = 0.8;

const layerOf = (shot: ResolvedShot): Layer | null => (shot.layout === "full" ? "full" : shot.layout === "split" ? "panel" : null);

function moving(previous: ResolvedShot, shot: ResolvedShot): { layer: Layer; arriving: boolean } | null {
  const [from, to] = [layerOf(previous), layerOf(shot)];
  if (from === to) return null;
  if (from === "full" || to === "full") return { layer: "full", arriving: to === "full" };
  return { layer: "panel", arriving: to === "panel" };
}

export function cutsOf(shots: readonly ResolvedShot[], theme: Theme, fps: number): (Cut | null)[] {
  return shots.map((shot, k) => {
    const previous = shots[k - 1];
    if (!shot.transition || shot.transition === "cut" || !previous) return null;
    const asked = shot.transition === "look" ? theme.cutting.transition : shot.transition;
    const move = asked === "push" || asked === "wipe" ? moving(previous, shot) : null;
    const style = (asked === "push" || asked === "wipe") && !move ? "zoom" : asked;
    const after = Math.max(2, Math.min(Math.round(IN[style] * theme.motion.tempo * fps), Math.floor((shot.end - shot.start) / 2)));
    const before = Math.min(Math.round(OUT * fps), Math.floor((previous.end - previous.start) / 3));
    return { style, layer: move?.layer ?? null, arriving: move?.arriving ?? false, before, after };
  });
}

export function readingShots(shots: readonly ResolvedShot[], cuts: readonly (Cut | null)[]): readonly ResolvedShot[] {
  const wait = (k: number): number => {
    const cut = cuts[k];
    return cut?.layer && !cut.arriving ? Math.round(cut.after * 0.75) : 0;
  };
  return cuts.some((cut) => cut?.layer) ? shots.map((shot, k) => ({ ...shot, start: shot.start + wait(k), end: shot.end + wait(k + 1) })) : shots;
}

export interface CutMarkup {
  readonly world: boolean;
  readonly css: string;
  readonly defs: string;
  readonly overlay: string;
  readonly lines: readonly string[];
}

export function cutMarkup(cuts: readonly (Cut | null)[], shots: readonly ResolvedShot[], panelOf: (shot: number) => number, fps: number): CutMarkup {
  const at = (frame: number): number => Number(seconds(frame, fps));
  const lines: string[] = [];
  const move = (target: string, from: object, to: object, start: number, frames: number, ease: string): void => {
    lines.push(`tl.fromTo(${JSON.stringify(target)}, ${JSON.stringify(from)}, ${JSON.stringify({ ...to, duration: at(frames), ease, immediateRender: false })}, ${at(start)});`);
  };
  const set = (target: string, vars: object, frame: number): void => {
    lines.push(`tl.set(${JSON.stringify(target)}, ${JSON.stringify(vars)}, ${at(frame)});`);
  };
  cuts.forEach((cut, k) => {
    const shot = shots[k];
    if (!cut || !shot) return;
    const { start } = shot;
    if (cut.style === "zoom") {
      move("#world", { scale: 1 }, { scale: ZOOM }, start - cut.before, cut.before, "power2.in");
      move("#world", { scale: ZOOM }, { scale: 1 }, start, cut.after, "power3.out");
    }
    if (cut.style === "whip") {
      const [rest, gone, come] = [{ x: 0, scale: 1 }, { x: -WHIP.shift, scale: WHIP.scale }, { x: WHIP.shift, scale: WHIP.scale }];
      const blur = (value: number): object => ({ attr: { stdDeviation: `${value} 0` } });
      set("#world", { filter: "url(#whip)" }, start - cut.before);
      move("#world", rest, gone, start - cut.before, cut.before, "power2.in");
      move("#whip feGaussianBlur", blur(0), blur(WHIP.blur), start - cut.before, cut.before, "power2.in");
      move("#world", come, rest, start, cut.after, "power3.out");
      move("#whip feGaussianBlur", blur(WHIP.blur), blur(0), start, cut.after, "power3.out");
      set("#world", { filter: "none" }, start + cut.after);
    }
    if (cut.style === "flash") move("#flash", { opacity: FLASH }, { opacity: 0 }, start, cut.after, "power2.out");
    if (!cut.layer) return;
    const ease = cut.arriving ? "power3.out" : "power3.in";
    if (cut.layer === "full") {
      const [shown, hidden] = cut.style === "push" ? [{ y: 0 }, { y: cut.arriving ? CANVAS.height : -CANVAS.height }] : [{ clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: cut.arriving ? "inset(0% 100% 0% 0%)" : "inset(0% 0% 0% 100%)" }];
      move("#full", cut.arriving ? hidden : shown, cut.arriving ? shown : hidden, start, cut.after, ease);
      if (!cut.arriving) set("#full", shown, start + cut.after);
      return;
    }
    const height = panelOf(cut.arriving ? k : k - 1);
    if (cut.style === "push") {
      move("#panel", { y: cut.arriving ? -height : 0 }, { y: cut.arriving ? 0 : -height }, start, cut.after, ease);
      move("#seam", { y: cut.arriving ? -3 : height - 3 }, { y: cut.arriving ? height - 3 : -3 }, start, cut.after, ease);
      if (!cut.arriving) set("#panel", { y: 0 }, start + cut.after);
    } else {
      const clip = (shown: number): object => ({ clipPath: `inset(0px 0px ${CANVAS.height - shown}px 0px)` });
      move("#panel", clip(cut.arriving ? 0 : height), clip(cut.arriving ? height : 0), start, cut.after, ease);
      move("#seam", { y: cut.arriving ? -3 : height - 3 }, { y: cut.arriving ? height - 3 : -3 }, start, cut.after, ease);
    }
  });
  const world = cuts.some((cut) => cut?.style === "zoom" || cut?.style === "whip");
  const whip = cuts.some((cut) => cut?.style === "whip");
  const flash = cuts.some((cut) => cut?.style === "flash");
  return {
    world,
    css: `${world ? "#world{position:absolute;inset:0;z-index:1;transform-origin:50% 50%}\n" : ""}${flash ? "#flash{position:absolute;inset:0;z-index:18;background:#fff;opacity:0;pointer-events:none}\n" : ""}`,
    defs: whip ? `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="whip" x="-20%" y="0%" width="140%" height="100%"><feGaussianBlur stdDeviation="0 0"></feGaussianBlur></filter></svg>\n` : "",
    overlay: flash ? `<div id="flash" aria-hidden="true" data-layout-ignore></div>\n` : "",
    lines,
  };
}
