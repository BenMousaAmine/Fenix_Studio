import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { frameShot, panelLimit } from "../kit/compile/camera.ts";
import { placeCaptions } from "../kit/compile/captions.ts";
import { compileProject, placeSfx } from "../kit/compile/project.ts";
import { safeBands } from "../kit/compile/safe.ts";
import type { Sound } from "../kit/library.ts";
import type { FaceBox, FaceStats } from "../kit/media/face.ts";
import type { ResolvedPlan, ResolvedShot } from "../kit/plan/resolve.ts";
import { defineScene, type SceneKind } from "../kit/scenes/types.ts";
import { neutral } from "../kit/theme/neutral.ts";

const face: FaceStats = { top: 422, bottom: 1557, eyes: 984, centerX: 743.5 };

function shot(layout: ResolvedShot["layout"], start: number, end: number, extra: Partial<ResolvedShot> = {}): ResolvedShot {
  return { start, end, layout, scene: layout === "speaker" ? null : "s", zoom: 1, push: 0, ...extra };
}

test("split frames the speaker under the panel", () => {
  assert.deepEqual(frameShot(shot("split", 0, 30), face, neutral, 880), {
    camera: { y: 218.4, scale: 1, toScale: 1, originX: 743.5, originY: 1920 },
    face: { top: 640.4, eyes: 1202.4, bottom: 1775.4 },
    panel: 880,
  });
  const low = frameShot(shot("split", 0, 30), { ...face, eyes: 1300, bottom: 1900 }, neutral, 880);
  assert.equal(low.camera.y, 0);
  assert.equal(low.camera.scale, 1.1171);
  assert.equal(low.face?.eyes, 1227.4);
  assert.deepEqual(frameShot(shot("split", 0, 30), null, neutral, 880).camera, { y: 0, scale: 1, toScale: 1, originX: 540, originY: 1920 });
});

test("the panel may grow only while the eyes stay clear below it", () => {
  assert.equal(panelLimit(face, neutral), 1184);
  assert.equal(panelLimit(null, neutral), neutral.panel.maxHeight);
  const taller = frameShot(shot("split", 0, 30), face, neutral, 1184);
  assert.ok((taller.face?.eyes ?? 0) - 1184 >= 140);
});

test("speaker zooms from the bottom and full hides the face", () => {
  const view = frameShot(shot("speaker", 0, 30, { zoom: 1.08, push: 0.025 }), face, neutral, 880);
  assert.deepEqual(view.camera, { y: 0, scale: 1.08, toScale: 1.105, originX: 743.5, originY: 1920 });
  assert.equal(view.face?.eyes, 909.1);
  assert.equal(view.panel, null);
  assert.equal(frameShot(shot("full", 0, 30), face, neutral, 880).face, null);
});

test("captions sit under the seam or above the head, merge across same-place shots, and keep clear of the face", () => {
  const bands = safeBands(["reels", "tiktok", "shorts"]);
  const shots = [shot("split", 0, 30), shot("split", 30, 40), shot("speaker", 40, 80, { zoom: 1.08 })];
  const views = shots.map((s) => frameShot(s, face, neutral, 880));
  const { clips, warnings } = placeCaptions(
    [
      { start: 1, end: 35, text: "uno", tone: "plain" },
      { start: 35, end: 80, text: "due", tone: "loss" },
    ],
    shots,
    views,
    neutral,
    bands,
  );
  assert.deepEqual(clips, [
    { start: 1, end: 35, text: "uno", tone: "plain", y: 943, center: 540, size: 64 },
    { start: 35, end: 40, text: "due", tone: "loss", y: 943, center: 540, size: 64 },
    { start: 40, end: 80, text: "due", tone: "loss", y: 340, center: 540, size: 64 },
  ]);
  assert.deepEqual(warnings, []);

  const crowded = placeCaptions(
    [{ start: 0, end: 30, text: "tre", tone: "plain" }],
    [shot("speaker", 0, 30)],
    [{ camera: { y: 0, scale: 1, toScale: 1, originX: 540, originY: 1920 }, face: { top: 100, eyes: 500, bottom: 1500 }, panel: null }],
    neutral,
    bands,
  );
  assert.deepEqual(crowded.warnings, ['caption "tre" covers the face in shots[0]']);
});

test("sound effects land their onset on the frame and share lanes", () => {
  const sounds = new Map<string, Sound>([
    ["pop", { file: "pop.wav", onset: 0.01, duration: 0.2, source: "", licence: "" }],
    ["swoosh", { file: "swoosh.wav", onset: 0.1, duration: 1.5, source: "", licence: "" }],
  ]);
  const placed = placeSfx(
    [
      { sound: "swoosh", at: 30, volume: 0.5, duration: null },
      { sound: "pop", at: 0, volume: 0.4, duration: null },
      { sound: "pop", at: 33, volume: 0.4, duration: 0.1 },
      { sound: "pop", at: 300, volume: 0.4, duration: null },
    ],
    sounds,
    30,
    10.05,
  );
  assert.deepEqual(placed, [
    { id: "sfx-00", sound: "pop", start: 0, duration: 0.2, volume: 0.4, lane: 0 },
    { id: "sfx-01", sound: "swoosh", start: 0.9, duration: 1.5, volume: 0.5, lane: 0 },
    { id: "sfx-02", sound: "pop", start: 1.09, duration: 0.1, volume: 0.4, lane: 1 },
    { id: "sfx-03", sound: "pop", start: 9.99, duration: 0.06, volume: 0.4, lane: 0 },
  ]);
});

test("compiles a HyperFrames project", () => {
  const card: SceneKind = defineScene({
    name: "card",
    slots: ["panel"],
    props: z.strictObject({ title: z.string() }),
    cues: { mark: { many: false, required: true } },
    box: () => ({ width: 400, height: 100, textHeight: 100 }),
    render: (props, ctx) => ({
      css: `#${ctx.id}-t{color:red}`,
      html: `<h1 id="${ctx.id}-t">${props.title}</h1>`,
      script: `tl.set("#${ctx.id}-t", { opacity: 1 }, ${ctx.cues["mark"]?.[0]});`,
    }),
  });
  const plan: ResolvedPlan = {
    title: "A & B",
    fps: 30,
    frames: 90,
    platforms: ["reels", "tiktok", "shorts"],
    input: { video: "v.mp4", voice: "v.wav", words: "w.json", face: "f.json" },
    music: null,
    shots: [shot("split", 0, 30, { scene: "hook" }), shot("speaker", 30, 90, { zoom: 1.08, push: 0.02 })],
    scenes: [{ id: "hook", type: "card", slot: "panel", props: { title: "Ciao" }, cues: { mark: [15] }, start: 0, end: 30, behind: false }],
    captions: [{ start: 0, end: 90, text: "<tre>", tone: "concept" }],
    sfx: [],
  };
  const faces: FaceBox[] = [{ t: 0, top: 422, bottom: 1557, left: 448, right: 1039, eyes: 984, mouth: 1262 }];
  const project = compileProject({
    plan,
    faces,
    theme: neutral,
    kinds: new Map([[card.name, card]]),
    sounds: new Map(),
    media: { video: 2.9, voice: 2.95, music: false, hold: true, person: false },
  });
  assert.deepEqual([...project.files.keys()].sort(), [
    "compositions/captions.html",
    "compositions/scene-hook.html",
    "hyperframes.json",
    "index.html",
    "meta.json",
  ]);
  const index = project.files.get("index.html") ?? "";
  assert.match(index, /<title>A &amp; B<\/title>/);
  assert.match(index, /data-composition-id="main" data-start="0" data-duration="3"/);
  assert.match(index, /<img id="plate-hold" class="clip" src="assets\/plate-hold.png" data-start="2.9" data-duration="0.1"/);
  assert.match(index, /<div id="scene-hook-slot" class="slot"><div id="scene-hook" data-composition-id="scene-hook" data-composition-src="compositions\/scene-hook.html" data-start="0" data-duration="1"/);
  assert.match(index, /gsap\.set\("#panel", \{"autoAlpha":1,"clipPath":"inset\(0px 0px 1040px 0px\)"\}\);/);
  assert.match(index, /gsap\.set\("#seam", \{"autoAlpha":1,"y":877\}\);/);
  assert.match(index, /tl\.set\("#panel", \{"autoAlpha":0\}, 1\);/);
  assert.match(index, /tl\.fromTo\("#cam", \{"scale":1\.08\}, \{"scale":1\.1,"duration":2,"ease":"none","immediateRender":false\}, 1\);/);
  assert.doesNotMatch(index, /id="music"/);
  assert.deepEqual(project.layouts, [{ id: "hook", slot: "panel", height: 880, scale: 1.2, around: [], cameras: [] }]);

  const scene = project.files.get("compositions/scene-hook.html") ?? "";
  assert.match(scene, /^<template>/);
  assert.match(scene, /<div id="root" data-composition-id="scene-hook" data-width="1080" data-height="880">/);
  assert.match(scene, /tl\.set\("#scene-hook-t", \{ opacity: 1 \}, 0\.5\);/);
  assert.match(scene, /window\.__timelines\["scene-hook"\] = tl;/);

  const captions = project.files.get("compositions/captions.html") ?? "";
  assert.match(captions, /<div id="cap-0" class="clip cap" data-start="0" data-duration="1" data-track-index="0" style="top:843px;left:0px"><b class="concept">&lt;tre&gt;<\/b><\/div>/);
  assert.match(captions, /<div id="cap-1" class="clip cap" data-start="1" data-duration="2" data-track-index="0" style="top:240px;left:0px">/);
});
