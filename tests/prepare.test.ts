import { test } from "node:test";
import assert from "node:assert/strict";
import { PlanError } from "../kit/plan/errors.ts";
import { parseTranscript } from "../kit/plan/transcript.ts";
import {
  frameKeeps,
  parseCut,
  proposedCut,
  remapFace,
  remapWords,
  transcriptText,
  type Analysis,
  type AnalysisWord,
} from "../kit/prepare.ts";

const word = (text: string, start: number, end: number, probability = 0.9): AnalysisWord => ({
  word: text,
  start,
  end,
  probability,
});

test("keeps snap to frames and stop at the end of the video", () => {
  const cut = parseCut({ keeps: [[0.62, 5.58], [5.98, 9.7], [22.96, 25.705]] });
  assert.deepEqual(frameKeeps(cut, 25.7, 30), [[19, 167], [179, 291], [689, 771]]);
});

test("keeps that are empty or overlap are refused together", () => {
  const cut = parseCut({ keeps: [[1, 3], [2.5, 4], [9, 9.01], [30, 31]] });
  assert.throws(
    () => frameKeeps(cut, 25.7, 30),
    (error: unknown) =>
      error instanceof PlanError &&
      error.issues.map((issue) => issue.path).join(",") === "keeps[2],keeps[3],keeps[1]" &&
      error.message.includes("starts before the previous keep ends"),
  );
  assert.throws(() => parseCut({ keeps: [] }), PlanError);
});

test("words move to the cut timeline, by their middle, clipped to their keep", () => {
  const words = [
    word("Tre", 0.67, 0.83),
    word("veloce.", 5.4, 5.7),
    word("respiro", 5.7, 5.9),
    word("meglio", 6.03, 6.31),
    word("se", 13.46, 13.65),
  ];
  const segments = remapWords(words, [[19, 167], [179, 291], [325, 404]], 30);
  assert.deepEqual(
    segments.map((segment) => segment.map((w) => [w.word, w.start, w.end])),
    [
      [["Tre", 0.037, 0.197], ["veloce.", 4.767, 4.933]],
      [["meglio", 4.997, 5.277]],
      [],
    ],
  );
});

test("face samples follow the cut", () => {
  const face = remapFace(
    { fps: 5, w: 1080, h: 1920, samples: [[0.4, null], [0.8, 400, 1500, 300, 900, 900, 1200], [6.2, 410, 1510, 300, 900, 910, 1210], [9.8, null]] },
    [[19, 167], [179, 291]],
    30,
  );
  assert.deepEqual(face.samples, [[0.167, 400, 1500, 300, 900, 900, 1200], [5.167, 410, 1510, 300, 900, 910, 1210]]);
});

test("the transcript numbers every word and marks the uncertain ones", () => {
  const segments = remapWords(
    [
      word("Tre", 0.1, 0.4, 0.3),
      word("abitudini.", 0.4, 0.9),
      word("2.", 1, 1.2),
      word("ogni", 1.2, 1.4),
      word("problema", 1.4, 1.9),
    ],
    [[0, 60]],
    30,
  );
  assert.equal(
    transcriptText(segments, 60, 30),
    "# 5 words, 2.00 s (60 frames at 30 fps). index:word@start in seconds, ~ marks an uncertain word, [t] is when the line's last word ends.\n" +
      "0:~Tre@0.10 1:abitudini.@0.40 [0.90]\n" +
      "2:2.@1.00 3:ogni@1.20 4:problema@1.40 [1.90]\n",
  );
  const words = parseTranscript({ segments: segments.map((words) => ({ words })) });
  assert.deepEqual(words.map((w) => w.text), ["Tre", "abitudini.", "2.", "ogni", "problema"]);
});

test("the proposed cut lists what was dropped and why", () => {
  const analysis: Analysis = {
    duration: 25.7,
    language: "it",
    chunks: [
      { start: 0.72, end: 5.46, text: "Tre abitudini", status: "keep" },
      { start: 10.92, end: 14.06, text: "ogni problema se tutti", status: "trimmed", cut: 13.46, dropped: "se tutti" },
      { start: 21.5, end: 21.9, text: "Grazie.", status: "noise" },
      { start: 21.95, end: 21.99, text: "", status: "short" },
    ],
    keeps: [[0.62, 5.58], [10.82, 13.46]],
    words: [],
  };
  assert.deepEqual(proposedCut(analysis), {
    keeps: [[0.62, 5.58], [10.82, 13.46]],
    dropped: [
      { start: 13.46, end: 14.06, reason: "restart", text: "se tutti" },
      { start: 21.5, end: 21.9, reason: "noise", text: "Grazie." },
    ],
  });
});
