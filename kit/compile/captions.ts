import type { ResolvedCaption, ResolvedShot } from "../plan/resolve.ts";
import type { Tone } from "../plan/schema.ts";
import { CANVAS, type Theme } from "../theme/theme.ts";
import type { ShotView } from "./camera.ts";
import { composition, escapeHtml, seconds } from "./html.ts";
import { placeCaption, type Band } from "./safe.ts";

export interface CaptionClip {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
  readonly center: number;
  readonly size: number;
}

const BAND = 200;

export function captionY(shot: ResolvedShot, view: ShotView | undefined, theme: Theme): number | null {
  const { y, height, seamGap } = theme.caption;
  if (shot.layout === "split" || shot.layout === "card") return (view?.panel ?? theme.panel.minHeight) + (shot.layout === "card" ? seamGap * 2 : seamGap) + height / 2;
  if (shot.layout === "full" || shot.layout === "inset") return y.full;
  const face = view?.face;
  if (!face) return y.speaker;
  const forehead = face.eyes - (face.eyes - face.top) / 2;
  if (y.speaker + height / 2 <= forehead) return y.speaker;
  if (y.speakerLow - height / 2 >= face.bottom) return y.speakerLow;
  return null;
}

export function placeCaptions(
  captions: readonly ResolvedCaption[],
  shots: readonly ResolvedShot[],
  views: readonly ShotView[],
  theme: Theme,
  bands: readonly Band[],
): { clips: CaptionClip[]; warnings: string[] } {
  const clips: CaptionClip[] = [];
  const warnings: string[] = [];
  for (const caption of captions) {
    shots.forEach((shot, k) => {
      const start = Math.max(caption.start, shot.start);
      const end = Math.min(caption.end, shot.end);
      if (start >= end) return;
      const placed = captionY(shot, views[k], theme);
      if (placed === null) warnings.push(`caption "${caption.text}" covers the face in shots[${k}]`);
      const y = placed ?? theme.caption.y.speaker;
      const { center, size } = placeCaption(caption.text, theme.caption.size, y, theme.caption.height, bands, theme.caption.wide);
      const last = clips.at(-1);
      if (last && last.end === start && last.y === y && last.center === center && last.size === size && last.text === caption.text && last.tone === caption.tone) {
        clips[clips.length - 1] = { ...last, end };
      } else {
        clips.push({ start, end, text: caption.text, tone: caption.tone, y, center, size });
      }
    });
  }
  return { clips, warnings };
}

export function captionCss(theme: Theme, band: number): string {
  const c = theme.caption;
  const tones = Object.entries(c.tones)
    .map(([tone, color]) => `.cap b.${tone}{color:${color}${c.fills ? `;background:${c.fills[tone as Tone]}` : ""}}`)
    .join("\n");
  return `.cap{position:absolute;left:0;width:${CANVAS.width}px;height:${band}px;display:flex;align-items:center;justify-content:center}
.cap b{display:inline-block;font:${c.weight} ${c.size}px/${c.lineHeight} "${c.font}",sans-serif;${c.uppercase ? "text-transform:uppercase;" : ""}letter-spacing:${c.letterSpacing};color:${c.color};background:${c.box};border:${c.border};border-radius:${c.radius}px;padding:${c.padding};box-shadow:${c.shadow};${c.extra}white-space:nowrap}
${tones}`;
}

export function captionsComposition(clips: readonly CaptionClip[], theme: Theme, fps: number): string {
  const css = captionCss(theme, BAND);
  const c = theme.caption;
  const html = clips
    .map(
      (clip, i) =>
        `<div id="cap-${i}" class="clip cap" data-start="${seconds(clip.start, fps)}" data-duration="${seconds(clip.end - clip.start, fps)}" data-track-index="0" style="top:${clip.y - BAND / 2}px;left:${clip.center - CANVAS.width / 2}px"><b class="${clip.tone}"${clip.size === theme.caption.size ? "" : ` style="font-size:${clip.size}px"`}>${escapeHtml(clip.text)}</b></div>`,
    )
    .join("\n");
  const rest = c.enter ? Object.fromEntries(Object.keys(c.enter.from).map((key) => [key, key.startsWith("scale") || key === "opacity" ? 1 : 0])) : {};
  const script = c.enter
    ? clips.map((clip, i) => `tl.fromTo("#cap-${i} b", ${JSON.stringify(c.enter!.from)}, ${JSON.stringify({ ...rest, duration: c.enter!.seconds, ease: c.enter!.ease, immediateRender: false })}, ${seconds(clip.start, fps)});`).join("\n")
    : "";
  return composition({ id: "captions", height: CANVAS.height, theme, css, html, script });
}
