import type { Sound } from "../library.ts";
import { faceStats, type FaceBox, type FaceStats } from "../media/face.ts";
import { PlanError, type Issue } from "../plan/errors.ts";
import type { ResolvedPlan, ResolvedSfx, ResolvedShot, Slot } from "../plan/resolve.ts";
import { THREE_LOADER } from "../scenes/three.ts";
import type { LoadedModel, SceneKind } from "../scenes/types.ts";
import { alpha } from "../theme/colour.ts";
import { CANVAS, type Theme } from "../theme/theme.ts";
import { cardLimit, frameShot, INSET, panelLimit, type Inset } from "./camera.ts";
import { captionsComposition, placeCaptions } from "./captions.ts";
import { composition, escapeHtml, lanes, seconds } from "./html.ts";
import { lowerClip, lowersComposition } from "./lower.ts";
import { fit, inset, pictureArea, safeBands, textArea, type Area, type Band, type Box, type Placement } from "./safe.ts";
import { styledClips, styledComposition } from "./styled-captions.ts";
import { cutMarkup, cutsOf, readingShots, type Layer } from "./transitions.ts";

export const GSAP_URL = "https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js";

export interface SfxPlacement {
  readonly id: string;
  readonly sound: string;
  readonly start: number;
  readonly duration: number;
  readonly volume: number;
  readonly lane: number;
}

export interface ProjectInput {
  readonly plan: ResolvedPlan;
  readonly faces: readonly FaceBox[];
  readonly theme: Theme;
  readonly kinds: ReadonlyMap<string, SceneKind>;
  readonly sounds: ReadonlyMap<string, Sound>;
  readonly media: { readonly video: number | null; readonly voice: number | null; readonly music: boolean; readonly hold: boolean; readonly person: boolean };
  readonly models?: ReadonlyMap<string, LoadedModel>;
  readonly finishes?: ReadonlyMap<string, string>;
  readonly stand?: boolean;
}

export interface SceneLayout {
  readonly height: number;
  readonly box: Box;
  readonly placement: Placement;
}

export interface Project {
  readonly files: ReadonlyMap<string, string>;
  readonly warnings: readonly string[];
  readonly sfx: readonly SfxPlacement[];
  readonly layouts: readonly { readonly id: string; readonly slot: Slot; readonly height: number; readonly scale: number; readonly around: readonly Area[]; readonly cameras: readonly number[] }[];
  readonly three: boolean;
  readonly shots: readonly ResolvedShot[];
}

export function layoutPanel(box: Box, limits: readonly number[], bands: readonly Band[], theme: Theme): SceneLayout | null {
  const limit = limits.length > 0 ? Math.min(...limits) : theme.panel.minHeight;
  for (let height = theme.panel.minHeight; height <= limit; height += 8) {
    const area = { top: 0, bottom: height - theme.panel.inset };
    if (fit(box, bands, area, 1)) {
      const placement = fit(box, bands, area, 1, theme.maxScale);
      if (placement) return { height, box, placement };
    }
  }
  const best = fit(box, bands, { top: 0, bottom: limit - theme.panel.inset }, theme.minScale);
  if (!best) return null;
  for (let height = theme.panel.minHeight; height <= limit; height += 8) {
    const placement = fit(box, bands, { top: 0, bottom: height - theme.panel.inset }, best.scale);
    if (placement && placement.scale >= best.scale) return { height, box, placement };
  }
  return { height: limit, box, placement: best };
}

export function layoutBehind(box: Box, bands: readonly Band[], theme: Theme): SceneLayout | null {
  const top = bands[0]?.top ?? 0;
  const placement = fit(box, bands, { top, bottom: top + box.height * theme.maxScale + 4 }, theme.minScale, theme.maxScale);
  return placement ? { height: CANVAS.height, box, placement } : null;
}

export function fullTop(bands: readonly Band[], theme: Theme, captioned: boolean): number {
  return captioned ? theme.caption.y.full + theme.caption.height / 2 + 20 : (bands[0]?.top ?? 0);
}

export const HEAD_ROOM = 0.225;

export function layoutFull(box: Box, bands: readonly Band[], theme: Theme, captioned = true, foot = CANVAS.height - 40): SceneLayout | null {
  const top = fullTop(bands, theme, captioned);
  const placement = fit(box, bands, { top, bottom: foot }, theme.minScale, theme.maxScale, Math.max(top, CANVAS.height * HEAD_ROOM));
  return placement ? { height: CANVAS.height, box, placement } : null;
}

function round6(value: number): number {
  return Math.floor(value * 1e6 + 1e-6) / 1e6;
}

export function placeSfx(
  effects: readonly ResolvedSfx[],
  sounds: ReadonlyMap<string, Sound>,
  fps: number,
  total: number,
): SfxPlacement[] {
  const timed = effects
    .map((effect) => {
      const sound = sounds.get(effect.sound);
      if (!sound) throw new Error(`sound "${effect.sound}" is missing from the library`);
      const start = round6(Math.max(0, effect.at / fps - sound.onset));
      const duration = round6(Math.min(sound.duration, effect.duration ?? Infinity, total - start));
      return { sound: effect.sound, start, duration, volume: effect.volume, end: start + duration };
    })
    .sort((a, b) => a.start - b.start);
  const lane = lanes(timed);
  return timed.map((effect, i) => ({
    id: `sfx-${String(i).padStart(2, "0")}`,
    sound: effect.sound,
    start: effect.start,
    duration: effect.duration,
    volume: effect.volume,
    lane: lane[i] ?? 0,
  }));
}

const STAND = `#stand{position:absolute;inset:0;background:linear-gradient(180deg,#c9c4bd,#a8a29a)}
#stand i,#stand b{position:absolute;left:50%;background:#6f6a64}
#stand i{top:980px;width:400px;height:520px;margin-left:-200px;border-radius:48%}
#stand b{top:1560px;width:1000px;height:600px;margin-left:-500px;border-radius:300px 300px 0 0}
`;

function cardCss(theme: Theme): string {
  const { shape, palette } = theme;
  const radius = Math.round(CARD.round * shape.round);
  return `#cardground{position:absolute;inset:0;z-index:2;opacity:0;visibility:hidden;background:${shape.glow ? `radial-gradient(62% 40% at 50% 60%,${alpha(palette.concept, 0.34)},transparent),` : ""}${theme.full.background}}
#cardedge{position:absolute;z-index:4;border-radius:${radius}px;background:${palette.surface};box-shadow:${shape.cast ? shape.cast(0.45) : `0 0 0 2px ${palette.edge},0 30px 80px rgba(0,0,0,.45)`}}
`;
}

function insetCss(theme: Theme): string {
  const ring = 8;
  return `#insetring{position:absolute;left:${INSET.left - ring}px;top:${INSET.bottom - INSET.side - ring}px;width:${INSET.side + ring * 2}px;height:${INSET.side + ring * 2}px;border-radius:50%;z-index:7;background:${theme.palette.concept};box-shadow:${theme.shape.cast ? "none" : "0 18px 50px rgba(0,0,0,.4)"}}
`;
}

function finishCss(theme: Theme): string {
  const { finish } = theme;
  if (!finish) return "";
  const grain = finish.texture ? `#finish:before{content:"";position:absolute;inset:0;background:url("assets/textures/${finish.texture}") 0 0/512px 512px;opacity:${finish.opacity}}\n` : "";
  return `#finish{position:absolute;inset:0;z-index:30;pointer-events:none;background:${finish.shade};mix-blend-mode:${finish.texture ? finish.blend : "normal"}}\n${grain}`;
}

const INSET_TOP = INSET.bottom - INSET.side - INSET.gap;

interface CardRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const CARD = { x: 46, y: 40, over: 4, edge: 40, round: 34 } as const;

export function cardRect(layout: SceneLayout): CardRect {
  const { box, placement, height } = layout;
  return {
    left: Math.max(CARD.edge, Math.round(placement.x - CARD.x)),
    top: Math.max(0, Math.round(placement.y - CARD.y)),
    right: Math.min(CANVAS.width - CARD.edge, Math.round(placement.x + box.width * placement.scale + CARD.x)),
    bottom: height + CARD.over,
  };
}

const CARD_LEAST = 520;
const CARD_AIR = 20;

function settleCards(input: ProjectInput, statsOf: (shot: ResolvedShot) => FaceStats | null, bands: readonly Band[]): { plan: ResolvedPlan; small: ReadonlyMap<string, SceneLayout> } {
  const { plan, theme, kinds } = input;
  const small = new Map<string, SceneLayout>();
  const close = new Set<string>();
  const lower = bands.map((band, i) => (i === 0 ? { ...band, top: band.top + CARD_AIR } : band));
  for (const scene of plan.scenes) {
    const shown = plan.shots.filter((shot) => shot.scene === scene.id);
    const cards = shown.filter((shot) => shot.layout === "card");
    const kind = kinds.get(scene.type);
    if (cards.length === 0 || !kind) continue;
    const limit = Math.min(...cards.map((shot) => cardLimit(statsOf(shot), theme)));
    const alone = cards.length === shown.length;
    const layout = alone && limit >= CARD_LEAST ? layoutPanel(kind.box(kind.props.parse(scene.props), scene.slot, theme), [limit], lower, { ...theme, panel: { ...theme.panel, minHeight: CARD_LEAST } }) : null;
    if (layout) small.set(scene.id, layout);
    else if (alone || limit < theme.panel.minHeight) close.add(scene.id);
  }
  if (close.size === 0) return { plan, small };
  return { plan: { ...plan, shots: plan.shots.map((shot) => (shot.layout === "card" && shot.scene && close.has(shot.scene) ? { ...shot, layout: "split" } : shot)) }, small };
}

function insetVars(inset: Inset): Record<string, string | number> {
  const scale = inset.side / inset.from.side;
  const { x, y, side } = inset.from;
  const round = (value: number): number => Math.round(value * 1e4) / 1e4;
  return {
    x: round(inset.left - scale * x),
    y: round(inset.top - scale * y),
    scale: round(scale),
    transformOrigin: "0px 0px",
    clipPath: `inset(${y}px ${round(CANVAS.width - x - side)}px ${round(CANVAS.height - y - side)}px ${x}px round ${round((side * 0.5))}px)`,
    zIndex: 8,
  };
}

export function compileProject(input: ProjectInput): Project {
  const { theme } = input;
  const { fps } = input.plan;
  const at = (frame: number): string => seconds(frame, fps);
  const total = Number(at(input.plan.frames));
  const files = new Map<string, string>();

  const bands = inset(safeBands(input.plan.platforms), theme.safeMargin);
  const statsOf = (shot: ResolvedShot): FaceStats | null => faceStats(input.faces, shot.start / fps, shot.end / fps);

  const { plan, small } = settleCards(input, statsOf, bands);
  const captioned = (scene: { readonly start: number; readonly end: number }): boolean => plan.captions.some((caption) => caption.start < scene.end && caption.end > scene.start);
  const layouts = new Map<string, SceneLayout>();
  const issues: Issue[] = [];
  for (const scene of plan.scenes) {
    const kind = input.kinds.get(scene.type);
    if (!kind) throw new Error(`scene type "${scene.type}" is not registered`);
    const box = kind.box(kind.props.parse(scene.props), scene.slot, theme);
    const layout =
      small.get(scene.id) ??
      (scene.slot === "panel"
        ? layoutPanel(box, plan.shots.filter((shot) => shot.scene === scene.id).map((shot) => panelLimit(statsOf(shot), theme)), bands, theme)
        : scene.behind
          ? (layoutBehind(box, bands, theme) ?? layoutFull(box, bands, theme, captioned(scene)))
          : ((scene.inset ? layoutFull(box, bands, theme, captioned(scene), INSET_TOP) : null) ?? layoutFull(box, bands, theme, captioned(scene))));
    if (layout) layouts.set(scene.id, layout);
    else {
      issues.push({
        path: `scenes.${scene.id}`,
        message: `does not fit the safe area of ${plan.platforms.join(", ")} even at ${Math.round(theme.minScale * 100)}%: shorten its text or use fewer rows`,
      });
    }
  }
  if (issues.length > 0) throw new PlanError("plan", issues);

  const views = plan.shots.map((shot) =>
    frameShot(shot, statsOf(shot), theme, (shot.scene ? layouts.get(shot.scene)?.height : undefined) ?? theme.panel.minHeight),
  );
  const warnings = plan.shots.flatMap((shot, k) => (shot.layout === input.plan.shots[k]?.layout ? [] : [`shots[${k}]: the face is too close for a card, it became a split shot`]));
  const cuts = cutsOf(plan.shots, theme, fps);
  const reading = readingShots(plan.shots, cuts);
  const spoken: { readonly start: number; readonly end: number; readonly top: number; readonly bottom: number }[] = [];
  if (plan.captionStyle) {
    const style = plan.captionStyle === "look" || plan.captionStyle === "label" ? theme.cutting.captions : plan.captionStyle;
    const styled = styledClips(plan.captions, reading, views, theme, bands, style);
    warnings.push(...styled.warnings);
    spoken.push(...styled.clips.map(({ start, end, y, tall }) => ({ start, end, top: y - tall / 2, bottom: y + tall / 2 })));
    files.set("compositions/captions.html", styledComposition(styled.clips, theme, fps, style));
  } else {
    const placed = placeCaptions(plan.captions, reading, views, theme, bands);
    warnings.push(...placed.warnings);
    spoken.push(...placed.clips.map(({ start, end, y }) => ({ start, end, top: y - theme.caption.height / 2, bottom: y + theme.caption.height / 2 })));
    files.set("compositions/captions.html", captionsComposition(placed.clips, theme, fps));
  }
  const lowers = reading.flatMap((shot, k) => {
    if (!shot.lower) return [];
    const over = spoken.filter((item) => item.start < shot.end && item.end > shot.start);
    const clip = lowerClip(shot, views[k], theme, bands, over.length > 0 ? { top: Math.min(...over.map((item) => item.top)), bottom: Math.max(...over.map((item) => item.bottom)) } : null);
    if (!clip) throw new PlanError("plan", [{ path: `shots[${k}]`, message: `the face leaves no room for "${shot.lower.title}": use a smaller zoom, a shorter title or a split shot` }]);
    return [clip];
  });
  if (lowers.length > 0) files.set("compositions/lowers.html", lowersComposition(lowers, theme, fps));

  const tailOf = (scene: { readonly id: string; readonly end: number }): number => {
    const k = plan.shots.findIndex((shot) => shot.start === scene.end);
    const cut = cuts[k];
    const layer: Layer = plan.shots[k - 1]?.layout === "full" ? "full" : "panel";
    return cut?.layer && plan.shots[k - 1]?.scene === scene.id && (cut.layer === "full" && cut.arriving ? layer === "panel" : !cut.arriving && cut.layer === layer) ? cut.after : 0;
  };
  const sceneLanes = lanes(plan.scenes.map((scene) => ({ start: scene.start, end: scene.end + tailOf(scene) })));
  let three = false;
  const arounds = new Map<string, readonly Area[]>();
  const cameras = new Map<string, readonly number[]>();
  const panelHosts: string[] = [];
  const fullHosts: string[] = [];
  const behindHosts: string[] = [];
  plan.scenes.forEach((scene, i) => {
    const kind = input.kinds.get(scene.type);
    const layout = layouts.get(scene.id);
    if (!kind || !layout) return;
    const id = `scene-${scene.id}`;
    const cues = Object.fromEntries(
      Object.entries(scene.cues).map(([name, frames]) => [name, frames.map((frame) => Number(at(frame - scene.start)))]),
    );
    const above = (area: Area): Area => (scene.inset ? { ...area, bottom: Math.min(area.bottom, INSET_TOP) } : area);
    const markup = kind.render(kind.props.parse(scene.props), {
      id,
      width: CANVAS.width,
      height: layout.height,
      fps,
      start: Number(at(scene.start)),
      duration: Number(at(scene.end - scene.start)),
      theme,
      cues,
      box: layout.box,
      content: layout.placement,
      behind: scene.behind,
      picture: scene.slot === "panel" ? { left: 0, top: 0, right: CANVAS.width, bottom: layout.height } : above(pictureArea(fullTop(bands, theme, captioned(scene)))),
      safe: scene.slot === "panel" ? { left: 0, top: 0, right: CANVAS.width, bottom: layout.height } : above(textArea(bands, fullTop(bands, theme, captioned(scene)))),
      ...(input.models ? { models: input.models } : {}),
      ...(input.finishes?.has(scene.id) ? { finish: input.finishes.get(scene.id)! } : {}),
    });
    if (markup.three) three = true;
    if (markup.around) arounds.set(scene.id, markup.around);
    if (markup.cameras) cameras.set(scene.id, markup.cameras.map((time) => Number(at(scene.start)) + time));
    for (const [file, content] of markup.files ?? []) files.set(file, content);
    files.set(`compositions/${id}.html`, composition({ id, height: layout.height, theme, css: markup.css, html: markup.html, script: markup.script }));
    const host = `<div id="${id}-slot" class="slot"><div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${at(scene.start)}" data-duration="${at(scene.end - scene.start + tailOf(scene))}" data-track-index="${1 + (sceneLanes[i] ?? 0)}" data-track-kind="graphics" data-width="${CANVAS.width}" data-height="${layout.height}"></div></div>`;
    (scene.slot === "panel" ? panelHosts : scene.behind ? behindHosts : fullHosts).push(host);
  });

  const init: string[] = [];
  const lines: string[] = [];
  const carded = plan.shots.some((shot) => shot.layout === "card");
  const insets = plan.shots.some((shot) => shot.layout === "inset");
  const cutout = behindHosts.length > 0 || carded;
  const cams = cutout ? "#cam,#camfront" : "#cam";
  const set = (target: string, vars: Record<string, string | number>, frame: number): void => {
    if (frame === 0) init.push(`gsap.set(${JSON.stringify(target)}, ${JSON.stringify(vars)});`);
    else lines.push(`tl.set(${JSON.stringify(target)}, ${JSON.stringify(vars)}, ${at(frame)});`);
  };
  plan.shots.forEach((shot, k) => {
    const view = views[k];
    if (!view) return;
    const { camera, panel, inset, fade } = view;
    const cut = cuts[k];
    const late = shot.start + (cut?.after ?? 0);
    const when = (layer: Layer | "base"): number => {
      if (cut?.layer === "full") return (layer === "full") === cut.arriving ? shot.start : late;
      return cut?.layer === "panel" && !cut.arriving && layer === "panel" ? late : shot.start;
    };
    const split = shot.layout === "split" ? 1 : 0;
    const rect = shot.layout === "card" && shot.scene ? cardRect(layouts.get(shot.scene)!) : null;
    if (rect) set("#panel", { autoAlpha: 1, clipPath: `inset(${rect.top}px ${CANVAS.width - rect.right}px ${CANVAS.height - rect.bottom}px ${rect.left}px round ${Math.round(CARD.round * theme.shape.round)}px)` }, shot.start);
    else set("#panel", panel === null ? { autoAlpha: split } : { autoAlpha: split, clipPath: `inset(0px 0px ${CANVAS.height - panel}px 0px)` }, when("panel"));
    set("#seam", panel === null || rect ? { autoAlpha: split } : { autoAlpha: split, y: panel - 3 }, cut?.layer === "full" ? shot.start : when("panel"));
    set("#full", { autoAlpha: shot.layout === "full" || shot.layout === "inset" ? 1 : 0 }, when("full"));
    if (behindHosts.length > 0) set("#behind", { autoAlpha: shot.layout === "behind" ? 1 : 0 }, when("base"));
    if (carded) {
      set("#cardground", { autoAlpha: rect ? 1 : 0 }, when("base"));
      set("#cardedge", rect ? { autoAlpha: 1, left: rect.left, top: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top } : { autoAlpha: 0 }, when("base"));
      set("#camfront", { zIndex: rect ? 6 : 3, maskImage: fade && (fade.left || fade.right) ? `linear-gradient(90deg,${fade.left ? "transparent 0%,#000 16%" : "#000 0%"},${fade.right ? "#000 84%,transparent 100%" : "#000 100%"})` : "none" }, when("base"));
      if (rect) lines.push(`tl.fromTo("#panel,#cardedge", {"y":0}, ${JSON.stringify({ y: 10, duration: Number(at(shot.end - shot.start)) / 2, ease: "sine.inOut", yoyo: true, repeat: 1, immediateRender: false })}, ${at(shot.start)});`);
    }
    if (insets) set("#insetring", { autoAlpha: inset ? 1 : 0 }, when("base"));
    const leaving = plan.shots[k - 1];
    for (const scene of plan.scenes) {
      const gone = leaving?.scene === scene.id && shot.scene !== scene.id;
      set(`#scene-${scene.id}-slot`, { autoAlpha: shot.scene === scene.id ? 1 : 0 }, gone ? when(leaving.layout === "full" ? "full" : "panel") : shot.start);
    }
    const unset = insets ? { x: 0, clipPath: "none", zIndex: 1 } : {};
    if (inset) set("#cam", insetVars(inset), shot.start);
    else {
      set(
        insets ? "#cam" : cams,
        { ...unset, y: camera.y, scale: camera.scale, transformOrigin: `${camera.originX}px ${camera.originY}px` },
        when("base"),
      );
      if (insets && cutout) set("#camfront", { y: camera.y, scale: camera.scale, transformOrigin: `${camera.originX}px ${camera.originY}px` }, when("base"));
    }
    if (camera.toScale !== camera.scale) {
      const vars = { scale: camera.toScale, duration: Number(at(shot.end - shot.start)), ease: "none", immediateRender: false };
      lines.push(`tl.fromTo(${JSON.stringify(cams)}, ${JSON.stringify({ scale: camera.scale })}, ${JSON.stringify(vars)}, ${at(shot.start)});`);
    }
  });

  const moves = cutMarkup(cuts, plan.shots, (k) => views[k]?.panel ?? theme.panel.minHeight, fps);
  lines.push(...moves.lines);

  const sfx = placeSfx(plan.sfx, input.sounds, fps, total);
  const audio = [
    ...(input.media.voice === null
      ? []
      : [`<audio id="voice" class="clip" src="assets/voice.wav" data-start="0" data-duration="${round6(input.media.voice)}" data-track-index="10" data-volume="1"></audio>`]),
    ...(input.media.music
      ? [`<audio id="music" class="clip" src="assets/music.wav" data-start="0" data-duration="${total}" data-track-index="11" data-volume="1"></audio>`]
      : []),
    ...sfx.map(
      (effect) =>
        `<audio id="${effect.id}" class="clip" src="assets/sfx/${effect.sound}.wav" data-start="${effect.start}" data-duration="${effect.duration}" data-track-index="${20 + effect.lane}" data-volume="${effect.volume}"></audio>`,
    ),
  ];

  const videoEnd = round6(input.media.video ?? 0);
  const hold = input.media.hold
    ? `<img id="plate-hold" class="clip" src="assets/plate-hold.png" data-start="${videoEnd}" data-duration="${round6(total - videoEnd)}" data-track-index="0" alt="" />`
    : "";
  const person = input.media.person
    ? `<video id="person" class="clip" src="assets/person.webm" data-start="0" data-duration="${videoEnd}" data-track-index="1" muted playsinline></video>${
        input.media.hold ? `<img id="person-hold" class="clip" src="assets/person-hold.png" data-start="${videoEnd}" data-duration="${round6(total - videoEnd)}" data-track-index="1" alt="" />` : ""
      }`
    : "";
  const { panel, full } = theme;
  files.set(
    "index.html",
    `<!doctype html>
<html data-resolution="portrait">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${CANVAS.width}, height=${CANVAS.height}" />
<title>${escapeHtml(plan.title)}</title>
<script src="${GSAP_URL}"></script>${three ? `\n${THREE_LOADER}` : ""}
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden;background:${theme.ground}}
#root{position:relative;width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden}
#ground{position:absolute;inset:0;background:${theme.ground}}
#cam{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;z-index:1}
#plate,#plate-hold,#person,#person-hold{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;object-fit:cover}
#behind{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden;z-index:2}
#camfront{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;z-index:3;pointer-events:none}
#panel{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden;z-index:5;background:${panel.background}}
#seam{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:3px;z-index:7;background:${panel.edge};box-shadow:${panel.shadow}}
#full{position:absolute;left:0;top:0;width:${CANVAS.width}px;height:${CANVAS.height}px;overflow:hidden;z-index:6;background:${full.background}}
.slot{position:absolute;inset:0}
#captions{z-index:20}
${carded ? cardCss(theme) : ""}${insets ? insetCss(theme) : ""}${lowers.length > 0 ? "#lowers{z-index:19}\n" : ""}${moves.css}${finishCss(theme)}${input.stand ? STAND : ""}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${CANVAS.width}" data-height="${CANVAS.height}">
<div id="ground"></div>
${moves.defs}${moves.world ? `<div id="world">\n` : ""}<div id="cam">${input.stand ? `<div id="stand" aria-hidden="true"><i></i><b></b></div>` : ""}${input.media.video === null ? "" : `<video id="plate" class="clip" src="assets/plate.mp4" data-start="0" data-duration="${videoEnd}" data-track-index="0" muted playsinline></video>`}${hold}</div>${carded ? `<div id="cardground" aria-hidden="true"></div><div id="cardedge" aria-hidden="true" data-layout-ignore></div>` : ""}${behindHosts.length > 0 ? `<div id="behind">${behindHosts.join("")}</div>` : ""}${cutout ? `<div id="camfront">${person}</div>` : ""}
<div id="panel">${panelHosts.join("")}</div>
<div id="seam"></div>
<div id="full">${fullHosts.join("")}</div>
${insets ? `<div id="insetring" aria-hidden="true" data-layout-ignore></div>\n` : ""}${moves.world ? "</div>\n" : ""}${moves.overlay}<div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="${total}" data-track-index="${2 + Math.max(0, ...sceneLanes)}" data-track-kind="captions" data-width="${CANVAS.width}" data-height="${CANVAS.height}"></div>
${lowers.length > 0 ? `<div id="lowers" data-composition-id="lowers" data-composition-src="compositions/lowers.html" data-start="0" data-duration="${total}" data-track-index="${3 + Math.max(0, ...sceneLanes)}" data-track-kind="graphics" data-width="${CANVAS.width}" data-height="${CANVAS.height}"></div>\n` : ""}${audio.join("\n")}${theme.finish ? `\n<div id="finish" aria-hidden="true" data-layout-ignore></div>` : ""}
</div>
<script>
window.__timelines = window.__timelines || {};
${init.join("\n")}
const tl = gsap.timeline({ paused: true });
${lines.join("\n")}
window.__timelines["main"] = tl;
</script>
</body>
</html>
`,
  );

  files.set(
    "hyperframes.json",
    `${JSON.stringify(
      {
        $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
        paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
        media: { autoProxy: true },
      },
      null,
      2,
    )}\n`,
  );
  files.set("meta.json", `${JSON.stringify({ id: "main", name: plan.title, platforms: plan.platforms, ...(theme.set.display ? { look: { preset: theme.name, strays: plan.scenes.filter((scene) => (scene.props as { color?: unknown }).color !== undefined).map((scene) => scene.id) } } : {}) }, null, 2)}\n`);

  const sceneLayouts = plan.scenes.flatMap((scene) => {
    const layout = layouts.get(scene.id);
    return layout ? [{ id: scene.id, slot: scene.slot, height: layout.height, scale: layout.placement.scale, around: arounds.get(scene.id) ?? [], cameras: cameras.get(scene.id) ?? [] }] : [];
  });
  return { files, warnings, sfx, layouts: sceneLayouts, three, shots: plan.shots };
}
