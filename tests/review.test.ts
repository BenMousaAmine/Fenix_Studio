import assert from "node:assert/strict";
import { test } from "node:test";
import { assess } from "../kit/review.ts";

const shot = (start: number, end: number, layout = "split") => ({ start, end, layout });

test("a tight edit scores high with no issues", () => {
  const shots = [shot(0, 0.9), ...[0.9, 2.1, 3.3, 4.5, 5.7, 6.9, 8.1].map((start, i) => shot(start, start + 1.2, i % 4 === 2 ? "full" : "split"))];
  const result = assess({ duration: 9.3, shots, captions: [{ start: 0, end: 1, text: "tre abitudini" }] }, [], -14.2, null);
  assert.deepEqual(result.issues, []);
  assert.ok(result.score >= 95);
});

test("a slow opening and a long shot are flagged", () => {
  const result = assess({ duration: 10, shots: [shot(0, 2.5), shot(2.5, 7), shot(7, 10)], captions: [] }, [], -14, null);
  const codes = result.issues.map((issue) => issue.code);
  assert.ok(codes.includes("first_cut_late"));
  assert.ok(codes.includes("shot_too_long"));
  assert.ok(result.scores.hook < 100);
});

test("safe-area errors and loud voice lower their scores", () => {
  const findings = [{ severity: "error", code: "outside_safe_zone" }, { severity: "warning", code: "x" }];
  const result = assess({ duration: 2.4, shots: [shot(0, 1.2), shot(1.2, 2.4)], captions: [] }, findings, -9, null);
  assert.equal(result.scores.safe, 75);
  assert.ok(result.scores.sound < 100);
  assert.equal(result.metrics.warnings, 1);
});

test("a style adds a style score and compares pacing", () => {
  const shots = [shot(0, 1), shot(1, 3), shot(3, 5)];
  const result = assess({ duration: 5, shots, captions: [] }, [], -14, { average: 1.0, firstCut: 1.0, face: 1 });
  assert.ok("style" in result.scores);
  assert.ok(result.issues.some((issue) => issue.code === "style_pacing"));
});

test("a video without footage is judged on what moves, not on cuts or the speaker", () => {
  const shots = [shot(0, 2.4, "full"), shot(2.4, 15, "full")];
  const lively = assess({ duration: 15, footage: false, beats: [0.2, 2.4, 3, 3.7, 4.4, 6, 8, 10.5, 12.5], shots, captions: [] }, [], null, null);
  assert.deepEqual(lively.issues, []);
  assert.ok(!("presence" in lively.scores));
  assert.equal(lively.score, 100);
  const still = assess({ duration: 15, footage: false, beats: [1.8, 2.4], shots, captions: [] }, [], null, null);
  assert.deepEqual(still.issues.map((issue) => issue.code), ["first_beat_late", "still_too_long"]);
});

test("what only a new take can fix is said, not sent back to the director", () => {
  const measure = { shots: [{ index: 0, start: 0, end: 1.2, layout: "speaker", kind: null, surround: false, times: [0.5], composition: null, face: { share: 0.9, eyes: 0.6 } }], texts: [], motion: { seconds3d: 0, shots3d: 0, per15: null, still: 1, closeups: [] }, colour: { families: [], hues: 0 }, version: 1, frame: [1080, 1920], safe: { top: 0, bottom: 1, left: 0, right: 1 }, estimated: [] } as const;
  const level = (tooClose: boolean): string[] => assess({ duration: 2.4, shots: [shot(0, 1.2), shot(1.2, 2.4)], captions: [] }, [], -14, null, measure, tooClose).issues.filter((issue) => issue.area === "composition").map((issue) => `${issue.code} ${issue.level}`);
  assert.deepEqual(level(false), ["face_big block", "eyes_off block"]);
  assert.deepEqual(level(true), ["face_big warn", "eyes_off warn"]);
});
