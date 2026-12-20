import type { FaceStats } from "../media/face.ts";
import type { ResolvedShot } from "../plan/resolve.ts";
import { STANDARDS } from "../standards.ts";
import { CANVAS, type Theme } from "../theme/theme.ts";

export interface Camera {
  readonly y: number;
  readonly scale: number;
  readonly toScale: number;
  readonly originX: number;
  readonly originY: number;
}

export interface VisibleFace {
  readonly top: number;
  readonly eyes: number;
  readonly bottom: number;
}

export interface ShotView {
  readonly camera: Camera;
  readonly face: VisibleFace | null;
  readonly panel: number | null;
  readonly inset?: Inset;
  readonly fade?: CardFraming["fade"];
}

export interface Inset {
  readonly left: number;
  readonly top: number;
  readonly side: number;
  readonly from: { readonly x: number; readonly y: number; readonly side: number };
}

export const INSET = { side: 320, bottom: 1600, left: 150, gap: 24 } as const;
const INSET_FACE = 1.4;
const INSET_LIFT = 0.06;

function insetOf(stats: FaceStats | null): Inset {
  const { width, height } = CANVAS;
  const { top, bottom, centerX } = stats ?? { top: 500, bottom: 1100, centerX: width / 2 };
  const side = Math.min(width, Math.round((bottom - top) * INSET_FACE));
  const x = Math.min(Math.max(0, centerX - side / 2), width - side);
  const y = Math.min(Math.max(0, (top + bottom) / 2 - (bottom - top) * INSET_LIFT - side / 2), height - side);
  return { left: INSET.left, top: INSET.bottom - INSET.side, side: INSET.side, from: { x: round(x, 1), y: round(y, 1), side } };
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function splitFraming(stats: FaceStats, panel: number, theme: Theme): { y: number; scale: number } {
  const height = CANVAS.height;
  const { eyeRatio, eyeSlack, chinLimit } = theme.framing;
  const target = panel + eyeRatio * (height - panel);
  const y = Math.min(Math.max(0, Math.min(target - stats.eyes, chinLimit - stats.bottom)), panel);
  const scale = stats.eyes + y <= target + eyeSlack ? 1 : (height - (target + eyeSlack / 2)) / (height - stats.eyes);
  return { y, scale };
}

const CROWN = 24;

export function speakerDrop(stats: FaceStats | null, scale: number): number {
  if (!stats || scale <= 1) return 0;
  const { height } = CANVAS;
  const place = (value: number): number => height + scale * (value - height);
  const cut = stats.top > 0 && place(stats.top) < 0 ? CROWN - place(stats.top) : 0;
  const high = place(stats.eyes) < STANDARDS.face.eyesTop * height ? STANDARDS.face.eyesTop * height - place(stats.eyes) : 0;
  return Math.min((scale - 1) * height, Math.max(cut, high));
}

const CARD_GAP = 24;
const CARD_SMALLEST = 0.6;
const CENTRED = 90;

interface CardFraming {
  readonly y: number;
  readonly scale: number;
  readonly originX: number;
  readonly fade: { readonly left: boolean; readonly right: boolean };
}

function crownRange(stats: FaceStats, scale: number, theme: Theme): { rest: number; lowest: number } {
  const place = (value: number): number => CANVAS.height + scale * (value - CANVAS.height);
  const rest = place(stats.top);
  return { rest, lowest: rest + Math.max(0, theme.framing.chinLimit - place(stats.bottom)) };
}

export function cardFraming(stats: FaceStats, panel: number, theme: Theme): CardFraming {
  const target = panel + CARD_GAP;
  let scale = 1;
  while (scale > CARD_SMALLEST && crownRange(stats, scale, theme).lowest < target) scale -= 0.02;
  const { rest, lowest } = crownRange(stats, scale, theme);
  const side = Math.abs(stats.centerX - CANVAS.width / 2) < CENTRED ? "middle" : stats.centerX > CANVAS.width / 2 ? "right" : "left";
  const small = scale < 1;
  return {
    y: Math.max(0, Math.min(target, lowest) - rest),
    scale,
    originX: side === "middle" ? CANVAS.width / 2 : side === "right" ? CANVAS.width : 0,
    fade: { left: small && side !== "left", right: small && side !== "right" },
  };
}

export function cardLimit(stats: FaceStats | null, theme: Theme): number {
  if (!stats) return theme.panel.maxHeight;
  return Math.min(theme.panel.maxHeight, crownRange(stats, CARD_SMALLEST, theme).lowest - CARD_GAP);
}

const FACE_ROOM = 1860;

function eased(shot: ResolvedShot, stats: FaceStats | null): ResolvedShot {
  if (!shot.punch || !stats) return shot;
  const most = FACE_ROOM / (stats.bottom - stats.top);
  const over = Math.min(shot.punch, Math.max(0, shot.zoom + shot.push - most));
  return { ...shot, zoom: shot.zoom - over };
}

function eyesRoom(stats: FaceStats, theme: Theme): number {
  return Math.max(theme.framing.eyeRoom, 0.25 * (stats.eyes - stats.top));
}

export function panelLimit(stats: FaceStats | null, theme: Theme): number {
  const { minHeight, maxHeight } = theme.panel;
  if (!stats) return maxHeight;
  let best = minHeight;
  for (let panel = minHeight; panel <= maxHeight; panel += 8) {
    const { y, scale } = splitFraming(stats, panel, theme);
    const eyes = CANVAS.height + scale * (stats.eyes - CANVAS.height) + y;
    if (eyes - panel < eyesRoom(stats, theme)) break;
    best = panel;
  }
  return best;
}

export function frameShot(asked: ResolvedShot, stats: FaceStats | null, theme: Theme, panel: number): ShotView {
  const shot = eased(asked, stats);
  const height = CANVAS.height;
  const originX = round(stats?.centerX ?? CANVAS.width / 2, 1);

  const centred = (scale: number): number => {
    if (!shot.centred || !stats || scale <= 1) return originX;
    return round(Math.min(CANVAS.width, Math.max(0, (scale * stats.centerX - CANVAS.width / 2) / (scale - 1))), 1);
  };

  const view = (y: number, scale: number, toScale: number, panelHeight: number | null): ShotView => {
    const place = (value: number): number => round(height + scale * (value - height) + y, 1);
    return {
      camera: { y: round(y, 1), scale: round(scale, 4), toScale: round(toScale, 4), originX: centred(Math.max(scale, toScale)), originY: height },
      face: stats ? { top: place(stats.top), eyes: place(stats.eyes), bottom: place(stats.bottom) } : null,
      panel: panelHeight,
    };
  };

  if (shot.layout === "inset") return { camera: view(0, 1, 1, null).camera, face: null, panel: null, inset: insetOf(stats) };
  if (shot.layout === "full") return { camera: view(0, 1, 1, null).camera, face: null, panel: null };
  if (shot.layout === "speaker" || shot.layout === "lower" || shot.layout === "behind") return view(speakerDrop(stats, shot.zoom + shot.push), shot.zoom, shot.zoom + shot.push, null);
  if (!stats) return view(0, 1, 1, panel);
  if (shot.layout === "card") {
    const { y, scale, originX: side, fade } = cardFraming(stats, panel, theme);
    const framed = view(y, scale, scale, panel);
    return { ...framed, camera: { ...framed.camera, originX: side }, fade };
  }
  const { y, scale } = splitFraming(stats, panel, theme);
  return view(y, scale, scale, panel);
}
