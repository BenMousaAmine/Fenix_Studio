import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolvePlan } from "../kit/plan/resolve.ts";
import { parsePlan } from "../kit/plan/schema.ts";
import { ownScenes } from "../kit/own-scenes.ts";
import type { Manifest } from "../kit/scenes/assembly-motion.ts";
import { sceneKinds } from "../kit/scenes/index.ts";
import { copied, litRig, materialIn } from "../kit/scenes/stage-3d.ts";
import { cloud, directStage, sampleStage, StageError, stagePose, type ActorInput, type MoveInput, type ShotInput, type StageSpec, type V3 } from "../kit/scenes/stage-motion.ts";
import { themeFor } from "../kit/theme/look.ts";
import { neutral } from "../kit/theme/neutral.ts";
import { RIGS } from "../kit/theme/rigs.ts";

const area = { left: 48, top: 300, right: 1032, bottom: 1600 };
const part = (name: string, group: string, min: V3, max: V3): Manifest["parts"][number] => ({ name, group, material: "brass", min: [...min], max: [...max] });
const bell: Manifest = { name: "bell", unit: "m", parts: [part("cup", "cup", [-0.5, 0.2, -0.5], [0.5, 1, 0.5]), part("clapper", "clapper", [-0.05, 0.1, -0.05], [0.05, 0.9, 0.05]), part("seat", "seat", [-0.4, 0.4, -0.4], [0.4, 0.5, 0.4])] };

function actor(name: string, at: V3 = [0, 0, 0], extra: Partial<ActorInput> = {}): ActorInput {
  return { name, manifest: null, box: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }, size: null, at, on: null, rides: null, turn: 0, hidden: false, ...extra };
}

function stage(actors: readonly ActorInput[], moves: readonly MoveInput[], shots: readonly ShotInput[] = [], duration = 10): StageSpec {
  return directStage({ actors, moves, shots, duration, frame: { width: 1080, height: 1920, area: () => area } });
}

const at = (spec: StageSpec, name: string, time: number): ReturnType<typeof stagePose>["nodes"][number] => stagePose(spec, time).nodes[spec.nodes.findIndex((node) => node.name === name)]!;
const near = (a: number, b: number, within = 0.01): void => assert.ok(Math.abs(a - b) <= within, `${a} is not ${b}`);

test("an actor is not there before it arrives, lands where it must and can vanish in one frame", () => {
  const spec = stage([actor("pawn"), actor("chair", [2, 0, 0])], [{ at: 1, actor: ["pawn"], do: "drop" }, { at: 4, actor: ["chair"], do: "vanish" }]);
  assert.equal(at(spec, "pawn", 0.9).shown, false);
  assert.ok(at(spec, "pawn", 1.1).shown && at(spec, "pawn", 1.1).position[1] > 1);
  near(at(spec, "pawn", 2).position[1], 0);
  assert.equal(at(spec, "chair", 3.99).shown, true);
  assert.equal(at(spec, "chair", 4).shown, false);
});

test("things stand on each other and on the parts of a model, at the height they have in that moment", () => {
  const spec = stage([actor("bell", [1, 0, 1], { manifest: bell, box: { min: [-0.5, 0.1, -0.5], max: [0.5, 1, 0.5] }, size: 1.8 }), actor("cube")], [{ at: 1, actor: ["cube"], do: "move", on: "bell/seat", hop: 1, for: 1 }, { at: 5, actor: ["cube"], do: "move", on: "bell", for: 1 }]);
  near(at(spec, "cube", 3).position[1], (0.5 - 0.1) * 2);
  near(at(spec, "cube", 3).position[0], 1);
  assert.ok(at(spec, "cube", 1.5).position[1] > 1.2);
  near(at(spec, "cube", 7).position[1], 1.8);
});

test("a part moves by itself inside its model, a pendulum from its top", () => {
  const spec = stage([actor("bell", [0, 0, 0], { manifest: bell, box: { min: [-0.5, 0.1, -0.5], max: [0.5, 1, 0.5] } })], [{ at: 0, actor: ["bell/clapper"], do: "swing", degrees: 30, speed: 1, for: 8 }]);
  const node = spec.nodes.find((item) => item.name === "bell/clapper")!;
  near(node.pivot[1], 0.9);
  near(at(spec, "bell/clapper", 0.25).turn[2], (30 * Math.PI) / 180, 0.03);
  near(at(spec, "bell", 0.25).turn[2], 0);
});

test("what falls over rests on the floor, and dominoes follow one another", () => {
  const spec = stage([1, 2, 3].map((i) => actor(`tile-${i}`, [i, 0, 0])), [{ at: 1, actor: ["tile-*"], do: "tip", side: "left", for: 0.5, each: 0.5 }]);
  near(at(spec, "tile-1", 3).turn[2], Math.PI / 2);
  near(at(spec, "tile-3", 1.9).turn[2], 0);
  for (const time of [1.1, 1.3, 1.6, 3]) assert.ok(Math.min(...cloud(spec, time, [0]).map((point) => point[1])) > -0.02, `sinks at ${time}`);
});

test("a move that starts before the last one ended goes on from where the actor is", () => {
  const spec = stage([actor("a")], [{ at: 0, actor: ["a"], do: "move", to: [4, 0, 0], for: 2, curve: "linear" }, { at: 1, actor: ["a"], do: "move", to: [0, 0, 0], for: 1, curve: "linear" }, { at: 1, actor: ["a"], do: "turn", degrees: 180, for: 1 }]);
  near(at(spec, "a", 1).position[0], 2);
  near(at(spec, "a", 1.5).position[0], 1);
  near(at(spec, "a", 2.5).turn[1], Math.PI);
});

test("the camera keeps what it looks at inside the free picture, big as asked, and cuts when told", () => {
  const spec = stage([actor("a"), actor("b", [3, 0, 0])], [], [{ at: 0, look: ["all"], fill: 0.86, move: "hold", travel: 0 }, { at: 4, look: ["b"], from: [20, 10], fill: 0.5, move: "hold", travel: 0 }]);
  const project = (time: number, index: number): [number, number][] => {
    const { camera } = stagePose(spec, time);
    const back = [0, 1, 2].map((k) => camera.position[k]! - camera.target[k]!);
    const far = Math.hypot(...back);
    const [bx, by, bz] = back.map((value) => value / far) as [number, number, number];
    const flat = Math.hypot(bx, bz);
    const right = [bz / flat, 0, -bx / flat];
    const up = [by * right[2]! - bz * right[1]!, bz * right[0]! - bx * right[2]!, bx * right[1]! - by * right[0]!];
    const scale = 960 / Math.tan((spec.fov * Math.PI) / 360);
    return cloud(spec, time, [index]).map((point) => {
      const d = [0, 1, 2].map((k) => point[k]! - camera.position[k]!);
      const depth = -(d[0]! * bx + d[1]! * by + d[2]! * bz);
      return [540 + camera.shift[0] + ((d[0]! * right[0]! + d[2]! * right[2]!) / depth) * scale, 960 + camera.shift[1] - ((d[0]! * up[0]! + d[1]! * up[1]! + d[2]! * up[2]!) / depth) * scale];
    });
  };
  for (const index of [0, 1]) for (const [x, y] of project(2, index)) assert.ok(x > area.left && x < area.right && y > area.top && y < area.bottom, `${x} ${y}`);
  const seen = project(6, 1);
  const tall = Math.max(...seen.map((p) => p[1])) - Math.min(...seen.map((p) => p[1]));
  const wide = Math.max(...seen.map((p) => p[0])) - Math.min(...seen.map((p) => p[0]));
  near(Math.max(tall / (area.bottom - area.top), wide / (area.right - area.left)), 0.5, 0.04);
  assert.deepEqual([stagePose(spec, 3.99).shot, stagePose(spec, 4).shot], [0, 1]);
});

test("a wrong name says what there is, and a shot of nobody is refused", () => {
  assert.throws(() => stage([actor("chair")], [{ at: 0, actor: ["sofa"], do: "vanish" }]), (error: unknown) => error instanceof StageError && /on stage: chair/.test(error.message));
  assert.throws(() => stage([actor("chair")], [{ at: 0, actor: ["chair"], do: "vanish" }], [{ at: 1, look: ["chair"], fill: 0.8, move: "hold", travel: 0 }]), /never visible/);
});

test("the same second always gives the same picture, and the browser runs the same code", () => {
  const spec = stage([actor("a"), actor("b", [1, 0, 0])], [{ at: 0.5, actor: ["a", "b"], do: "shake" }, { at: 1, actor: ["a"], do: "spin", for: 3 }, { at: 2, actor: ["b"], do: "grow", scale: 2 }]);
  const again = new Function(`return ${stagePose.toString()}`)() as typeof stagePose;
  for (const time of [0, 0.61, 1.9, 2.2, 7]) assert.deepEqual(again(spec, time), stagePose(spec, time));
  assert.equal(sampleStage(spec, 30).length, 300);
});

test("copies, colours and light come from the look", () => {
  const base = { at: [0, 0, 0] as [number, number, number], turn: 0, hidden: false, shape: "box" as const };
  const ring = copied("chair", { ...base, copies: { count: 4, as: "ring", gap: 2 } });
  assert.deepEqual(ring.map((item) => item.name), ["chair-1", "chair-2", "chair-3", "chair-4"]);
  near(ring[0]!.at[2], 2);
  assert.deepEqual(copied("x", { ...base, copies: { count: 9, as: "scatter", gap: 1 } }), copied("x", { ...base, copies: { count: 9, as: "scatter", gap: 1 } }));
  const warm = themeFor({ preset: "warm" });
  assert.equal(materialIn(warm, "matte:concept"), `matte:${warm.palette.concept}`);
  assert.equal(materialIn(warm, "brass"), "brass");
  assert.ok(litRig(RIGS.base, "night", undefined).environment < RIGS.base.environment * 0.3);
  assert.equal(litRig(RIGS.base, "look", undefined), RIGS.base);
});

const PLAN = { version: 1, title: "s", duration: 6, hold: 0, scenes: { s: { use: "stage-3d", props: { actors: { a: { shape: "box" } }, moves: [{ at: 3, actor: "a", do: "vanish" }], words: [{ at: 2.5, until: 4, text: "ciao" }] } } }, shots: [{ at: 0, layout: "full", scene: "blank" }, { at: 2, layout: "full", scene: "s" }] };

test("moves, shots and words carry their own time on the timeline of the video", () => {
  const raw = { ...PLAN, scenes: { ...PLAN.scenes, blank: { use: "blank" } } };
  const context = { words: [], mediaDuration: 6, sceneTypes: sceneKinds, sounds: new Set<string>(), tracks: new Set<string>() };
  const scene = resolvePlan(parsePlan(raw), context).scenes.find((item) => item.id === "s")!;
  const props = scene.props as { moves: { at: number }[]; words: { at: number; until: number }[] };
  assert.deepEqual([props.moves[0]!.at, props.words[0]!.at, props.words[0]!.until], [1, 0.5, 2]);
  assert.deepEqual(scene.cues["moves"], [90]);
  const early = structuredClone(raw) as typeof raw;
  early.scenes.s.props.moves[0]!.at = 1;
  assert.throws(() => resolvePlan(parsePlan(early), context), /outside the scene's screen time/);
});

test("a scene written for one video is loaded from its folder, and a broken one says why", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-own-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, "scenes"));
  const kit = pathToFileURL(fileURLToPath(new URL("../kit/scene.ts", import.meta.url))).href;
  await writeFile(path.join(dir, "scenes", "wave.ts"), `import { defineScene, z } from "${kit}";\nexport const scene = defineScene({ name: "wave", slots: ["full"], props: z.strictObject({ count: z.number().default(3) }), cues: {}, box: () => ({ width: 1, height: 1, textHeight: 0 }), render: () => ({ css: "", html: "", script: "" }) });\n`);
  await writeFile(path.join(dir, "scenes", "bad.ts"), "export const other = 1;\n");
  const plan = (use: string) => parsePlan({ ...PLAN, scenes: { s: { use } }, shots: [{ at: 0, layout: "full", scene: "s" }] });
  const kinds = await ownScenes(plan("./scenes/wave"), dir);
  assert.equal(kinds.get("./scenes/wave")?.name, "./scenes/wave");
  await assert.rejects(ownScenes(plan("./scenes/bad"), dir), /must export "scene"/);
  await assert.rejects(ownScenes(plan("./scenes/none"), dir), /there is no/);
});

test("the stage guide names every action, shot and place that exists", async () => {
  const guide = await readFile(new URL("../docs/guides/stage-3d.md", import.meta.url), "utf8");
  for (const word of ["drop", "rise", "appear", "vanish", "move", "turn", "tip", "spin", "swing", "shake", "grow", "glow", "push", "pull", "orbit", "follow", "hold", "ring", "row", "grid", "scatter", "ground", "shadow", "night", "low"]) assert.ok(guide.includes(`\`${word}\``) || guide.includes(`"${word}"`), word);
  assert.ok(neutral.name.length > 0);
});

test("a figure with joints takes its poses, its forearm follows the arm, and it walks with its steps", () => {
  const figure: Manifest = {
    name: "figure",
    unit: "m",
    parts: [part("body", "body", [-0.2, 0.5, -0.1], [0.2, 1.4, 0.1]), part("arm", "arm", [0.2, 1.0, -0.05], [0.3, 1.4, 0.05]), part("hand", "hand", [0.2, 0.8, -0.05], [0.3, 1.0, 0.05]), part("leg", "leg", [-0.1, 0, -0.05], [0.1, 0.5, 0.05])],
    joints: { arm: { parent: "body", at: [0.25, 1.4, 0] }, hand: { parent: "arm", at: [0.25, 1.0, 0] }, leg: { parent: "body", at: [0, 0.5, 0] } },
    poses: { reach: { turns: { arm: [-90, 0, 0] }, lift: 0 }, sit: { turns: { leg: [90, 0, 0] }, lift: -0.25 }, step_a: { turns: { leg: [20, 0, 0] }, lift: 0 }, step_b: { turns: { leg: [-20, 0, 0] }, lift: 0 } },
  };
  const box = { min: [-0.3, 0, -0.1] as V3, max: [0.3, 1.4, 0.1] as V3 };
  const spec = stage([actor("me", [0, 0, 0], { manifest: figure, box })], [{ at: 1, actor: ["me"], do: "pose", pose: "reach", for: 0.5 }, { at: 3, actor: ["me"], do: "pose", pose: "sit", for: 0.5 }, { at: 5, actor: ["me"], do: "move", to: [2, 0, 0], step: true, for: 1.2 }]);
  const hand = spec.nodes.findIndex((node) => node.name === "me/hand");
  const tip = (time: number): V3 => cloud(spec, time, [hand]).reduce((low, point) => (point[1] < low[1] ? point : low));
  assert.ok(tip(0.5)[1] < 0.85 && tip(2)[1] > 1.3, `${tip(0.5)[1]} ${tip(2)[1]}`);
  near(at(spec, "me", 4).position[1], -0.25);
  near(at(spec, "me/arm", 4).turn[0], 0);
  const legs = [5.15, 5.43, 5.71].map((time) => at(spec, "me/leg", time).turn[0]);
  assert.ok(Math.max(...legs) > 0.15 && Math.min(...legs) < -0.15, legs.join(" "));
  near(at(spec, "me", 7).position[0], 2);
  near(at(spec, "me/leg", 7).turn[0], 0);
  assert.throws(() => stage([actor("me", [0, 0, 0], { manifest: figure, box })], [{ at: 1, actor: ["me"], do: "pose", pose: "dance" }]), /it has: rest, reach, sit, step_a, step_b/);
});

test("what rides on a turning disc goes round with it, and can step off where it was asked", () => {
  const deck: Manifest = { name: "deck", unit: "m", parts: [part("base", "base", [-2, 0, -2], [2, 0.2, 2]), part("disc", "disc", [-1.5, 0.2, -1.5], [1.5, 0.3, 1.5])] };
  const spec = stage([actor("deck", [0, 0, 0], { manifest: deck, box: { min: [-2, 0, -2], max: [2, 0.3, 2] } }), actor("chair", [1, 0.3, 0], { rides: "deck/disc" })], [{ at: 0, actor: ["deck/disc"], do: "spin", speed: 0.25, for: 2 }, { at: 3, actor: ["chair"], do: "move", to: [0, 0.3, 0], for: 0.5 }]);
  const chair = spec.nodes.findIndex((node) => node.name === "chair");
  const middle = (time: number): V3 => {
    const points = cloud(spec, time, [chair]);
    return [0, 1, 2].map((k) => points.reduce((sum, point) => sum + point[k]!, 0) / points.length) as unknown as V3;
  };
  near(middle(0)[0], 1, 0.02);
  near(middle(1)[0], 0, 0.02);
  near(Math.abs(middle(1)[2]), 1, 0.02);
  near(middle(4)[0], 0, 0.02);
  near(middle(4)[2], 0, 0.02);
  near(Math.min(...cloud(spec, 1, [chair]).map((point) => point[1])), 0.3, 0.02);
});
