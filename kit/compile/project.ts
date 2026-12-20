import type { Sound } from "../library.ts";
import { faceStats, type FaceBox, type FaceStats } from "../media/face.ts";
import { PlanError, type Issue } from "../plan/errors.ts";
import type { ResolvedPlan, ResolvedSfx, ResolvedShot, Slot } from "../plan/resolve.ts";
import { THREE_LOADER } from "../scenes/three.ts";
import type { LoadedModel, SceneKind } from "../scenes/types.ts";
import { CANVAS, type Theme } from "../theme/theme.ts";
import { frameShot, panelLimit } from "./camera.ts";
import { captionsComposition, placeCaptions } from "./captions.ts";
import { composition, escapeHtml, lanes, seconds } from "./html.ts";
import { fit, inset, pictureArea, safeBands, textArea, type Area, type Band, type Box, type Placement } from "./safe.ts";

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

export function layoutFull(box: Box, bands: readonly Band[], theme: Theme, captioned = true): SceneLayout | null {
  const top = fullTop(bands, theme, captioned);
  const placement = fit(box, bands, { top, bottom: CANVAS.height - 40 }, theme.minScale, theme.maxScale, Math.max(top, CANVAS.height * HEAD_ROOM));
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

export function compileProject(input: ProjectInput): Project {
  const { plan, theme } = input;
  const { fps } = plan;
  const at = (frame: number): string => seconds(frame, fps);
  const total = Number(at(plan.frames));
  const files = new Map<string, string>();

  const bands = inset(safeBands(plan.platforms), theme.safeMargin);
  const statsOf = (shot: ResolvedShot): FaceStats | null => faceStats(input.faces, shot.start / fps, shot.end / fps);

  const captioned = (scene: { readonly start: number; readonly end: number }): boolean => plan.captions.some((caption) => caption.start < scene.end && caption.end > scene.start);
  const layouts = new Map<string, SceneLayout>();
  const issues: Issue[] = [];
  for (const scene of plan.scenes) {
    const kind = input.kinds.get(scene.type);
    if (!kind) throw new Error(`scene type "${scene.type}" is not registered`);
    const box = kind.box(kind.props.parse(scene.props), scene.slot);
    const layout =
      scene.slot === "panel"
        ? layoutPanel(box, plan.shots.filter((shot) => shot.scene === scene.id).map((shot) => panelLimit(statsOf(shot), theme)), bands, theme)
        : scene.behind
          ? (layoutBehind(box, bands, theme) ?? layoutFull(box, bands, theme, captioned(scene)))
          : layoutFull(box, bands, theme, captioned(scene));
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
  const { clips, warnings } = placeCaptions(plan.captions, plan.shots, views, theme, bands);
  files.set("compositions/captions.html", captionsComposition(clips, theme, fps));

  const sceneLanes = lanes(plan.scenes);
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
      picture: scene.slot === "panel" ? { left: 0, top: 0, right: CANVAS.width, bottom: layout.height } : pictureArea(fullTop(bands, theme, captioned(scene))),
      safe: scene.slot === "panel" ? { left: 0, top: 0, right: CANVAS.width, bottom: layout.height } : textArea(bands, fullTop(bands, theme, captioned(scene))),
      ...(input.models ? { models: input.models } : {}),
      ...(input.finishes?.has(scene.id) ? { finish: input.finishes.get(scene.id)! } : {}),
    });
    if (markup.three) three = true;
    if (markup.around) arounds.set(scene.id, markup.around);
    if (markup.cameras) cameras.set(scene.id, markup.cameras.map((time) => Number(at(scene.start)) + time));
    for (const [file, content] of markup.files ?? []) files.set(file, content);
    files.set(`compositions/${id}.html`, composition({ id, height: layout.height, theme, css: markup.css, html: markup.html, script: markup.script }));
    const host = `<div id="${id}-slot" class="slot"><div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${at(scene.start)}" data-duration="${at(scene.end - scene.start)}" data-track-index="${1 + (sceneLanes[i] ?? 0)}" data-track-kind="graphics" data-width="${CANVAS.width}" data-height="${layout.height}"></div></div>`;
    (scene.slot === "panel" ? panelHosts : scene.behind ? behindHosts : fullHosts).push(host);
  });

  const init: string[] = [];
  const lines: string[] = [];
  const cams = behindHosts.length > 0 ? "#cam,#camfront" : "#cam";
  const set = (target: string, vars: Record<string, string | number>, frame: number): void => {
    if (frame === 0) init.push(`gsap.set(${JSON.stringify(target)}, ${JSON.stringify(vars)});`);
    else lines.push(`tl.set(${JSON.stringify(target)}, ${JSON.stringify(vars)}, ${at(frame)});`);
  };
  plan.shots.forEach((shot, k) => {
    const view = views[k];
    if (!view) return;
    const { camera, panel } = view;
    const split = shot.layout === "split" ? 1 : 0;
    set("#panel", panel === null ? { autoAlpha: split } : { autoAlpha: split, clipPath: `inset(0px 0px ${CANVAS.height - panel}px 0px)` }, shot.start);
    set("#seam", panel === null ? { autoAlpha: split } : { autoAlpha: split, y: panel - 3 }, shot.start);
    set("#full", { autoAlpha: shot.layout === "full" ? 1 : 0 }, shot.start);
    if (behindHosts.length > 0) set("#behind", { autoAlpha: shot.layout === "behind" ? 1 : 0 }, shot.start);
    for (const scene of plan.scenes) {
      set(`#scene-${scene.id}-slot`, { autoAlpha: shot.scene === scene.id ? 1 : 0 }, shot.start);
    }
    set(
      cams,
      { y: camera.y, scale: camera.scale, transformOrigin: `${camera.originX}px ${camera.originY}px` },
      shot.start,
    );
    if (camera.toScale !== camera.scale) {
      const vars = { scale: camera.toScale, duration: Number(at(shot.end - shot.start)), ease: "none", immediateRender: false };
      lines.push(`tl.fromTo(${JSON.stringify(cams)}, ${JSON.stringify({ scale: camera.scale })}, ${JSON.stringify(vars)}, ${at(shot.start)});`);
    }
  });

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
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${CANVAS.width}" data-height="${CANVAS.height}">
<div id="ground"></div>
<div id="cam">${input.media.video === null ? "" : `<video id="plate" class="clip" src="assets/plate.mp4" data-start="0" data-duration="${videoEnd}" data-track-index="0" muted playsinline></video>`}${hold}</div>${behindHosts.length > 0 ? `<div id="behind">${behindHosts.join("")}</div><div id="camfront">${person}</div>` : ""}
<div id="panel">${panelHosts.join("")}</div>
<div id="seam"></div>
<div id="full">${fullHosts.join("")}</div>
<div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="${total}" data-track-index="${2 + Math.max(0, ...sceneLanes)}" data-track-kind="captions" data-width="${CANVAS.width}" data-height="${CANVAS.height}"></div>
${audio.join("\n")}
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
  files.set("meta.json", `${JSON.stringify({ id: "main", name: plan.title, platforms: plan.platforms }, null, 2)}\n`);

  const sceneLayouts = plan.scenes.flatMap((scene) => {
    const layout = layouts.get(scene.id);
    return layout ? [{ id: scene.id, slot: scene.slot, height: layout.height, scale: layout.placement.scale, around: arounds.get(scene.id) ?? [], cameras: cameras.get(scene.id) ?? [] }] : [];
  });
  return { files, warnings, sfx, layouts: sceneLayouts, three };
}
