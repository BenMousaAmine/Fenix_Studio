import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { PlanError } from "../kit/plan/errors.ts";
import { resolvePlan, type ResolveContext, type ResolvedPlan, type SceneType } from "../kit/plan/resolve.ts";
import { parsePlan, type PlanInput } from "../kit/plan/schema.ts";
import { parseTranscript } from "../kit/plan/transcript.ts";

const words = parseTranscript({
  segments: [
    {
      words: [
        { word: " Tre", start: 0.12, end: 0.5 },
        { word: " abitudini", start: 0.52, end: 1.06 },
        { word: " che", start: 1.06, end: 1.22 },
        { word: " rendono", start: 1.22, end: 1.5 },
        { word: " un", start: 1.5, end: 1.6 },
      ],
    },
    {
      words: [
        { word: " team", start: 1.6, end: 1.84 },
        { word: " tech", start: 1.84, end: 2.1 },
        { word: " davvero", start: 2.1, end: 2.5 },
        { word: " veloce.", start: 2.6, end: 3.1 },
      ],
    },
  ],
});

const card: SceneType = {
  name: "card",
  slots: ["panel"],
  props: z.strictObject({ title: z.string() }),
  cues: { mark: { many: false, required: true }, checks: { many: true, required: false } },
};

const title: SceneType = { name: "title", slots: ["full"], props: z.strictObject({}), cues: {} };

const ctx: ResolveContext = {
  words,
  mediaDuration: 3.2,
  sceneTypes: new Map([
    [card.name, card],
    [title.name, title],
  ]),
  sounds: new Set(["pop", "tick"]),
  tracks: new Set(["brainiac"]),
};

function set(target: unknown, path: string, value: unknown): void {
  const keys = path.split(".");
  const last = keys.pop() ?? "";
  const node = keys.reduce<Record<string, unknown>>((acc, key) => acc[key] as Record<string, unknown>, target as Record<string, unknown>);
  node[last] = value;
}

function basePlan(): PlanInput {
  return {
    version: 1,
    title: "Test",
    input: { video: "plate.mp4", voice: "voice.wav", words: "words.json", face: "face.json" },
    scenes: {
      hook: { use: "card", props: { title: "Tre abitudini" }, cues: { mark: { word: 0 }, checks: [{ word: 1 }, 0.9] } },
      sec: { use: "title" },
    },
    shots: [
      { at: 0, layout: "split", scene: "hook" },
      { at: { word: 2, text: "che", offset: -0.06 }, layout: "speaker", zoom: 1.08 },
      { at: { word: 8, text: "veloce" }, layout: "full", scene: "sec" },
    ],
    captions: [
      { words: [0, 1] },
      { words: [2, 6], tone: "concept" },
      { words: [7, 8], text: "DAVVERO VELOCE" },
    ],
    sfx: [{ sound: "pop", at: { word: 8 } }],
  };
}

function resolve(raw: unknown): ResolvedPlan {
  return resolvePlan(parsePlan(raw), ctx);
}

function problems(raw: unknown): string[] {
  try {
    resolve(raw);
  } catch (error) {
    assert.ok(error instanceof PlanError, String(error));
    return error.issues.map((issue) => `${issue.path}: ${issue.message}`);
  }
  assert.fail("the plan was accepted");
}

function assertProblem(list: readonly string[], expected: string): void {
  assert.ok(list.some((line) => line.includes(expected)), `missing "${expected}" in:\n${list.join("\n")}`);
}

test("resolves a valid plan to frames", () => {
  const plan = resolve(basePlan());
  assert.equal(plan.frames, 126);
  assert.deepEqual(
    plan.shots.map((shot) => [shot.start, shot.end, shot.layout, shot.scene, shot.zoom]),
    [
      [0, 30, "split", "hook", 1],
      [30, 78, "speaker", null, 1.08],
      [78, 126, "full", "sec", 1],
    ],
  );
  assert.deepEqual(plan.scenes, [
    { id: "hook", type: "card", slot: "panel", props: { title: "Tre abitudini" }, cues: { mark: [3], checks: [15, 27] }, start: 0, end: 30, behind: false },
    { id: "sec", type: "title", slot: "full", props: {}, cues: {}, start: 78, end: 126, behind: false },
  ]);
  assert.deepEqual(plan.captions, [
    { start: 1, end: 29, text: "Tre abitudini", tone: "plain" },
    { start: 29, end: 61, text: "che rendono un team tech", tone: "concept" },
    { start: 61, end: 126, text: "DAVVERO VELOCE", tone: "plain" },
  ]);
  assert.deepEqual(plan.sfx, [{ sound: "pop", at: 78, volume: 0.4, duration: null }]);
});

test("rejects wrong shapes with readable paths", () => {
  const raw = basePlan();
  set(raw, "extra", true);
  set(raw, "shots.0.layout", "splt");
  set(raw, "captions.1.tone", "red");
  set(raw, "sfx.0.at", { word: 8, txt: "veloce" });
  set(raw, "shots.2.at", "2.6");
  const list = problems(raw);
  assertProblem(list, '(root): Unrecognized key: "extra"');
  assertProblem(list, "shots[0].layout");
  assertProblem(list, "captions[1].tone");
  assertProblem(list, 'sfx[0].at: Unrecognized key: "txt"');
  assertProblem(list, "shots[2].at: expected seconds (a number) or a word reference");
});

test("catches a word reference that points at the wrong word", () => {
  const raw = basePlan();
  set(raw, "shots.1.at.text", "rendono");
  assertProblem(problems(raw), 'shots[1].at: word 2 is "che", expected "rendono"');
});

test("catches times outside the transcript and the video", () => {
  const raw = basePlan();
  set(raw, "shots.2.at", { word: 20 });
  set(raw, "sfx.0.at", 9);
  set(raw, "sfx.0.sound", "boom");
  set(raw, "music", { track: "nope" });
  const list = problems(raw);
  assertProblem(list, "shots[2].at: word 20 does not exist (the transcript has words 0-8)");
  assertProblem(list, "sfx[0].at: resolves to frame 270 (9.000 s), outside the video (frames 0-125)");
  assertProblem(list, 'sfx[0].sound: unknown sound "boom" (library: pop, tick)');
  assertProblem(list, 'music.track: unknown track "nope" (library: brainiac)');
});

test("checks shot order", () => {
  const raw = basePlan();
  set(raw, "shots.0.at", 0.2);
  set(raw, "shots.2.at", 0.5);
  const list = problems(raw);
  assertProblem(list, "shots[0].at: the first shot must start at 0, it starts at frame 6");
  assertProblem(list, "shots[2].at: starts at frame 15, not after shots[1] (frame 30)");
});

test("checks scenes against shots and scene types", () => {
  const raw = basePlan();
  set(raw, "shots.0.scene", "hok");
  set(raw, "scenes.sec.use", "card");
  set(raw, "scenes.sec.props", { title: "x" });
  set(raw, "scenes.sec.cues", { mark: 2.7 });
  set(raw, "scenes.odd", { use: "nope" });
  const list = problems(raw);
  assertProblem(list, 'shots[0].scene: unknown scene "hok" (defined: hook, sec, odd)');
  assertProblem(list, "scenes.hook: no shot shows this scene");
  assertProblem(list, 'scenes.sec.use: "card" is made for split shots, but it is shown in full shots');
  assertProblem(list, "scenes.odd: no shot shows this scene");
  assertProblem(list, 'scenes.odd.use: unknown scene type "nope" (available: card, title)');
});

test("checks scene props and cues", () => {
  const raw = basePlan();
  set(raw, "scenes.hook.props", { title: 3 });
  set(raw, "scenes.hook.cues", { mark: [0.1, 0.2], zap: 0.3, checks: [{ word: 8 }] });
  const list = problems(raw);
  assertProblem(list, "scenes.hook.props.title: Invalid input: expected string, received number");
  assertProblem(list, "scenes.hook.cues.mark: takes one time, not a list");
  assertProblem(list, "scenes.hook.cues.zap: unknown cue (known: mark, checks)");
  assertProblem(list, "scenes.hook.cues.checks[0]: frame 78 (2.600 s) is outside the scene's screen time (frames 0-29)");

  const missing = basePlan();
  set(missing, "scenes.hook.cues", {});
  assertProblem(problems(missing), 'scenes.hook.cues: missing cue "mark"');
});

test("a caption before a pause leaves a quarter second after its last word", () => {
  const raw = basePlan();
  set(raw, "captions", [{ words: [0, 0] }, { words: [2, 3] }]);
  assert.deepEqual(
    resolve(raw).captions.map((c) => [c.start, c.end]),
    [
      [1, 22],
      [29, 45],
    ],
  );
});

test("a narration needs no footage and cannot be mixed with it", () => {
  const raw = basePlan();
  set(raw, "narration", { audio: "voice/voice.wav", words: "voice/words.json" });
  assertProblem(problems(raw), "narration: only for plans without input: the video already has its voice");
});

test("rejects captions that overlap or run backwards", () => {
  const raw = basePlan();
  set(raw, "captions.1.words", [1, 6]);
  set(raw, "captions.2.words", [8, 7]);
  const list = problems(raw);
  assertProblem(list, "captions[1].words: starts at word 1, already shown by captions[0] (up to word 1)");
  assertProblem(list, "captions[2].words: first word 8 comes after last word 7");
});

test("the error message lists every problem", () => {
  const raw = basePlan();
  set(raw, "shots.1.at.text", "rendono");
  set(raw, "captions.1.words", [1, 6]);
  try {
    resolve(raw);
    assert.fail("the plan was accepted");
  } catch (error) {
    assert.ok(error instanceof PlanError);
    assert.match(error.message, /^plan is invalid \(2 problems\):\n {2}shots\[1\]\.at: .+\n {2}captions\[1\]\.words: .+$/);
  }
});

test("a narration alone gives words, captions and the length", () => {
  const raw = {
    version: 1,
    title: "Voice only",
    hold: 0,
    narration: { audio: "voice/voice.wav", words: "voice/words.json" },
    scenes: { sec: { use: "title" } },
    shots: [{ at: 0, layout: "full", scene: "sec" }],
    captions: [{ words: [0, 0] }, { words: [2, 3] }],
  };
  const plan = resolve(raw);
  assert.equal(plan.frames, Math.round(ctx.mediaDuration * 30));
  assert.equal(plan.input, null);
  assert.equal(plan.captions.length, 2);
  assertProblem(problems({ ...raw, duration: 9 }), "duration: only for plans without a voice: the narration sets the length");
});
