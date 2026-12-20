import { CANVAS, fontFaces, type Theme } from "../theme/theme.ts";

export function seconds(frame: number, fps: number): string {
  return String(Math.floor((frame / fps) * 1e6 + 1e-6) / 1e6);
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface CompositionParts {
  readonly id: string;
  readonly height: number;
  readonly theme: Theme;
  readonly css: string;
  readonly html: string;
  readonly script: string;
}

export function composition(parts: CompositionParts): string {
  return `<template>
<style>
${fontFaces(parts.theme)}
#root{position:absolute;inset:0;overflow:hidden}
${parts.css}
</style>
<div id="root" data-composition-id="${parts.id}" data-width="${CANVAS.width}" data-height="${parts.height}">
${parts.html}
</div>
<script>
(() => {
const tl = gsap.timeline({ paused: true });
${parts.script}
window.__timelines["${parts.id}"] = tl;
})();
</script>
</template>
`;
}

export function lanes(spans: readonly { readonly start: number; readonly end: number }[]): number[] {
  const ends: number[] = [];
  return spans.map((span) => {
    const free = ends.findIndex((end) => end <= span.start);
    const lane = free === -1 ? ends.length : free;
    ends[lane] = span.end;
    return lane;
  });
}
