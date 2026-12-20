import type { ResolvedCaption, ResolvedShot, SpokenWord } from "../plan/resolve.ts";
import type { Tone } from "../plan/schema.ts";
import { CANVAS, type Cutting, type Theme } from "../theme/theme.ts";
import type { ShotView } from "./camera.ts";
import { captionCss } from "./captions.ts";
import { composition, escapeHtml, seconds } from "./html.ts";
import { captionRoom, captionWidth, placeCaption, type Band } from "./safe.ts";

export type CaptionLook = Cutting["captions"];

interface ClipWord extends SpokenWord {
  readonly tone: Tone;
}

export interface StyledClip {
  readonly start: number;
  readonly end: number;
  readonly y: number;
  readonly center: number;
  readonly size: number;
  readonly tall: number;
  readonly split: number | null;
  readonly words: readonly ClipWord[];
  readonly tone: Tone;
  readonly own: boolean;
  readonly closes: boolean;
}

const BAND = 360;
const BIG = 1.6;
const KEY = 1.14;
const SHORT_WORD = 3;
const GAP = 0.3;
const PLATED: ReadonlySet<ResolvedShot["layout"]> = new Set(["split", "card", "full", "inset", "lower"]);

function spot(shot: ResolvedShot, view: ShotView | undefined, theme: Theme, tall: number): number | null {
  const { y, height, seamGap } = theme.caption;
  if (shot.layout === "split" || shot.layout === "card") return (view?.panel ?? theme.panel.minHeight) + (shot.layout === "card" ? seamGap * 2 : seamGap) + tall / 2;
  if (shot.layout === "full" || shot.layout === "inset") return y.full - height / 2 + tall / 2;
  const high = y.speaker - height / 2 + tall / 2;
  const face = view?.face;
  if (!face || high + tall / 2 <= face.eyes - (face.eyes - face.top) / 2) return high;
  const low = y.speakerLow + height / 2 - tall / 2;
  return low - tall / 2 >= face.bottom ? low : null;
}

interface Piece {
  readonly start: number;
  readonly end: number;
  readonly words: readonly ClipWord[];
  readonly tone: Tone;
  readonly shot: number;
  readonly own: boolean;
  readonly closes: boolean;
}

function piecesOf(captions: readonly ResolvedCaption[], shots: readonly ResolvedShot[]): Piece[] {
  return captions.flatMap((caption) =>
    shots.flatMap((shot, k): Piece[] => {
      const [start, end] = [Math.max(caption.start, shot.start), Math.min(caption.end, shot.end)];
      if (start >= end) return [];
      const words = (caption.words ?? [{ text: caption.text, at: caption.start }]).map((word) => ({ ...word, tone: caption.tone }));
      return [{ start, end, words, tone: caption.tone, shot: k, own: start === caption.start, closes: caption.closes === true && end === caption.end }];
    }),
  );
}

function single(pieces: readonly Piece[]): Piece[] {
  return pieces.flatMap((piece) => {
    const groups: ClipWord[][] = [];
    for (const word of piece.words) {
      const last = groups.at(-1);
      if (last && last.every((item) => item.text.replace(/[^\p{L}\p{N}]/gu, "").length <= SHORT_WORD)) last.push(word);
      else groups.push([word]);
    }
    return groups.flatMap((words, i): Piece[] => {
      const start = i === 0 ? piece.start : Math.max(piece.start, words[0]!.at);
      const end = Math.min(piece.end, groups[i + 1]?.[0]?.at ?? piece.end);
      return start < end ? [{ ...piece, start, end, words, own: start >= words[0]!.at - 3 || piece.own }] : [];
    });
  });
}

const textOf = (words: readonly ClipWord[]): string => words.map((word) => word.text).join(" ");

function lineBreak(words: readonly ClipWord[]): number {
  const cost = (k: number): number => Math.max(textOf(words.slice(0, k)).length, textOf(words.slice(k)).length) + (words[k - 1]!.tone !== "plain" && words[k - 1]!.tone === words[k]!.tone ? 4 : 0);
  return words.slice(1).reduce((best, _, i) => (cost(i + 1) < cost(best) ? i + 1 : best), 1);
}

export function styledClips(captions: readonly ResolvedCaption[], shots: readonly ResolvedShot[], views: readonly ShotView[], theme: Theme, bands: readonly Band[], style: CaptionLook): { clips: StyledClip[]; warnings: string[] } {
  const { caption } = theme;
  const pieces = style === "kinetic" ? single(piecesOf(captions, shots)) : piecesOf(captions, shots);
  const clips: StyledClip[] = [];
  const warnings: string[] = [];
  for (const piece of pieces) {
    const shot = shots[piece.shot]!;
    const plated = PLATED.has(shot.layout);
    const key = piece.tone !== "plain" && style !== "subtitle" ? KEY : 1;
    const want = style === "kinetic" && !plated ? BIG : key;
    const lines = style === "subtitle" && !plated ? 2 : 1;
    const tallOf = (scale: number): number => caption.height * scale + (lines - 1) * caption.size * caption.lineHeight;
    const scale = [want, key, 1].find((value) => spot(shot, views[piece.shot], theme, tallOf(value)) !== null) ?? 1;
    const tall = tallOf(scale);
    const placed = spot(shot, views[piece.shot], theme, tall);
    if (placed === null) warnings.push(`caption "${textOf(piece.words)}" covers the face in shots[${piece.shot}]`);
    const y = Math.round(placed ?? caption.y.speaker);
    const last = clips.at(-1);
    const joined = style === "subtitle" && last && !last.closes && last.end === piece.start && last.y === y ? [...last.words, ...piece.words.filter((word) => !last.words.some((other) => other.at === word.at && other.text === word.text))] : null;
    const xs = captionRoom(y, tall, bands);
    const room = xs.right - xs.left;
    const fits = (candidate: readonly ClipWord[]): boolean => captionWidth(textOf(candidate), caption.size, caption.wide) <= room * (lines === 2 ? 1.75 : 1);
    const words = joined && fits(joined) ? joined : piece.words;
    const text = textOf(words);
    const wraps = lines === 2 && captionWidth(text, caption.size, caption.wide) > room && fits(words);
    const { center, size } = wraps
      ? { center: Math.round((xs.left + xs.right) / 2), size: caption.size }
      : placeCaption(style === "active" ? text + " ".repeat(Math.ceil(words.length * GAP)) : text, Math.round(caption.size * scale), y, tall, bands, caption.wide);
    const clip: StyledClip = { start: piece.start, end: piece.end, y, center, size, tall, split: wraps ? lineBreak(words) : null, words, tone: style === "subtitle" ? "plain" : piece.tone, own: piece.own, closes: piece.closes };
    if (words === joined) clips[clips.length - 1] = { ...clip, start: last!.start, own: last!.own };
    else if (last && style !== "subtitle" && last.end === clip.start && last.words[0]?.at === words[0]?.at && last.y === y && last.center === center && last.size === size) clips[clips.length - 1] = { ...last, end: clip.end };
    else clips.push(clip);
  }
  return { clips, warnings };
}

export function styledComposition(clips: readonly StyledClip[], theme: Theme, fps: number, style: CaptionLook): string {
  const c = theme.caption;
  const at = (frame: number): string => seconds(frame, fps);
  const paint = (tone: Tone): { ink: string; box: string } => ({ ink: c.tones[tone], box: c.fills?.[tone] ?? c.box });
  const css = `${captionCss(theme, BAND)}
.cap i{font-style:normal;display:inline-block${style === "active" ? `;padding:0 .12em;border-radius:${Math.max(0, Math.round(c.radius * 0.5))}px` : ""}}
${style === "subtitle" ? `.cap b{text-align:center;text-transform:none}\n` : ""}`;
  const html = clips
    .map((clip, i) => {
      const words = clip.words.map((word, w) => {
        const marked = style === "subtitle" && word.tone !== "plain" ? ` style="color:${c.tones[word.tone]}${c.fills ? `;background:${c.fills[word.tone]};padding:0 .14em` : ""}"` : "";
        return `<i id="cap-${i}-${w}"${marked}>${escapeHtml(word.text)}</i>`;
      });
      return `<div id="cap-${i}" class="clip cap" data-start="${at(clip.start)}" data-duration="${at(clip.end - clip.start)}" data-track-index="0" style="top:${clip.y - BAND / 2}px;left:${clip.center - CANVAS.width / 2}px"><b class="${clip.tone}"${clip.size === c.size ? "" : ` style="font-size:${clip.size}px"`}>${clip.split === null ? words.join(" ") : `${words.slice(0, clip.split).join(" ")}<br>${words.slice(clip.split).join(" ")}`}</b></div>`;
    })
    .join("\n");
  const rest = c.enter ? Object.fromEntries(Object.keys(c.enter.from).map((key) => [key, key.startsWith("scale") || key === "opacity" ? 1 : 0])) : {};
  const script = clips.flatMap((clip, i) => {
    const lines: string[] = [];
    const length = (clip.end - clip.start) / fps;
    const enter = (from: object, to: object, duration: number, ease: string): void => {
      lines.push(`tl.fromTo("#cap-${i} b", ${JSON.stringify(from)}, ${JSON.stringify({ ...to, duration: Math.min(duration, Math.round(length * 500) / 1000), ease, immediateRender: false })}, ${at(clip.start)});`);
    };
    if (clip.own && style === "kinetic") enter({ scale: 0.82 }, { scale: 1 }, 0.14, "back.out(2)");
    else if (clip.own && clip.tone !== "plain") enter({ scale: 0.88 }, { scale: 1 }, 0.18, "back.out(1.8)");
    else if (clip.own && c.enter && style !== "subtitle") enter(c.enter.from, rest, c.enter.seconds, c.enter.ease);
    if (style === "active" && clip.words.length > 1) {
      const { ink, box } = paint(clip.tone);
      clip.words.forEach((word, w) => {
        const until = clip.words[w + 1]?.at ?? clip.end;
        const from = w === 0 ? clip.start : Math.max(clip.start, word.at);
        if (until <= from) return;
        lines.push(`tl.set("#cap-${i}-${w}", ${JSON.stringify({ color: box, backgroundColor: ink })}, ${at(from)});`);
        if (until < clip.end) lines.push(`tl.set("#cap-${i}-${w}", ${JSON.stringify({ color: ink, backgroundColor: "rgba(0,0,0,0)" })}, ${at(until)});`);
      });
    }
    return lines;
  });
  return composition({ id: "captions", height: CANVAS.height, theme, css, html, script: script.join("\n") });
}
