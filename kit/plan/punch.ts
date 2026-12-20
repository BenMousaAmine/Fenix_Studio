import type { ResolvedCaption, ResolvedShot } from "./resolve.ts";

const SIZES = [0.1, 0.18] as const;
const LEAST = 0.5;
const CLOSEST = 1.5;

const round = (value: number): number => Math.round(value * 1e4) / 1e4;

export function punchIn(shots: readonly ResolvedShot[], captions: readonly ResolvedCaption[], fps: number): ResolvedShot[] {
  const least = Math.round(LEAST * fps);
  let turn = 0;
  return shots.flatMap((shot) => {
    if (shot.layout !== "speaker") return [shot];
    const zoomAt = (frame: number): number => shot.zoom + (shot.push * (frame - shot.start)) / (shot.end - shot.start);
    const piece = (start: number, end: number, closer: number): ResolvedShot => {
      const zoom = Math.min(CLOSEST, zoomAt(start) + closer);
      const push = Math.min(CLOSEST, zoomAt(end) + closer) - zoom;
      return start === shot.start ? { ...shot, end, push: round(push) } : { start, end, layout: shot.layout, scene: null, zoom: round(zoom), push: round(push), punch: closer };
    };
    const pieces: ResolvedShot[] = [];
    let from = shot.start;
    for (const caption of captions) {
      if (caption.tone === "plain" || caption.start < from + least || caption.start > shot.end - least) continue;
      const said = Math.max(caption.end, caption.start + least);
      const end = shot.end - said >= least ? said : shot.end;
      pieces.push(piece(from, caption.start, 0), piece(caption.start, end, SIZES[turn++ % SIZES.length]!));
      from = end;
      if (from === shot.end) break;
    }
    if (pieces.length === 0) return [shot];
    return from < shot.end ? [...pieces, piece(from, shot.end, 0)] : pieces;
  });
}
