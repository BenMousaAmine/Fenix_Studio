import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { safeBands, type Band } from "./compile/safe.ts";
import { elements } from "./hyperframes.ts";
import { Platform } from "./plan/schema.ts";
import { python, PYTHON } from "./prepare.ts";

const MOST_FRAMES = 36;
const TITLE_KINDS = new Set(["headline", "section-card", "title-3d"]);
const SUBJECT_3D = new Set(["assembly-3d", "exploded-3d", "object-3d", "phone-3d", "stage-3d"]);

const Timeline = z.object({
  duration: z.number(),
  footage: z.boolean().default(true),
  beats: z.array(z.number()).default([]),
  shots: z.array(z.object({ index: z.number(), start: z.number(), end: z.number(), layout: z.string(), scene: z.string().nullable().default(null), kind: z.string().nullable().default(null), around: z.array(z.object({ left: z.number(), top: z.number(), right: z.number(), bottom: z.number() })).default([]), cameras: z.array(z.number()).default([]) })).min(1),
});

type Timeline = z.output<typeof Timeline>;

const Composition = z.object({
  box: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable(),
  height: z.number(),
  width: z.number(),
  empty: z.number(),
  emptySafe: z.number(),
  offset: z.number().nullable(),
  cover: z.number(),
});

const Face = z.object({ share: z.number(), eyes: z.number() });

const Seen = z.object({
  composition: Composition.nullable(),
  texts: z.array(z.object({ size: z.number(), lines: z.number(), hue: z.number().nullable().default(null) }).nullable()),
  face: Face.nullable(),
  hues: z.array(z.number()),
});

export type Seen = z.infer<typeof Seen>;

export interface FrameText {
  readonly selector: string;
  readonly text: string;
  readonly caption: boolean;
  readonly box: readonly [number, number, number, number];
}

export interface Frame {
  readonly shot: number;
  readonly time: number;
  readonly texts: readonly FrameText[];
}

export interface ShotMeasure {
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly layout: string;
  readonly kind: string | null;
  readonly surround: boolean;
  readonly times: readonly number[];
  readonly composition: { readonly height: number; readonly width: number; readonly empty: number; readonly emptySafe: number; readonly offset: number | null; readonly cover: number } | null;
  readonly face: { readonly share: number; readonly eyes: number } | null;
}

export interface TextMeasure {
  readonly shot: number;
  readonly at: number;
  readonly text: string;
  readonly role: "label" | "caption" | "title";
  readonly size: number;
  readonly lines: number;
}

export interface CloseUp {
  readonly at: number;
  readonly share: number;
  readonly hidden: number;
}

export interface Measure {
  readonly version: 1;
  readonly frame: readonly [number, number];
  readonly safe: Band;
  readonly estimated: readonly string[];
  readonly shots: readonly ShotMeasure[];
  readonly texts: readonly TextMeasure[];
  readonly motion: { readonly seconds3d: number; readonly shots3d: number; readonly per15: number | null; readonly still: number; readonly closeups: readonly CloseUp[] };
  readonly colour: { readonly families: readonly string[]; readonly hues: number };
}

const round = (value: number, digits = 3): number => Math.round(value * 10 ** digits) / 10 ** digits;

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function safeArea(platforms: readonly Platform[]): Band {
  const bands = safeBands(platforms);
  return {
    top: Math.min(...bands.map((band) => band.top)),
    bottom: Math.max(...bands.map((band) => band.bottom)),
    left: Math.max(...bands.map((band) => band.left)),
    right: Math.min(...bands.map((band) => band.right)),
  };
}

export function sampleTimes(timeline: Timeline, most = MOST_FRAMES): { shot: number; time: number }[] {
  const each = Math.max(1, Math.min(3, Math.floor(most / timeline.shots.length)));
  const spots = each === 3 ? [0.3, 0.6, 0.9] : each === 2 ? [0.4, 0.85] : [0.7];
  const last = timeline.duration - 0.05;
  return timeline.shots.slice(0, most).flatMap((shot) => spots.map((spot) => ({ shot: shot.index, time: round(Math.min(last, shot.start + (shot.end - shot.start) * spot), 2) })));
}

const hasFootage = (layout: string): boolean => layout !== "full" && layout !== "inset";

export function motionOf(timeline: Timeline, closeups: readonly CloseUp[] = []): Measure["motion"] {
  const shots = timeline.shots.filter((shot) => shot.kind !== null && SUBJECT_3D.has(shot.kind) && !hasFootage(shot.layout));
  const seconds = shots.reduce((sum, shot) => sum + shot.end - shot.start, 0);
  const views = shots.reduce((sum, shot) => {
    const fresh = timeline.shots[timeline.shots.indexOf(shot) - 1]?.scene !== shot.scene || shot.scene === null;
    const cuts = shot.cameras.filter((time) => time > shot.start + 0.05).length;
    return sum + (fresh ? 1 : 0) + cuts;
  }, 0);
  const marks = [0, ...timeline.beats, timeline.duration];
  return {
    seconds3d: round(seconds, 2),
    shots3d: views,
    per15: seconds > 0 ? round((views / seconds) * 15, 2) : null,
    still: round(Math.max(...marks.slice(1).map((mark, i) => mark - (marks[i] ?? 0))), 2),
    closeups,
  };
}

export function summarize(timeline: Timeline, frames: readonly Frame[], seen: readonly Seen[], families: readonly string[], safe: Band, size: readonly [number, number], closeups: readonly CloseUp[] = []): Measure {
  const shots = timeline.shots.map((shot): ShotMeasure => {
    const mine = frames.flatMap((frame, i) => (frame.shot === shot.index ? [{ frame, seen: seen[i] }] : []));
    const compositions = mine.flatMap((item) => (item.seen?.composition ? [item.seen.composition] : []));
    const faces = mine.flatMap((item) => (item.seen?.face ? [item.seen.face] : []));
    const offsets = compositions.flatMap((item) => (item.offset === null ? [] : [item.offset]));
    return {
      index: shot.index,
      start: shot.start,
      end: shot.end,
      layout: shot.layout,
      kind: shot.kind,
      surround: shot.around.length > 0,
      times: mine.map((item) => item.frame.time),
      composition:
        compositions.length > 0
          ? {
              height: round(median(compositions.map((item) => item.height))),
              width: round(median(compositions.map((item) => item.width))),
              empty: round(median(compositions.map((item) => item.empty))),
              emptySafe: round(median(compositions.map((item) => item.emptySafe))),
              offset: offsets.length > 0 ? round(median(offsets)) : null,
              cover: round(median(compositions.map((item) => item.cover))),
            }
          : null,
      face: faces.length > 0 ? { share: round(median(faces.map((item) => item.share))), eyes: round(median(faces.map((item) => item.eyes))) } : null,
    };
  });
  const found = new Map<string, { shot: number; at: number; text: string; caption: boolean; sizes: number[]; lines: number }>();
  frames.forEach((frame, i) => {
    frame.texts.forEach((text, k) => {
      const measured = seen[i]?.texts[k];
      if (!measured) return;
      const key = `${frame.shot}|${text.selector}|${text.text}`;
      const entry = found.get(key) ?? { shot: frame.shot, at: frame.time, text: text.text, caption: text.caption, sizes: [], lines: measured.lines };
      entry.sizes.push(measured.size);
      found.set(key, entry);
    });
  });
  const settled = [...found.values()].map((entry) => ({ ...entry, size: Math.max(...entry.sizes) }));
  const captions = settled.filter((entry) => entry.caption).map((entry) => entry.size);
  const sized = settled.map((entry) => ({ ...entry, size: round(entry.caption ? median(captions) : entry.size, 1) }));
  const texts = sized.map((entry): TextMeasure => {
    const kind = timeline.shots.find((shot) => shot.index === entry.shot)?.kind ?? null;
    const biggest = Math.max(...sized.filter((other) => other.shot === entry.shot && !other.caption).map((other) => other.size));
    const role = entry.caption ? "caption" : kind !== null && TITLE_KINDS.has(kind) && entry.size === biggest ? "title" : "label";
    return { shot: entry.shot, at: entry.at, text: entry.text, role, size: entry.size, lines: entry.lines };
  });
  return {
    version: 1,
    frame: size,
    safe,
    estimated: ["texts.size", "shots.composition"],
    shots,
    texts,
    motion: motionOf(timeline, closeups),
    colour: { families: [...new Set(families)].sort(), hues: new Set(seen.flatMap((item) => item.hues)).size },
  };
}

export function fontFamilies(html: string): string[] {
  const names = [...html.replace(/@font-face\s*\{[^}]*\}/g, "").matchAll(/font(?:-family)?\s*:[^;}]*?["']([^"']+)["']/g)].map((match) => match[1] ?? "");
  return [...new Set(names.filter(Boolean))];
}

const Motion = z.object({ spec: z.object({ shots: z.array(z.object({ at: z.number(), frame: z.string(), share: z.number(), hidden: z.number() })).default([]) }) });

async function closeupsOf(dir: string, timeline: Timeline): Promise<CloseUp[]> {
  const files = (await readdir(path.join(dir, "motion")).catch(() => [])).filter((name) => name.endsWith(".json"));
  const found = await Promise.all(
    files.map(async (name) => {
      const motion = Motion.safeParse(JSON.parse(await readFile(path.join(dir, "motion", name), "utf8")));
      const start = timeline.shots.find((shot) => `scene-${shot.scene}.json` === name)?.start ?? 0;
      return motion.success ? motion.data.spec.shots.filter((shot) => shot.frame === "part").map((shot) => ({ at: round(start + shot.at, 2), share: shot.share, hidden: shot.hidden })) : [];
    }),
  );
  return found.flat().sort((a, b) => a.at - b.at);
}

async function familiesOf(dir: string): Promise<string[]> {
  const files = [path.join(dir, "index.html"), ...(await readdir(path.join(dir, "compositions")).catch(() => [])).filter((name) => name.endsWith(".html")).map((name) => path.join(dir, "compositions", name))];
  const pages = await Promise.all(files.map((file) => readFile(file, "utf8").catch(() => "")));
  return [...new Set(pages.flatMap(fontFamilies))];
}

export async function measure(buildDir: string, outFile?: string): Promise<{ file: string; measure: Measure }> {
  const dir = path.resolve(buildDir);
  const timeline = Timeline.parse(JSON.parse(await readFile(path.join(dir, "timeline.json"), "utf8")));
  const meta = z.object({ platforms: z.array(Platform) }).parse(JSON.parse(await readFile(path.join(dir, "meta.json"), "utf8")));
  const safe = safeArea(meta.platforms);
  const samples = sampleTimes(timeline);
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-measure-"));
  try {
    const shown = await elements(dir, samples.map((sample) => sample.time), path.join(work, "frames"));
    const size: [number, number] = [shown[0]?.width ?? 1080, shown[0]?.height ?? 1920];
    const frames = samples.map((sample, i): Frame & { file: string } => {
      const listed = shown[i]?.elements ?? [];
      const texts = listed
        .filter((element) => element.label && /[\p{L}\p{N}]{2}/u.test(element.label) && (element.kind === "text" || element.selector.startsWith("#captions")))
        .filter((element, k, all) => all.findIndex((other) => other.selector === element.selector && other.label === element.label) === k)
        .map((element): FrameText => ({ selector: element.selector, text: element.label ?? "", caption: element.selector.startsWith("#captions"), box: [element.box[0] * size[0], element.box[1] * size[1], element.box[2] * size[0], element.box[3] * size[1]] }));
      return { shot: sample.shot, time: sample.time, texts, file: shown[i]?.path ?? "" };
    });
    const job = path.join(work, "job.json");
    await writeFile(
      job,
      JSON.stringify({
        safe,
        frames: frames.map((frame) => {
          const shot = timeline.shots.find((item) => item.index === frame.shot);
          const layout = shot?.layout ?? "full";
          return { file: frame.file, texts: frame.texts, composition: layout === "full", face: layout === "speaker", around: shot?.around ?? [] };
        }),
      }),
    );
    const seen = z.array(Seen).parse(JSON.parse(await python(PYTHON.media, "measure.py", [job])));
    const result = summarize(timeline, frames, seen, await familiesOf(dir), safe, size, await closeupsOf(dir, timeline));
    const file = outFile ? path.resolve(outFile) : path.join(path.dirname(dir), "measure.json");
    await writeFile(file, `${JSON.stringify(result, null, 1)}\n`);
    return { file, measure: result };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
