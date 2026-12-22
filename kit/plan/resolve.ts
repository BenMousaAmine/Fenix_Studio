import type { z } from "zod";
import { PlanError, zodIssues, type Issue } from "./errors.ts";
import { punchIn } from "./punch.ts";
import type { CaptionStyle, Input, Music, Plan, Platform, Shot, TimeRef, Tone, Transition } from "./schema.ts";
import type { Word } from "./transcript.ts";

export type Slot = "panel" | "full";
export type Layout = Shot["layout"];

export interface CueSpec {
  readonly many: boolean;
  readonly required: boolean;
}

export interface SceneType {
  readonly name: string;
  readonly slots: readonly Slot[];
  readonly props: z.ZodType;
  readonly cues: Readonly<Record<string, CueSpec>>;
  readonly timed?: readonly string[];
  check?(props: unknown, cueCounts: Readonly<Record<string, number>>): readonly string[];
}

export interface ResolveContext {
  readonly words: readonly Word[];
  readonly mediaDuration: number;
  readonly sceneTypes: ReadonlyMap<string, SceneType>;
  readonly sounds: ReadonlySet<string>;
  readonly tracks: ReadonlySet<string>;
}

export interface ResolvedShot {
  readonly start: number;
  readonly end: number;
  readonly layout: Layout;
  readonly scene: string | null;
  readonly zoom: number;
  readonly push: number;
  readonly transition?: Transition;
  readonly lower?: { readonly title: string; readonly note: string | null };
  readonly punch?: number;
  readonly centred?: true;
}

export interface ResolvedScene {
  readonly id: string;
  readonly type: string;
  readonly slot: Slot;
  readonly props: unknown;
  readonly cues: Readonly<Record<string, readonly number[]>>;
  readonly start: number;
  readonly end: number;
  readonly behind: boolean;
  readonly inset?: true;
}

export interface SpokenWord {
  readonly text: string;
  readonly at: number;
}

export interface ResolvedCaption {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly tone: Tone;
  readonly words?: readonly SpokenWord[];
  readonly closes?: boolean;
}

export interface ResolvedSfx {
  readonly sound: string;
  readonly at: number;
  readonly volume: number;
  readonly duration: number | null;
}

export interface ResolvedPlan {
  readonly title: string;
  readonly fps: number;
  readonly frames: number;
  readonly platforms: readonly Platform[];
  readonly input: Input | null;
  readonly music: Music | null;
  readonly shots: readonly ResolvedShot[];
  readonly scenes: readonly ResolvedScene[];
  readonly captions: readonly ResolvedCaption[];
  readonly sfx: readonly ResolvedSfx[];
  readonly cover?: number;
  readonly captionStyle?: CaptionStyle;
}

interface SceneUse {
  readonly slots: Set<Slot>;
  readonly layouts: Set<string>;
  start: number;
  end: number;
}

const CAPTION_LEAD_FRAMES = 2;
const CAPTION_PAUSE = 0.45;
const CAPTION_LINGER = 0.25;
const CAPTION_LAST = 2;
const SENTENCE_GAP = 0.25;

const SLOT_LABEL: Record<Slot, string> = { panel: "split shots", full: "full shots" };
const FULL_SLOT: ReadonlySet<Layout> = new Set(["full", "behind", "inset"]);

function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function captionText(words: readonly Word[]): string {
  return words.map((word) => word.text.replace(/[.,;:]+$/u, "")).join(" ");
}

function timedWords(text: string, spoken: readonly Word[], toFrame: (seconds: number) => number): SpokenWord[] {
  const shown = text.split(/\s+/).filter(Boolean);
  if (shown.length === spoken.length) return shown.map((word, i) => ({ text: word, at: toFrame(spoken[i]!.start) }));
  const [start, end] = [spoken[0]!.start, spoken.at(-1)!.end];
  const letters = shown.reduce((sum, word) => sum + word.length, 0);
  let before = 0;
  return shown.map((word) => {
    const at = toFrame(start + ((end - start) * before) / letters);
    before += word.length;
    return { text: word, at };
  });
}

export function resolvePlan(plan: Plan, ctx: ResolveContext): ResolvedPlan {
  const issues: Issue[] = [];
  const { fps } = plan;
  const frames = Math.round(ctx.mediaDuration * fps) + Math.round(plan.hold * fps);
  const toFrame = (secondsValue: number): number => Math.floor(secondsValue * fps + 1e-6);
  const seconds = (frame: number): string => (frame / fps).toFixed(3);

  const inVideo = (frame: number, path: string): number | null => {
    if (frame >= 0 && frame < frames) return frame;
    issues.push({
      path,
      message: `resolves to frame ${frame} (${seconds(frame)} s), outside the video (frames 0-${frames - 1})`,
    });
    return null;
  };

  const word = (index: number, path: string): Word | null => {
    const found = ctx.words[index];
    if (found) return found;
    issues.push({
      path,
      message:
        ctx.words.length === 0
          ? "this plan has no transcript: use seconds instead of word references"
          : `word ${index} does not exist (the transcript has words 0-${ctx.words.length - 1})`,
    });
    return null;
  };

  const time = (ref: TimeRef, path: string): number | null => {
    if (typeof ref === "number") return inVideo(Math.round(ref * fps), path);
    const target = word(ref.word, path);
    if (!target) return null;
    if (ref.text !== undefined && normalize(ref.text) !== normalize(target.text)) {
      issues.push({ path, message: `word ${ref.word} is "${target.text}", expected "${ref.text}"` });
      return null;
    }
    return inVideo(toFrame((ref.edge === "start" ? target.start : target.end) + ref.offset), path);
  };

  const starts = plan.shots.map((shot, i) => time(shot.at, `shots[${i}].at`));
  starts.forEach((start, i) => {
    if (start === null) return;
    if (i === 0 && start !== 0) {
      issues.push({ path: "shots[0].at", message: `the first shot must start at 0, it starts at frame ${start}` });
    }
    const previous = i > 0 ? starts[i - 1] : null;
    if (previous !== null && previous !== undefined && start <= previous) {
      issues.push({ path: `shots[${i}].at`, message: `starts at frame ${start}, not after shots[${i - 1}] (frame ${previous})` });
    }
  });
  if (plan.input && plan.narration) {
    issues.push({ path: "narration", message: "only for plans without input: the video already has its voice" });
  }
  if (!plan.input && !plan.narration && plan.duration === undefined) {
    issues.push({ path: "duration", message: "a plan without input needs its length in seconds" });
  }
  if (plan.narration && plan.duration !== undefined) {
    issues.push({ path: "duration", message: "only for plans without a voice: the narration sets the length" });
  }
  if (plan.input && plan.duration !== undefined) {
    issues.push({ path: "duration", message: "only for plans without input: the voice sets the length" });
  }
  plan.shots.forEach((shot, i) => {
    if (shot.layout !== "split" && shot.layout !== "full" && !plan.input) {
      issues.push({ path: `shots[${i}].layout`, message: `a ${shot.layout} shot needs an input video` });
    }
  });
  const shotsOk = issues.length === 0;

  const shots: ResolvedShot[] = plan.shots.map((shot, i) => {
    const start = starts[i] ?? 0;
    const end = starts[i + 1] ?? frames;
    const opened = shot.transition && shot.transition !== "cut" && i > 0 ? { transition: shot.transition } : {};
    if (shot.layout === "speaker") {
      return { start, end, layout: shot.layout, scene: null, zoom: shot.zoom, push: shot.push, ...opened };
    }
    if (shot.layout === "lower") {
      return { start, end, layout: shot.layout, scene: null, zoom: shot.zoom, push: shot.push, ...opened, lower: { title: shot.title, note: shot.note ?? null } };
    }
    if (shot.layout === "behind") {
      return { start, end, layout: shot.layout, scene: shot.scene, zoom: shot.zoom, push: shot.push, ...opened };
    }
    return { start, end, layout: shot.layout, scene: shot.scene, zoom: 1, push: 0, ...opened };
  });

  const uses = new Map<string, SceneUse>();
  shots.forEach((shot, i) => {
    if (shot.scene === null) return;
    if (!Object.hasOwn(plan.scenes, shot.scene)) {
      const defined = Object.keys(plan.scenes).join(", ") || "none";
      issues.push({ path: `shots[${i}].scene`, message: `unknown scene "${shot.scene}" (defined: ${defined})` });
      return;
    }
    const slot: Slot = FULL_SLOT.has(shot.layout) ? "full" : "panel";
    const use = uses.get(shot.scene);
    if (use) {
      use.slots.add(slot);
      use.layouts.add(shot.layout);
      use.start = Math.min(use.start, shot.start);
      use.end = Math.max(use.end, shot.end);
    } else {
      uses.set(shot.scene, { slots: new Set([slot]), layouts: new Set([shot.layout]), start: shot.start, end: shot.end });
    }
  });

  const scenes: ResolvedScene[] = [];
  for (const [id, scene] of Object.entries(plan.scenes)) {
    const path = `scenes.${id}`;
    const use = uses.get(id);
    const type = ctx.sceneTypes.get(scene.use);
    if (!use) issues.push({ path, message: "no shot shows this scene" });
    if (!type) {
      const available = [...ctx.sceneTypes.keys()].join(", ") || "none";
      issues.push({ path: `${path}.use`, message: `unknown scene type "${scene.use}" (available: ${available})` });
    }
    if (!use || !type) continue;

    const [slot = "panel", ...otherSlots] = [...use.slots];
    if (otherSlots.length > 0) {
      issues.push({ path, message: "shown by both split and full shots: a scene has one size, define one scene per layout" });
    } else if (use.layouts.has("behind") && use.layouts.size > 1) {
      issues.push({ path, message: "shown by both full and behind shots: define one scene for each" });
    } else if (!type.slots.includes(slot)) {
      const fits = type.slots.map((s) => SLOT_LABEL[s]).join(" or ");
      issues.push({ path: `${path}.use`, message: `"${type.name}" is made for ${fits}, but it is shown in ${SLOT_LABEL[slot]}` });
    }

    const props = type.props.safeParse(scene.props);
    if (!props.success) issues.push(...zodIssues(props.error, ["scenes", id, "props"]));

    const cues: Record<string, number[]> = {};
    for (const [name, value] of Object.entries(scene.cues)) {
      const cuePath = `${path}.cues.${name}`;
      const spec = type.cues[name];
      if (!spec) {
        const known = Object.keys(type.cues).join(", ") || "none";
        issues.push({ path: cuePath, message: `unknown cue (known: ${known})` });
        continue;
      }
      if (Array.isArray(value) && !spec.many) {
        issues.push({ path: cuePath, message: "takes one time, not a list" });
        continue;
      }
      const refs = Array.isArray(value) ? value : [value];
      const resolved: number[] = [];
      refs.forEach((ref, k) => {
        const refPath = Array.isArray(value) ? `${cuePath}[${k}]` : cuePath;
        const frame = time(ref, refPath);
        if (frame === null) return;
        if (shotsOk && (frame < use.start || frame >= use.end)) {
          issues.push({
            path: refPath,
            message: `frame ${frame} (${seconds(frame)} s) is outside the scene's screen time (frames ${use.start}-${use.end - 1})`,
          });
        }
        resolved.push(frame);
      });
      cues[name] = resolved;
    }
    for (const [name, spec] of Object.entries(type.cues)) {
      if (spec.required && !Object.hasOwn(scene.cues, name)) {
        issues.push({ path: `${path}.cues`, message: `missing cue "${name}"` });
      }
    }
    const timed = (data: unknown): unknown => {
      const placed: Record<string, unknown> = { ...(data as Record<string, unknown>) };
      for (const name of type.timed ?? []) {
        const list = (placed[name] ?? []) as readonly (Record<string, unknown> & { readonly at: TimeRef; readonly until?: TimeRef })[];
        const frames = list.map((item, k) => {
          const frame = time(item.at, `${path}.props.${name}[${k}].at`);
          if (frame !== null && shotsOk && (frame < use.start || frame >= use.end)) issues.push({ path: `${path}.props.${name}[${k}].at`, message: `${seconds(frame)} s is outside the scene's screen time (${seconds(use.start)}-${seconds(use.end)} s)` });
          return frame ?? use.start;
        });
        const local = (frame: number): number => Math.max(0, Math.round(((frame - use.start) / fps) * 1e4) / 1e4);
        placed[name] = list.map((item, k) => ({ ...item, at: local(frames[k]!), ...(item.until === undefined ? {} : { until: local(time(item.until, `${path}.props.${name}[${k}].until`) ?? use.end) }) }));
        cues[name] = frames;
      }
      return placed;
    };
    const settled = props.success ? (type.timed ? timed(props.data) : props.data) : scene.props;
    if (props.success && type.check) {
      const counts = Object.fromEntries(Object.entries(cues).map(([name, frames]) => [name, frames.length]));
      for (const message of type.check(props.data, counts)) issues.push({ path, message });
    }

    scenes.push({
      id,
      type: type.name,
      slot,
      props: settled,
      cues,
      start: use.start,
      end: use.end,
      behind: use.layouts.has("behind"),
      ...(use.layouts.has("inset") ? { inset: true } : {}),
    });
  }

  const openCaptions: { start: number; spokenEnd: number; nextWord: number; text: string; tone: Tone; words?: readonly SpokenWord[]; closes?: boolean }[] = [];
  let covered = -1;
  let coveredBy = -1;
  plan.captions.forEach((caption, i) => {
    const path = `captions[${i}].words`;
    const [first, last] = caption.words;
    if (first > last) {
      issues.push({ path, message: `first word ${first} comes after last word ${last}` });
      return;
    }
    if (word(last, path) === null) return;
    if (first <= covered) {
      issues.push({
        path,
        message: `starts at word ${first}, already shown by captions[${coveredBy}] (up to word ${covered})`,
      });
      return;
    }
    covered = last;
    coveredBy = i;
    const spoken = ctx.words.slice(first, last + 1);
    const firstWord = spoken[0];
    if (!firstWord) return;
    const start = inVideo(Math.max(0, toFrame(firstWord.start) - CAPTION_LEAD_FRAMES), path);
    if (start === null) return;
    const previous = openCaptions.at(-1);
    const text = caption.text ?? captionText(spoken);
    openCaptions.push({
      start: previous ? Math.max(start, previous.start + 1) : start,
      spokenEnd: spoken.at(-1)?.end ?? firstWord.end,
      nextWord: ctx.words[last + 1]?.start ?? Number.POSITIVE_INFINITY,
      text,
      tone: caption.tone,
      ...(plan.captionStyle === "label" ? {} : { words: timedWords(text, spoken, toFrame), closes: /[.!?:]$/u.test(spoken.at(-1)?.text ?? "") || /[.!?:]$/u.test(text) || (ctx.words[last + 1]?.start ?? Infinity) - (spoken.at(-1)?.end ?? 0) > SENTENCE_GAP }),
    });
  });
  const captions: ResolvedCaption[] = openCaptions.map(({ spokenEnd, nextWord, ...caption }, i) => {
    const next = openCaptions[i + 1]?.start ?? frames;
    const last = i + 1 === openCaptions.length;
    const paused = next / fps - spokenEnd >= CAPTION_PAUSE && !last;
    if (last) return { ...caption, end: Math.max(caption.start + 1, Math.min(next, toFrame(Math.min(spokenEnd + CAPTION_LAST, nextWord)))) };
    return { ...caption, end: paused ? Math.max(caption.start + 1, Math.min(next, toFrame(spokenEnd + CAPTION_LINGER))) : next };
  });

  const sfx: ResolvedSfx[] = [];
  plan.sfx.forEach((effect, i) => {
    if (!ctx.sounds.has(effect.sound)) {
      issues.push({ path: `sfx[${i}].sound`, message: `unknown sound "${effect.sound}" (library: ${[...ctx.sounds].join(", ") || "empty"})` });
    }
    const at = time(effect.at, `sfx[${i}].at`);
    if (at !== null) sfx.push({ sound: effect.sound, at, volume: effect.volume, duration: effect.duration ?? null });
  });

  if (plan.music && !ctx.tracks.has(plan.music.track)) {
    issues.push({ path: "music.track", message: `unknown track "${plan.music.track}" (library: ${[...ctx.tracks].join(", ") || "empty"})` });
  }

  const cover = plan.cover === undefined ? null : time(plan.cover, "cover");

  if (issues.length > 0) throw new PlanError("plan", issues);

  return {
    title: plan.title,
    fps,
    frames,
    platforms: [...new Set(plan.platforms)],
    input: plan.input ?? null,
    music: plan.music ?? null,
    shots: plan.punch ? punchIn(shots, captions, fps).map((shot) => ({ ...shot, centred: true })) : shots,
    scenes,
    captions,
    sfx,
    ...(plan.captionStyle === "label" ? {} : { captionStyle: plan.captionStyle }),
    ...(cover === null ? {} : { cover }),
  };
}
