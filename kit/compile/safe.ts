import type { Platform } from "../plan/schema.ts";
import { CANVAS } from "../theme/theme.ts";

export interface Band {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface Box {
  readonly width: number;
  readonly height: number;
  readonly textHeight: number;
}

export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

const AREAS: Readonly<Record<Platform, readonly Band[]>> = {
  tiktok: [
    { top: 240, bottom: 840, left: 120, right: 960 },
    { top: 840, bottom: 1260, left: 120, right: 780 },
  ],
  reels: [{ top: 268.8, bottom: 1248, left: 64.8, right: 1015.2 }],
  shorts: [{ top: 288, bottom: 1248, left: 48, right: 888 }],
};

export interface Area {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const PICTURE = { side: 48, foot: 320 } as const;

export function pictureArea(top: number): Area {
  return { left: PICTURE.side, top, right: CANVAS.width - PICTURE.side, bottom: CANVAS.height - PICTURE.foot };
}

export function textArea(bands: readonly Band[], top: number): Area {
  const under = bands.filter((band) => band.bottom > top);
  if (under.length === 0) return pictureArea(top);
  return { left: Math.max(...under.map((band) => band.left)), top: Math.max(top, Math.min(...under.map((band) => band.top))), right: Math.min(...under.map((band) => band.right)), bottom: Math.max(...under.map((band) => band.bottom)) };
}

export function safeBands(platforms: readonly Platform[]): Band[] {
  const cuts = [...new Set(platforms.flatMap((p) => AREAS[p].flatMap((band) => [band.top, band.bottom])))].sort((a, b) => a - b);
  const bands: Band[] = [];
  cuts.slice(0, -1).forEach((top, i) => {
    const bottom = cuts[i + 1] ?? top;
    const middle = (top + bottom) / 2;
    let left = 0;
    let right: number = CANVAS.width;
    for (const platform of platforms) {
      const band = AREAS[platform].find((b) => b.top <= middle && middle < b.bottom);
      if (!band) return;
      left = Math.max(left, band.left);
      right = Math.min(right, band.right);
    }
    const last = bands.at(-1);
    if (last && last.bottom === top && last.left === left && last.right === right) bands[bands.length - 1] = { ...last, bottom };
    else if (right > left) bands.push({ top, bottom, left, right });
  });
  return bands;
}

export function inset(bands: readonly Band[], margin: number): Band[] {
  return bands.map((band) => ({
    top: bands.some((other) => other.bottom === band.top) ? band.top : band.top + margin,
    bottom: bands.some((other) => other.top === band.bottom) ? band.bottom : band.bottom - margin,
    left: band.left + margin,
    right: band.right - margin,
  }));
}

export function allowedX(bands: readonly Band[], top: number, bottom: number): { left: number; right: number } | null {
  const over = bands.filter((band) => band.bottom > top && band.top < bottom).sort((a, b) => a.top - b.top);
  const first = over[0];
  const last = over.at(-1);
  if (!first || !last || first.top > top || last.bottom < bottom) return null;
  for (let i = 1; i < over.length; i++) {
    if ((over[i - 1]?.bottom ?? 0) < (over[i]?.top ?? 0)) return null;
  }
  return { left: Math.max(...over.map((b) => b.left)), right: Math.min(...over.map((b) => b.right)) };
}

export function fit(
  box: Box,
  bands: readonly Band[],
  area: { top: number; bottom: number },
  minScale: number,
  maxScale = 1,
  prefer: number | null = null,
): Placement | null {
  for (let step = Math.round(maxScale * 100); step >= Math.round(minScale * 100); step--) {
    const scale = step / 100;
    const width = box.width * scale;
    const height = box.height * scale;
    const feasible: { y: number; left: number; right: number }[] = [];
    for (let y = area.top; y + height <= area.bottom + 1e-6; y += 2) {
      const xs = allowedX(bands, y, y + box.textHeight * scale);
      if (xs && xs.right - xs.left >= width) feasible.push({ y, ...xs });
    }
    const middle = feasible[Math.floor(feasible.length / 2)];
    const chosen = prefer === null || !middle || middle.y <= prefer ? middle : (feasible.findLast((spot) => spot.y <= prefer) ?? feasible[0]);
    if (chosen) {
      const center = Math.min(Math.max(CANVAS.width / 2, chosen.left + width / 2), chosen.right - width / 2);
      return { x: Math.round(center - width / 2), y: chosen.y, scale };
    }
  }
  return null;
}

const CAPTION_EM = 0.68;
const CAPTION_CHROME = 60;

export function captionWidth(text: string, size: number, em = CAPTION_EM): number {
  return [...text].length * em * size + CAPTION_CHROME;
}

export function captionRoom(centerY: number, height: number, bands: readonly Band[]): { left: number; right: number } {
  const top = centerY - height / 2;
  const bottom = centerY + height / 2;
  const touched = bands.filter((band) => band.bottom > top && band.top < bottom);
  return (
    allowedX(bands, top, bottom) ??
    (touched.length > 0
      ? { left: Math.max(...touched.map((b) => b.left)), right: Math.min(...touched.map((b) => b.right)) }
      : { left: 0, right: CANVAS.width })
  );
}

export function placeCaption(
  text: string,
  size: number,
  centerY: number,
  height: number,
  bands: readonly Band[],
  em = CAPTION_EM,
): { center: number; size: number } {
  const xs = captionRoom(centerY, height, bands);
  const room = xs.right - xs.left;
  const fitted = captionWidth(text, size, em) <= room ? size : Math.max(36, Math.floor((room - CAPTION_CHROME) / ([...text].length * em)));
  const width = Math.min(captionWidth(text, fitted, em), room);
  const center = Math.min(Math.max(CANVAS.width / 2, xs.left + width / 2), xs.right - width / 2);
  return { center: Math.round(center), size: fitted };
}
