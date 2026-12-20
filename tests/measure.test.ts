import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { fontFamilies, median, motionOf, safeArea, sampleTimes, summarize, type Frame, type Seen } from "../kit/measure.ts";
import { python, PYTHON } from "../kit/prepare.ts";
import { assess, judge } from "../kit/review.ts";
import { above, below } from "../kit/standards.ts";

const SAFE = { top: 288, bottom: 1248, left: 120, right: 780 };
const SIZE = [1080, 1920] as const;

const shot = (index: number, start: number, end: number, kind: string | null, scene: string | null = kind, layout = "full") => ({ index, start, end, layout, scene, kind, around: [], cameras: [] as number[] });
const timeline = (shots: ReturnType<typeof shot>[], beats: number[] = []) => ({ duration: shots.at(-1)?.end ?? 0, footage: false, beats, shots });
const composed = (height: number, width: number, empty: number, offset = 0.02) => ({ box: null, height, width, empty, emptySafe: 0, offset, cover: 0.1 });
const seenAt = (composition: Seen["composition"], texts: Seen["texts"] = [], face: Seen["face"] = null, hues: number[] = []): Seen => ({ composition, texts, face, hues });

test("the safe area of all platforms is the part every platform leaves free", () => {
  assert.deepEqual(safeArea(["reels", "tiktok", "shorts"]), SAFE);
});

test("each shot is looked at three times, fewer when the shots are many", () => {
  const few = timeline([shot(0, 0, 2, "title-3d"), shot(1, 2, 12, "assembly-3d")]);
  assert.deepEqual(sampleTimes(few), [{ shot: 0, time: 0.6 }, { shot: 0, time: 1.2 }, { shot: 0, time: 1.8 }, { shot: 1, time: 5 }, { shot: 1, time: 8 }, { shot: 1, time: 11 }]);
  const many = timeline(Array.from({ length: 20 }, (_, i) => shot(i, i, i + 1, "headline")));
  assert.equal(sampleTimes(many).length, 20);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test("views of a 3D subject are counted by scene, titles apart", () => {
  const torch = motionOf(timeline([shot(0, 0, 1.9, "title-3d"), shot(1, 1.9, 12.7, "assembly-3d"), shot(2, 12.7, 15, "headline")], [0.1, 1.9, 3.2, 6.2, 8.6, 10.8, 12.7]));
  assert.deepEqual(torch, { seconds3d: 10.8, shots3d: 1, per15: 1.39, still: 3, closeups: [] });
  const cut = motionOf(timeline([shot(0, 0, 3, "assembly-3d", "whole"), shot(1, 3, 5, "assembly-3d", "close"), shot(2, 5, 6, "assembly-3d", "close"), shot(3, 6, 9, "exploded-3d", "open")]));
  assert.equal(cut.shots3d, 3);
  assert.equal(cut.per15, 5);
  assert.equal(motionOf(timeline([shot(0, 0, 5, "headline")])).per15, null);
});

test("a shot takes the median of its frames, a text its settled size, captions one size", () => {
  const frames: Frame[] = [
    { shot: 0, time: 1, texts: [{ selector: "#l0", text: "Batteria", caption: false, box: [0, 0, 10, 10] }, { selector: "#captions", text: "uno", caption: true, box: [0, 0, 10, 10] }] },
    { shot: 0, time: 2, texts: [{ selector: "#l0", text: "Batteria", caption: false, box: [0, 0, 10, 10] }] },
    { shot: 0, time: 3, texts: [] },
    { shot: 1, time: 4, texts: [{ selector: "#h", text: "Fine", caption: false, box: [0, 0, 10, 10] }, { selector: "#k", text: "nota", caption: false, box: [0, 0, 10, 10] }, { selector: "#captions", text: "due", caption: true, box: [0, 0, 10, 10] }] },
    { shot: 2, time: 6, texts: [{ selector: "#captions", text: "tre", caption: true, box: [0, 0, 10, 10] }] },
  ];
  const seen: Seen[] = [
    seenAt(composed(0.9, 0.5, 0.4), [{ size: 18, lines: 1, hue: 7 }, { size: 62, lines: 1, hue: null }], null, [7]),
    seenAt(composed(0.7, 0.6, 0.3), [{ size: 30, lines: 1, hue: null }]),
    seenAt(composed(0.8, 0.4, 0.2)),
    seenAt(composed(0.2, 0.85, 0.5), [{ size: 100, lines: 2, hue: 7 }, { size: 40, lines: 1, hue: 1 }, { size: 30, lines: 1, hue: null }], null, [7, 1]),
    seenAt(null, [{ size: 64, lines: 1, hue: null }], { share: 0.9, eyes: 0.5 }),
  ];
  const result = summarize(timeline([shot(0, 0, 3.5, "assembly-3d"), shot(1, 3.5, 5, "headline"), shot(2, 5, 7, null, null, "speaker")]), frames, seen, ["Fenix Inter", "Fenix Inter", "Fenix Montserrat"], SAFE, SIZE);
  assert.deepEqual(result.shots[0]?.composition, { height: 0.8, width: 0.5, empty: 0.3, emptySafe: 0, offset: 0.02, cover: 0.1 });
  assert.deepEqual(result.shots[0]?.times, [1, 2, 3]);
  assert.equal(result.shots[2]?.composition, null);
  assert.deepEqual(result.shots[2]?.face, { share: 0.9, eyes: 0.5 });
  assert.deepEqual(
    result.texts.map((text) => [text.text, text.role, text.size]),
    [["Batteria", "label", 30], ["uno", "caption", 62], ["Fine", "title", 100], ["nota", "label", 40], ["due", "caption", 62], ["tre", "caption", 62]],
  );
  assert.deepEqual(result.colour, { families: ["Fenix Inter", "Fenix Montserrat"], hues: 2 });
});

test("only the fonts that are used count, not the ones that are declared", () => {
  const html = '<style>@font-face{font-family:"Fenix Marker";src:url(a.woff2)}@font-face { font-family: "Fenix Mono"; }.a{font:700 30px/1.1 "Fenix Inter";color:red}.b{font-family:"Fenix Montserrat",sans-serif}.c{font:700 30px/1.1 "Fenix Inter"}</style>';
  assert.deepEqual(fontFamilies(html), ["Fenix Inter", "Fenix Montserrat"]);
});

test("a value past its limit warns, and blocks when it is a fifth beyond", () => {
  assert.deepEqual([above(0.25, 0.25), above(0.29, 0.25), above(0.31, 0.25)], [null, "warn", "block"]);
  assert.deepEqual([below(44, 44), below(40, 44), below(30, 44)], [null, "warn", "block"]);
});

function measureOf(shots: { kind: string | null; layout?: string; composition?: ReturnType<typeof composed> | null; face?: { share: number; eyes: number } | null }[], texts: { role: "label" | "caption" | "title"; size: number; at?: number }[] = [], motion: { seconds3d: number; shots3d: number; per15: number | null; still: number; closeups?: { at: number; share: number; hidden: number }[] } = { seconds3d: 0, shots3d: 0, per15: null, still: 2 }, colour = { families: ["Fenix Inter", "Fenix Montserrat"], hues: 2 }) {
  return {
    version: 1 as const,
    frame: SIZE,
    safe: SAFE,
    estimated: [],
    shots: shots.map((item, index) => ({ index, start: index * 2, end: index * 2 + 2, layout: item.layout ?? "full", kind: item.kind, surround: false, times: [index * 2 + 1], composition: item.composition ?? null, face: item.face ?? null })),
    texts: texts.map((text) => ({ shot: 0, at: text.at ?? 1, text: "x", role: text.role, size: text.size, lines: 1 })),
    motion: { closeups: [], ...motion },
    colour,
  };
}

test("the defects of today's videos are found and given to the department that owns them", () => {
  const torch = measureOf(
    [{ kind: "title-3d", composition: composed(0.2, 0.82, 0.63) }, { kind: "assembly-3d", composition: composed(0.93, 0.81, 0.34) }, { kind: "headline", composition: composed(0.19, 0.86, 0.53) }],
    [{ role: "label", size: 30.1, at: 5.14 }, { role: "label", size: 28.7, at: 7 }, { role: "title", size: 60.8, at: 13.4 }],
    { seconds3d: 10.8, shots3d: 1, per15: 1.39, still: 2.3 },
  );
  const issues = judge(torch, [{ severity: "warning", code: "line_unread" }]);
  assert.deepEqual(
    issues.map((issue) => [issue.code, issue.value, issue.owner ?? null, issue.level ?? null, issue.count ?? null]),
    [
      ["empty_band", 63, "cinematographer", "block", 2],
      ["empty_band", 53, "director", "block", 1],
      ["label_small", 29, null, "block", 2],
      ["title_small", 61, null, "block", 1],
      ["text_short", 1, "director", "warn", 1],
      ["few_3d_shots", 1, null, "block", null],
    ],
  );
  const report = assess({ duration: 15, footage: false, beats: [0.2, 2, 4, 6, 8, 10, 12, 14], shots: [{ start: 0, end: 15, layout: "full" }], captions: [] }, [], null, null, torch);
  assert.deepEqual(report.issues.find((issue) => issue.code === "label_small")?.owner, "art-director");
  assert.deepEqual(report.issues.find((issue) => issue.code === "few_3d_shots")?.owner, "cinematographer");
  assert.deepEqual([report.scores.composition, report.scores.typography, report.scores.motion], [60, 60, 80]);
  assert.ok(report.score < 90);
});

test("a talking head that fills the frame is flagged, with the eyes too low", () => {
  const issues = judge(measureOf([{ kind: null, layout: "speaker", face: { share: 0.93, eyes: 0.55 } }, { kind: null, layout: "speaker", face: { share: 0.4, eyes: 0.36 } }]), []);
  assert.deepEqual(issues.map((issue) => [issue.code, issue.value, issue.owner, issue.level, issue.count]), [["face_big", 93, "director", "block", 1], ["eyes_off", 55, "director", "block", 1]]);
});

test("a scene built inside the standards raises no alarm", () => {
  const inside = measureOf(
    [{ kind: "assembly-3d", composition: composed(0.983, 1, 0.212, 0.037) }, { kind: "assembly-3d", composition: composed(1, 1, 0.144, 0.005) }, { kind: "assembly-3d", composition: composed(0.867, 1, 0.217, 0.009) }, { kind: "headline", composition: composed(0.3, 0.84, 0.24, 0.07) }],
    [{ role: "label", size: 46 }, { role: "caption", size: 64 }, { role: "title", size: 100 }],
    { seconds3d: 6, shots3d: 3, per15: 7.5, still: 2 },
  );
  assert.deepEqual(judge(inside, []), []);
  const report = assess({ duration: 8, footage: false, beats: [0.2, 2, 4, 6], shots: [{ start: 0, end: 8, layout: "full" }], captions: [] }, [], null, null, inside);
  assert.deepEqual(report.issues, []);
  assert.equal(report.score, 100);
});

function ppm(width: number, height: number, paint: (x: number, y: number) => readonly [number, number, number]): Buffer {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) pixels.set(paint(x, y), (y * width + x) * 3);
  return Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), pixels]);
}

async function look(t: TestContext, frames: { image: Buffer; texts?: { box: number[]; text: string }[] }[]): Promise<Seen[]> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-measure-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = await Promise.all(
    frames.map(async (frame, i) => {
      const file = path.join(dir, `frame-${i}.ppm`);
      await writeFile(file, frame.image);
      return { file, composition: true, face: false, texts: frame.texts ?? [] };
    }),
  );
  const job = path.join(dir, "job.json");
  await writeFile(job, JSON.stringify({ safe: SAFE, frames: files }));
  return JSON.parse(await python(PYTHON.media, "measure.py", [job])) as Seen[];
}

const near = (actual: number | null | undefined, expected: number, tolerance = 0.012): void => assert.ok(actual !== null && actual !== undefined && Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

test("frames with a known subject give its size, the empty band and the weight", { skip: !existsSync(PYTHON.media) }, async (t) => {
  const dark = [14, 18, 28] as const;
  const subject = [220, 120, 40] as const;
  const big = ppm(1080, 1920, (x, y) => (x >= 200 && x < 880 && y >= 400 && y < 1500 ? subject : dark));
  const small = ppm(1080, 1920, (x, y) => (x >= 300 && x < 600 && y >= 500 && y < 700 ? subject : dark));
  const empty = ppm(1080, 1920, () => dark);
  const [first, second, third] = await look(t, [{ image: big }, { image: small }, { image: empty }]);
  near(first?.composition?.height, (1248 - 400) / 960);
  near(first?.composition?.width, (780 - 200) / 660);
  near(first?.composition?.empty, 420 / 1920);
  near(first?.composition?.offset, 0);
  near(first?.composition?.cover, (680 * 1100) / (1080 * 1920));
  near(second?.composition?.height, 200 / 960);
  near(second?.composition?.empty, 1220 / 1920);
  near(second?.composition?.offset, 0.087);
  assert.equal(third?.composition?.empty, 1);
  assert.deepEqual(first?.hues, []);
});

test("the size of a text comes from the height of its ink", { skip: !existsSync(PYTHON.media) }, async (t) => {
  const pill = [12, 16, 24] as const;
  const white = [248, 250, 252] as const;
  const image = ppm(1080, 1920, (x, y) => {
    if (x >= 240 && x < 440 && y >= 1010 && y < 1040) return white;
    if (x >= 600 && x < 800 && ((y >= 1010 && y < 1040) || (y >= 1060 && y < 1100))) return white;
    return pill;
  });
  const [seen] = await look(t, [{ image, texts: [{ box: [200, 1000, 480, 1050], text: "LED" }, { box: [200, 1000, 480, 1050], text: "Lente" }, { box: [200, 1000, 480, 1050], text: "pagina" }, { box: [560, 1000, 840, 1110], text: "Due righe qui" }, { box: [200, 1200, 480, 1250], text: "vuoto" }] }]);
  assert.deepEqual(seen?.texts, [{ size: 39.9, lines: 1, hue: null }, { size: 39.9, lines: 1, hue: null }, { size: 31.1, lines: 1, hue: null }, { size: 39.9, lines: 2, hue: null }, null]);
  const soft = ppm(1080, 1920, (x, y) => {
    const near = Math.max(0, 1 - Math.hypot((x - 340) / 90, (y - 1025) / 24));
    return pill.map((value, i) => Math.round(value + (white[i]! - value) * near)) as unknown as typeof pill;
  });
  const [blurred] = await look(t, [{ image: soft, texts: [{ box: [200, 1000, 480, 1050], text: "Sfocato" }] }]);
  assert.deepEqual(blurred?.texts, [null]);
});
