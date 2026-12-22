import { constants } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cutOut } from "./cutout.ts";
import { compileProject, type Project, type SfxPlacement } from "./compile/project.ts";
import { Measured } from "./intake.ts";
import { loadLibrary, soundPath, trackPath } from "./library.ts";
import { parseFace } from "./media/face.ts";
import { lastFrame, lastFrameAlpha, prepareMusic, prepareVoice, probeDuration, type Loudness, type Recording } from "./media/ffmpeg.ts";
import { resolvePlan, type ResolvedCaption, type ResolvedPlan } from "./plan/resolve.ts";
import { ownScenes } from "./own-scenes.ts";
import { parsePlan, type Platform } from "./plan/schema.ts";
import { parseTranscript } from "./plan/transcript.ts";
import { Manifest } from "./scenes/assembly-motion.ts";
import { sceneKinds } from "./scenes/index.ts";
import type { LoadedModel } from "./scenes/types.ts";
import { THREE_FILES } from "./scenes/three.ts";
import { finishTimes, type FinishTimes } from "./pace.ts";
import { themeFor } from "./theme/look.ts";
import { CANVAS } from "./theme/theme.ts";

const MARKER = ".fenix-build";
const FONTS = fileURLToPath(new URL("./assets/fonts", import.meta.url));
const TEXTURES = fileURLToPath(new URL("./assets/textures", import.meta.url));
const THREE_ROOT = fileURLToPath(new URL("../node_modules/three", import.meta.url));
const MODELS = fileURLToPath(new URL("./assets/models", import.meta.url));
export const HDRI = fileURLToPath(new URL("./assets/hdri/studio_small_08_1k.hdr", import.meta.url));

export interface BuildOptions {
  readonly finishes?: ReadonlyMap<string, string>;
  readonly captions?: readonly ResolvedCaption[];
  readonly stand?: boolean;
}

export function modelDir(ref: string, planDir: string): string {
  return ref.startsWith("fenix:") ? path.join(MODELS, ref.slice("fenix:".length)) : path.resolve(planDir, ref);
}

function modelsOf(scene: ResolvedPlan["scenes"][number]): string[] {
  const props = scene.props as { readonly model?: unknown; readonly actors?: Readonly<Record<string, { readonly model?: unknown }>> };
  return [props.model, ...Object.values(props.actors ?? {}).map((actor) => actor.model)].filter((ref): ref is string => typeof ref === "string");
}

export interface BuildResult {
  readonly outDir: string;
  readonly plan: ResolvedPlan;
  readonly warnings: readonly string[];
  readonly voice: Loudness | null;
  readonly music: Loudness | null;
  readonly sfx: readonly SfxPlacement[];
  readonly layouts: Project["layouts"];
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, "utf8"));
}

async function recordingOf(voice: string): Promise<Recording | null> {
  return readFile(path.join(path.dirname(voice), "intake.json"), "utf8")
    .then((text) => Measured.parse((JSON.parse(text) as { measured: unknown }).measured).sound)
    .catch(() => null);
}

async function prepareOutDir(outDir: string): Promise<void> {
  const entries = await readdir(outDir).catch(() => null);
  if (entries && entries.length > 0 && !entries.includes(MARKER)) {
    throw new Error(`${outDir} is not empty and was not made by fenix-studio: choose another --out`);
  }
  await rm(outDir, { recursive: true, force: true });
  await mkdir(path.join(outDir, "assets", "sfx"), { recursive: true });
  await mkdir(path.join(outDir, "assets", "fonts"), { recursive: true });
  await mkdir(path.join(outDir, "compositions"), { recursive: true });
  await writeFile(path.join(outDir, MARKER), "");
}

const TITLED = new Set(["headline", "title-3d", "section-card", "checklist-card", "design-select"]);

function coverTime(plan: ResolvedPlan, kinds: ReadonlyMap<string, string>): number {
  if (plan.cover !== undefined) return plan.cover / plan.fps;
  const titles = plan.shots.filter((shot) => shot.scene !== null && TITLED.has(kinds.get(shot.scene) ?? "") && shot.end - shot.start >= plan.fps * 0.6);
  const titled = titles.find((shot) => shot.end - shot.start >= plan.fps) ?? titles[0];
  return titled ? (titled.start + Math.min(plan.fps, (titled.end - titled.start) * 0.75)) / plan.fps : (plan.frames / plan.fps) * 0.2;
}

function timeline(plan: ResolvedPlan, layouts: Project["layouts"], spoken: string, work: FinishTimes | null, held: number | null): unknown {
  const around = new Map(layouts.map((layout) => [layout.id, layout.around]));
  const cameras = new Map(layouts.map((layout) => [layout.id, layout.cameras]));
  const cuts = layouts.flatMap((layout) => layout.cameras);
  const sec = (frame: number): number => Math.round((frame / plan.fps) * 1000) / 1000;
  const kinds = new Map(plan.scenes.map((scene) => [scene.id, scene.type]));
  const moments = [...plan.shots.map((shot) => shot.start), ...plan.scenes.flatMap((scene) => Object.values(scene.cues).flat())];
  return {
    duration: sec(plan.frames),
    fps: plan.fps,
    cover: Math.round(coverTime(plan, kinds) * 1000) / 1000,
    ...(spoken ? { spoken } : {}),
    ...(work ? { finish: work } : {}),
    ...(held === null ? {} : { held: Math.round(held * 1000) / 1000 }),
    footage: plan.input !== null,
    beats: [...new Set([...moments.map(sec), ...cuts.map((time) => Math.round(time * 1000) / 1000)])].filter((time) => time > 0).sort((a, b) => a - b),
    shots: plan.shots.map((shot, index) => ({
      index,
      start: sec(shot.start),
      end: sec(shot.end),
      layout: shot.layout,
      ...(shot.transition ? { transition: shot.transition } : {}),
      ...(shot.punch === undefined ? {} : { punch: true }),
      scene: shot.scene,
      kind: shot.scene ? (kinds.get(shot.scene) ?? null) : null,
      around: shot.scene ? (around.get(shot.scene) ?? []) : [],
      cameras: shot.scene ? (cameras.get(shot.scene) ?? []).filter((time) => time >= sec(shot.start) - 0.001 && time < sec(shot.end)) : [],
    })),
    captions: plan.captions.map((caption) => ({ start: sec(caption.start), end: sec(caption.end), text: caption.text, tone: caption.tone })),
    sfx: plan.sfx.map((effect) => ({ sound: effect.sound, at: sec(effect.at) })),
  };
}

export async function build(planPath: string, outDir: string, platforms?: readonly Platform[], options: BuildOptions = {}): Promise<BuildResult> {
  const planFile = path.resolve(planPath);
  const from = (file: string): string => path.resolve(path.dirname(planFile), file);
  const parsed = parsePlan(await readJson(planFile));
  const plan = platforms && platforms.length > 0 ? { ...parsed, platforms: [...platforms] } : parsed;
  const input = plan.input;
  const spoken = input ? { audio: input.voice, words: input.words } : plan.narration;
  const words = spoken ? parseTranscript(await readJson(from(spoken.words))) : [];
  const faces = input ? parseFace(await readJson(from(input.face)), CANVAS.width, CANVAS.height) : [];
  const library = await loadLibrary();
  const voiceDuration = spoken ? await probeDuration(from(spoken.audio)) : null;
  const videoDuration = input ? await probeDuration(from(input.video)) : null;
  const kinds = new Map([...sceneKinds, ...(await ownScenes(plan, path.dirname(planFile)))]);
  const settled = resolvePlan(plan, {
    words,
    mediaDuration: voiceDuration ?? plan.duration ?? 0,
    sceneTypes: kinds,
    sounds: new Set(library.sounds.keys()),
    tracks: new Set(library.tracks.keys()),
  });
  const wanted = options.captions ? { ...settled, captions: options.captions } : settled;
  const cutout = input ? await cutOut(wanted, input.person ? from(input.person) : null, from(input.video)) : { plan: wanted, file: null, warnings: [] };
  const resolved = cutout.plan;

  const out = path.resolve(outDir);
  await prepareOutDir(out);
  const asset = (...parts: string[]): string => path.join(out, "assets", ...parts);
  if (input) await copyFile(from(input.video), asset("plate.mp4"), constants.COPYFILE_FICLONE);
  const hold = videoDuration !== null && videoDuration < resolved.frames / resolved.fps;
  if (hold) await lastFrame(asset("plate.mp4"), asset("plate-hold.png"));
  const person = cutout.file;
  if (person) {
    await copyFile(person, asset("person.webm"), constants.COPYFILE_FICLONE);
    if (hold) await lastFrameAlpha(asset("person.webm"), asset("person-hold.png"));
  }
  const theme = themeFor(plan.look);
  for (const font of theme.fonts) await copyFile(path.join(FONTS, font.file), asset("fonts", font.file));
  if (theme.finish?.texture) {
    await mkdir(asset("textures"), { recursive: true });
    await copyFile(path.join(TEXTURES, theme.finish.texture), asset("textures", theme.finish.texture));
  }
  for (const name of new Set(resolved.sfx.map((effect) => effect.sound))) {
    const sound = library.sounds.get(name);
    if (sound) await copyFile(soundPath(library, sound), asset("sfx", `${name}.wav`));
  }
  const models = new Map<string, LoadedModel>();
  for (const ref of resolved.scenes.flatMap(modelsOf)) {
    if (models.has(ref)) continue;
    const dir = modelDir(ref, path.dirname(planFile));
    const manifest = Manifest.parse(await readJson(path.join(dir, "parts.json")).catch(() => {
      throw new Error(`model "${ref}": no parts.json in ${dir} (run fenix cad first)`);
    }));
    const slug = ref.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
    await mkdir(asset("models"), { recursive: true });
    await copyFile(path.join(dir, "model.glb"), asset("models", `${slug}.glb`));
    for (const part of manifest.parts) {
      if (!part.texture) continue;
      await mkdir(asset("models", `${slug}-textures`), { recursive: true });
      await copyFile(path.join(dir, part.texture.file), asset("models", `${slug}-textures`, path.basename(part.texture.file)));
    }
    models.set(ref, { url: `assets/models/${slug}.glb`, manifest });
  }
  const finishes = new Map<string, string>();
  for (const [sceneId, file] of options.finishes ?? []) {
    await mkdir(asset("finish"), { recursive: true });
    await copyFile(file, asset("finish", `${sceneId}.webm`));
    finishes.set(sceneId, `assets/finish/${sceneId}.webm`);
  }
  const voice = spoken ? await prepareVoice(from(spoken.audio), asset("voice.wav"), input ? await recordingOf(from(input.voice)) : null) : null;
  const track = resolved.music ? library.tracks.get(resolved.music.track) : undefined;
  const music =
    resolved.music && track
      ? await prepareMusic({
          track: trackPath(library, track),
          voice: voice ? asset("voice.wav") : null,
          target: asset("music.wav"),
          duration: resolved.frames / resolved.fps,
          offset: resolved.music.offset,
          level: resolved.music.level,
        })
      : null;

  const project = compileProject({
    plan: resolved,
    faces,
    theme,
    kinds,
    sounds: library.sounds,
    media: { video: videoDuration, voice: voiceDuration, music: music !== null, hold, person: person !== null },
    models,
    finishes,
    stand: options.stand ?? false,
  });
  for (const [file, content] of project.files) {
    await mkdir(path.dirname(path.join(out, file)), { recursive: true });
    await writeFile(path.join(out, file), content);
  }
  await writeFile(path.join(out, "timeline.json"), JSON.stringify(timeline({ ...resolved, shots: project.shots }, project.layouts, words.map((word) => word.text).join(" "), finishTimes(project.files), hold ? videoDuration : null)));
  if (project.three) {
    await mkdir(asset("hdri"), { recursive: true });
    await copyFile(HDRI, asset("hdri", "studio.hdr"));
    for (const file of THREE_FILES) {
      await mkdir(path.dirname(asset("three", file)), { recursive: true });
      await copyFile(path.join(THREE_ROOT, file), asset("three", file));
    }
  }
  return { outDir: out, plan: resolved, warnings: [...cutout.warnings, ...project.warnings], voice, music, sfx: project.sfx, layouts: project.layouts };
}
