import type { FaceStats } from "../media/face.ts";
import type { ResolvedShot } from "../plan/resolve.ts";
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

export function frameShot(shot: ResolvedShot, stats: FaceStats | null, theme: Theme, panel: number): ShotView {
  const height = CANVAS.height;
  const originX = round(stats?.centerX ?? CANVAS.width / 2, 1);

  const view = (y: number, scale: number, toScale: number, panelHeight: number | null): ShotView => {
    const place = (value: number): number => round(height + scale * (value - height) + y, 1);
    return {
      camera: { y: round(y, 1), scale: round(scale, 4), toScale: round(toScale, 4), originX, originY: height },
      face: stats ? { top: place(stats.top), eyes: place(stats.eyes), bottom: place(stats.bottom) } : null,
      panel: panelHeight,
    };
  };

  if (shot.layout === "full") return { camera: view(0, 1, 1, null).camera, face: null, panel: null };
  if (shot.layout === "speaker" || shot.layout === "behind") return view(0, shot.zoom, shot.zoom + shot.push, null);
  if (!stats) return view(0, 1, 1, panel);
  const { y, scale } = splitFraming(stats, panel, theme);
  return view(y, scale, scale, panel);
}
