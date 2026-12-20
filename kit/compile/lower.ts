import type { ResolvedShot } from "../plan/resolve.ts";
import { CANVAS, type Theme } from "../theme/theme.ts";
import type { ShotView } from "./camera.ts";
import { composition, escapeHtml, seconds } from "./html.ts";
import { allowedX, type Band } from "./safe.ts";
import { textWidth } from "../scenes/kit.ts";
import type { Advances } from "../theme/theme.ts";

export interface LowerClip {
  readonly start: number;
  readonly end: number;
  readonly title: string;
  readonly note: string | null;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly height: number;
}

const TITLE = { most: 76, least: 52, em: 0.6 } as const;
const NOTE = { size: 46, em: 0.56 } as const;
const PAD = { x: 34, y: 20 } as const;
const BAR = 12;
const AIR = 18;

export function lowerClip(shot: ResolvedShot, view: ShotView | undefined, theme: Theme, bands: readonly Band[], caption: { readonly top: number; readonly bottom: number } | null): LowerClip | null {
  const { lower } = shot;
  if (!lower) return null;
  const face = view?.face;
  const forehead = face ? face.eyes - (face.eyes - face.top) / 2 : 0;
  const wide = (text: string, advances: Advances | null, em: number): number => (advances ? textWidth(theme.set.caps === "all" ? text.toUpperCase() : text, advances) * 1.04 : [...text].length * em);
  const noteWidth = wide(lower.note ?? "", theme.set.body, NOTE.em) * NOTE.size;
  const spots: { top: number; left: number; size: number; height: number }[] = [];
  const [first, last] = [Math.min(...bands.map((band) => band.top)), Math.max(...bands.map((band) => band.bottom))];
  for (let size = TITLE.most; size >= TITLE.least && spots.length === 0; size -= 4) {
    const height = Math.round(size * 1.12 + (lower.note ? NOTE.size * 1.3 : 0) + PAD.y * 2);
    const width = Math.max(wide(lower.title, theme.set.display, TITLE.em) * size, noteWidth) + PAD.x * 2 + BAR;
    for (let top = Math.floor(last - height); top >= first; top -= 4) {
      const xs = allowedX(bands, top, top + height);
      if (!xs || xs.right - xs.left < width) continue;
      if (face && top < face.bottom + AIR && top + height > forehead) continue;
      if (caption !== null && top < caption.bottom + AIR && top + height > caption.top - AIR) continue;
      spots.push({ top, left: xs.left, size, height });
      break;
    }
  }
  const spot = spots[0];
  return spot ? { start: shot.start, end: shot.end, title: lower.title, note: lower.note, x: Math.round(spot.left), y: spot.top, size: spot.size, height: spot.height } : null;
}

export function lowersComposition(clips: readonly LowerClip[], theme: Theme, fps: number): string {
  const { palette, type, set, shape } = theme;
  const css = `.low{position:absolute}
.low>div{display:flex;align-items:stretch;background:${palette.surface};border-radius:${Math.round(20 * shape.round)}px;overflow:hidden;box-shadow:${shape.cast ? shape.cast(0.4) : "0 14px 40px rgba(0,0,0,.35)"}}
.low u{width:${BAR}px;background:${palette.concept}}
.low p{padding:${PAD.y}px ${PAD.x}px;white-space:nowrap}
.low b{display:block;font:${set.displayWeight ?? 800} 1em/1.12 "${type.display}",sans-serif;color:${palette.ink}${set.tracking ? `;letter-spacing:${set.tracking}` : ""}${set.caps === "all" ? ";text-transform:uppercase" : ""}}
.low span{display:block;font:600 ${NOTE.size}px/1.3 "${type.body}",sans-serif;color:${palette.muted}}`;
  const html = clips
    .map((clip, i) => `<div id="low-${i}" class="clip low" data-start="${seconds(clip.start, fps)}" data-duration="${seconds(clip.end - clip.start, fps)}" data-track-index="0" style="left:${clip.x}px;top:${clip.y}px"><div><u></u><p><b style="font-size:${clip.size}px">${escapeHtml(clip.title)}</b>${clip.note ? `<span>${escapeHtml(clip.note)}</span>` : ""}</p></div></div>`)
    .join("\n");
  const script = clips
    .map((clip, i) => {
      const start = Number(seconds(clip.start, fps));
      const enter = Math.min(0.35 * theme.motion.tempo, (clip.end - clip.start) / fps / 2);
      return `tl.fromTo("#low-${i}>div", {"clipPath":"inset(0% 100% 0% 0%)"}, ${JSON.stringify({ clipPath: "inset(0% 0% 0% 0%)", duration: enter, ease: "power3.out", immediateRender: false })}, ${start});
tl.fromTo("#low-${i} p", {"x":-40}, ${JSON.stringify({ x: 0, duration: enter * 1.3, ease: "power3.out", immediateRender: false })}, ${start});`;
    })
    .join("\n");
  return composition({ id: "lowers", height: CANVAS.height, theme, css, html, script });
}
