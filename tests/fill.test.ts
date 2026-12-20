import assert from "node:assert/strict";
import { test } from "node:test";
import { fullTop, layoutFull } from "../kit/compile/project.ts";
import { fit, inset, pictureArea, safeBands, textArea } from "../kit/compile/safe.ts";
import { standardFindings } from "../kit/review.ts";
import { chooseTilt, type V3 } from "../kit/scenes/assembly-motion.ts";
import { headline } from "../kit/scenes/headline.ts";
import { fitWide } from "../kit/scenes/kit.ts";
import { neutral } from "../kit/theme/neutral.ts";

const bands = inset(safeBands(["reels", "tiktok", "shorts"]), neutral.safeMargin);

test("the subject gets most of the frame, the text stays where no platform covers it", () => {
  assert.deepEqual(pictureArea(300), { left: 48, top: 300, right: 1032, bottom: 1600 });
  assert.deepEqual(textArea(bands, 300), { left: 132, top: 300, right: 768, bottom: 1236 });
  assert.equal(fullTop(bands, neutral, false), 300);
  assert.equal(fullTop(bands, neutral, true), 409);
});

test("a small text block sits high enough to leave no empty top, a tall one stays centred", () => {
  const small = layoutFull({ width: 636, height: 200, textHeight: 200 }, bands, neutral, false);
  assert.equal(small?.placement.y, 432);
  const tall = layoutFull({ width: 636, height: 760, textHeight: 760 }, bands, neutral, false);
  assert.ok(tall && tall.placement.y < 432);
  const free = fit({ width: 636, height: 200, textHeight: 200 }, bands, { top: 300, bottom: 1880 }, 0.8, 1);
  assert.ok(free && free.y > 432);
});

test("a short headline grows line by line until it fills the width", () => {
  const short = headline.box(headline.props.parse({ states: ["Nasce\nblu."] }), "full", neutral);
  const long = headline.box(headline.props.parse({ states: ["Tanti pezzi,\nun solo fascio\ndi luce"] }), "full", neutral);
  assert.equal(short.width, 636);
  assert.ok(short.height >= 2 * 150, `two lines of ${short.height / 2} px`);
  assert.ok(long.height > short.height * 0.7);
  assert.equal(fitWide("BLU.", 636, 200, 0.72), 200);
  assert.equal(fitWide("UN SOLO FASCIO", 636, 200, 0.72), Math.floor(636 / (12.65 * 0.72)));
});

function box(width: number, height: number, depth: number): V3[] {
  return [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k): V3 => [(i * width) / 2, (j * height) / 2, (k * depth) / 2])));
}

test("the camera rises on a flat subject until it fills the height, and stays low on a tall one", () => {
  const turn = Array.from({ length: 25 }, (_, i) => 0.65 + (0.16 * 10 * i) / 24);
  const area: readonly [number, number] = [453, 548];
  assert.equal(chooseTilt(box(40, 160, 40), turn, 1920, area), 0.4);
  assert.ok(chooseTilt(box(400, 60, 400), turn, 1920, area) >= 0.7);
});

const measured = (texts: { role: "label" | "caption" | "title"; size: number; text: string }[], composition: { height: number; width: number } | null) => ({
  version: 1 as const,
  frame: [1080, 1920] as const,
  safe: { top: 288, bottom: 1248, left: 120, right: 780 },
  estimated: [],
  shots: [{ index: 0, start: 0, end: 4, layout: "full", kind: "assembly-3d", surround: false, times: [2], composition: composition && { ...composition, empty: 0.2, emptySafe: 0, offset: 0.01, cover: 0.2 }, face: null }],
  texts: texts.map((text) => ({ shot: 0, at: 2, lines: 1, ...text })),
  motion: { seconds3d: 4, shots3d: 1, per15: 3.75, still: 2, closeups: [] },
  colour: { families: [], hues: 0 },
});

test("a text under the minimum and a subject under the threshold fail the check, by name", () => {
  const found = standardFindings(measured([{ role: "label", size: 30, text: "Batteria" }, { role: "label", size: 30, text: "Batteria" }, { role: "label", size: 41, text: "Corpo" }, { role: "title", size: 90, text: "Fine" }, { role: "caption", size: 64, text: "ok" }], { height: 0.3, width: 0.5 }));
  assert.deepEqual(
    found.map((finding) => [finding.severity, finding.code, finding.where]),
    [["error", "label_small", "shot 1"], ["error", "subject_small", "shot 1 (assembly-3d)"]],
  );
  assert.match(found[0]?.message ?? "", /"Batteria" is about 30 px on screen, under the 44 px a label needs/);
  assert.deepEqual(standardFindings(measured([{ role: "label", size: 44, text: "Batteria" }, { role: "title", size: 96, text: "Fine" }], { height: 0.3, width: 0.85 })), []);
  assert.deepEqual(standardFindings(measured([{ role: "title", size: 80, text: "Fine" }], { height: 0.5, width: 0.7 })).map((finding) => finding.severity), ["warning", "warning"]);
});
