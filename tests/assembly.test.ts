import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { arrange, direct, Manifest, matches, overlaps, placeCallouts, planMotion, pose, projector, sampleMotion, type MotionInput, type MotionSpec, type Pose } from "../kit/scenes/assembly-motion.ts";
import { finishOf, knownMaterial, stageFor } from "../kit/scenes/materials.ts";

const drone = Manifest.parse(JSON.parse(await readFile(new URL("./fixtures/drone/parts.json", import.meta.url), "utf8")));

const STEPS = [
  { parts: ["frame_bottom", "skids"], label: "Frame" },
  { parts: ["arm_*"], label: "Arms" },
  { parts: ["motor_*"], label: "Motors" },
  { parts: ["frame_top", "standoffs", "screws"], label: "Top" },
  { parts: ["battery", "battery_strap"], label: "Battery" },
  { parts: ["gps"], label: "GPS" },
  { parts: ["camera"], label: "Camera" },
  { parts: ["prop_*"], label: "Props" },
];

const FRAME = { width: 1080, height: 1920, center: [540, 806], assembled: [440, 370], exploded: [507, 406] } as const;

function plan(cues: { steps?: number[]; explode?: number | null; assemble?: number | null } = {}): MotionSpec {
  return planMotion({
    manifest: drone,
    steps: STEPS,
    duration: 12,
    cues: { steps: cues.steps ?? [], explode: cues.explode ?? 2, assemble: cues.assemble ?? 8, labels: [] },
    frame: FRAME,
    spin: 0.16,
  });
}

test("glob patterns match part and group names", () => {
  assert.ok(matches("arm_*", "arm_fl"));
  assert.ok(matches("frame_top", "frame_top"));
  assert.ok(!matches("arm_*", "frame_top"));
  assert.ok(!matches("arm", "arm_fl"));
});

test("every group is claimed by a step and exploded groups never overlap", () => {
  const spec = plan();
  assert.equal(spec.groups.length, 21);
  assert.ok(spec.groups.every((group) => group.step >= 0));
  const boxes = spec.groups.map((group) => ({
    center: [0, 1, 2].map((axis) => group.center[axis]! + group.offset[axis]!) as [number, number, number],
    half: group.half,
  }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      assert.ok(!overlaps(boxes[i]!, boxes[j]!, spec.radius * 0.002), `${spec.groups[i]!.name} overlaps ${spec.groups[j]!.name}`);
    }
  }
});

test("explode moves parts out and assemble brings them back", () => {
  const spec = plan();
  const index = spec.groups.findIndex((group) => group.name === "battery");
  const offset = (p: Pose): number => Math.hypot(...(p.offsets[index] as [number, number, number]));
  assert.equal(offset(pose(spec, 1)), 0);
  assert.ok(Math.abs(offset(pose(spec, 5)) - Math.hypot(...spec.groups[index]!.offset)) < 1e-9);
  assert.equal(offset(pose(spec, 11.5)), 0);
  assert.ok(spec.camera.exploded > spec.camera.assembled);
});

test("a step stays hidden until it flies in on its cue", () => {
  const spec = plan({ steps: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5], explode: 7, assemble: 10 });
  const props = spec.groups.findIndex((group) => group.name.startsWith("prop_"));
  assert.equal(pose(spec, 3.8).visible[props], 0);
  assert.equal(pose(spec, 4.0).visible[props], 1);
  assert.ok(Math.hypot(...(pose(spec, 4.0).offsets[props] as [number, number, number])) > 0);
  assert.equal(Math.hypot(...(pose(spec, 4.6).offsets[props] as [number, number, number])), 0);
});

test("an unknown part name is an error", () => {
  assert.throws(
    () =>
      planMotion({
        manifest: drone,
        steps: [{ parts: ["rotor_*"] }],
        duration: 4,
        cues: { steps: [], explode: null, assemble: null, labels: [] },
        frame: FRAME,
        spin: 0,
      }),
    /matches no part/,
  );
});

test("pose runs the same inside the page as in the kit", () => {
  const spec = plan();
  const inPage = new Function(`return (${pose.toString()})`)() as typeof pose;
  for (const t of [0, 2.5, 4, 9, 11.9]) assert.deepEqual(inPage(spec, t), pose(spec, t));
  assert.equal(sampleMotion(spec, 30).length, 360);
});

test("the product fills the frame without leaving its area during the whole orbit", () => {
  const spec = plan();
  for (const [t, half] of [[0, FRAME.assembled], [5, FRAME.exploded], [11.9, FRAME.assembled]] as const) {
    const project = projector(spec, t);
    const now = pose(spec, t);
    let wide = 0;
    let tall = 0;
    spec.groups.forEach((group, k) => {
      const [x, y] = project([0, 1, 2].map((axis) => group.center[axis]! - spec.center[axis]! + now.offsets[k]![axis]!) as unknown as [number, number, number]);
      wide = Math.max(wide, Math.abs(x - FRAME.center[0]));
      tall = Math.max(tall, Math.abs(y - FRAME.center[1]));
    });
    assert.ok(wide <= half[0] && tall <= half[1], `at ${t} s the parts reach ${wide.toFixed(0)}x${tall.toFixed(0)}`);
    assert.ok(wide >= half[0] * 0.5 || tall >= half[1] * 0.5, `at ${t} s the product is too small`);
  }
});

test("callouts stay in the safe area and never overlap each other", () => {
  const spec = plan({ steps: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5], explode: 6, assemble: 10 });
  const safe = [140, 400, 750, 1200] as const;
  const { callouts } = placeCallouts(spec, drone, STEPS.map((step) => [step.label.length * 17 + 36, 53] as const), safe);
  assert.ok(callouts.every((item) => item !== null));
  const items = callouts.filter((item) => item !== null);
  items.forEach((a, i) => {
    assert.ok(a.x >= safe[0] && a.y >= safe[1] && a.x + a.w <= safe[2] && a.y + a.h <= safe[3]);
    assert.ok(STEPS[i]!.parts.some((pattern, k) => k === 0 && matches(pattern, spec.groups[a.lead]!.name)), `${STEPS[i]!.label} points at ${spec.groups[a.lead]!.name}`);
    for (const b of items.slice(i + 1)) {
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    }
  });
});

test("labels leave the product uncovered, and the camera moves back only when there is no room", () => {
  const safe = [140, 400, 750, 1200] as const;
  const input = (manifest: Manifest, steps: MotionInput["steps"], explode: number | null): MotionInput => ({
    manifest,
    steps,
    duration: 12,
    cues: { steps: [], explode, assemble: null, labels: [1] },
    frame: FRAME,
    spin: 0.16,
  });
  const slim = arrange(input(drone, STEPS, 2), STEPS.map((step) => [step.label.length * 17 + 36, 53] as const), safe);
  assert.ok(slim.covered < 0.08, `covered ${slim.covered}`);

  const cube = Manifest.parse({ name: "cube", unit: "m", parts: [{ name: "cube", group: "cube", material: "gloss_white", min: [-1, -1, -1], max: [1, 1, 1] }] });
  const bulky = { ...input(cube, [{ parts: ["cube"], label: "A long label" }], null), frame: { ...FRAME, assembled: [500, 450] as const } };
  const roomy = arrange(bulky, [[560, 53]], safe);
  assert.ok(roomy.covered < 0.1, `covered ${roomy.covered}`);
  assert.ok(roomy.spec.camera.assembled > planMotion(bulky).camera.assembled);
  assert.equal(arrange(bulky, [null], safe).spec.camera.assembled, planMotion(bulky).camera.assembled);
});

test("dark products get the light studio and light products the dark one", () => {
  const block = (material: string) => [{ material, min: [0, 0, 0] as const, max: [1, 1, 1] as const }];
  assert.equal(stageFor(drone.parts), "light");
  assert.equal(stageFor(block("rubber_black")), "light");
  assert.equal(stageFor(block("gloss_white")), "dark");
  assert.equal(stageFor(block("aluminum")), "dark");
});

test("any colour can be a material", () => {
  assert.equal(finishOf("matte:#C96F4A").color, "#C96F4A");
  assert.equal(finishOf("metal:#C96F4A").metalness, 1);
  assert.ok(knownMaterial("gloss:#FFFFFF") && knownMaterial("carbon"));
  assert.ok(!knownMaterial("terracotta") && !knownMaterial("matte:red"));
});

const TORCH = Manifest.parse({
  name: "torch",
  unit: "m",
  parts: [
    { name: "body", group: "body", material: "aluminum", min: [-12, 0, -12], max: [12, 60, 12] },
    { name: "battery", group: "battery", material: "anodized_blue", min: [-9, 5, -9], max: [9, 55, 9] },
    { name: "head", group: "head", material: "aluminum", min: [-16, 60, -16], max: [16, 90, 16] },
    { name: "led", group: "led", material: "gloss_white", min: [-3, 62, -3], max: [3, 66, 3] },
  ],
});
const TORCH_STEPS = [
  { parts: ["body"], label: "Corpo" },
  { parts: ["battery"], label: "Batteria" },
  { parts: ["head"], label: "Testa" },
  { parts: ["led"], label: "LED" },
];
const PICTURE = { width: 1080, height: 1920, center: [540, 950], assembled: [453, 598], exploded: [462, 624], safe: [132, 300, 768, 1236] } as const;

function film(shots?: MotionInput["shots"], cues: Partial<MotionInput["cues"]> = {}): MotionSpec {
  return planMotion({ manifest: TORCH, steps: TORCH_STEPS, duration: 12, cues: { steps: [], explode: 1.5, assemble: 9.5, labels: [2.6, 4, 5.4, 6.8], ...cues }, frame: PICTURE, spin: 0.16, shots });
}

test("a part shot comes close, keeps the part clear and aims the camera at it", () => {
  const spec = film([{ at: 0, frame: "wide" }, { at: 3, frame: "part", parts: ["led"], move: "dolly" }, { at: 5, frame: "top" }, { at: 7, frame: "profile" }, { at: 9, frame: "low", move: "rise" }]);
  const [wide, close, top, profile, low] = spec.shots;
  assert.deepEqual(spec.shots.map((shot) => shot.frame), ["wide", "part", "top", "profile", "low"]);
  assert.ok(close && wide && close.closed < wide.closed * 0.6);
  assert.ok((close?.share ?? 0) >= 0.4, `share ${close?.share}`);
  assert.ok((close?.hidden ?? 1) <= 0.25, `hidden ${close?.hidden}`);
  assert.deepEqual(close?.groups.map((k) => spec.groups[k]?.name), ["led"]);
  assert.ok((top?.elevation ?? 0) > 1 && (low?.elevation ?? 1) < 0.2 && profile?.azimuth !== null);
  const during = pose(spec, 4);
  assert.equal(during.shot, 1);
  assert.equal(during.close, 1);
  const led = spec.groups.findIndex((group) => group.name === "led");
  const at = projector(spec, 4)(spec.groups[led]!.center.map((value, axis) => value - spec.center[axis]! + during.offsets[led]![axis]!) as unknown as [number, number, number]);
  assert.ok(at[0] > 132 && at[0] < 768 && at[1] > 300 && at[1] < 1236, `the part is at ${at[0]}, ${at[1]}`);
  assert.deepEqual(during.labels.map((value) => (value > 0 ? 1 : 0)), [0, 0, 0, 0]);
  assert.throws(() => film([{ at: 0, frame: "part", parts: ["wheel"] }]), /matches no part/);
});

test("a part hidden inside another is shown by taking the cover away for that shot", () => {
  const closed = film([{ at: 0, frame: "wide" }, { at: 10.8, frame: "part", parts: ["battery"] }]);
  const shot = closed.shots[1];
  assert.ok(shot?.clear.map((k) => closed.groups[k]?.name).includes("body"));
  assert.ok(!shot?.clear.some((k) => closed.groups[k]?.name === "battery"));
  assert.ok((shot?.hidden ?? 1) <= 0.25);
  const body = closed.groups.findIndex((group) => group.name === "body");
  assert.equal(pose(closed, 11).visible[body], 0);
  assert.equal(pose(closed, 10).visible[body], 1);
});

test("without shots the kit directs: wide, close views of named parts, wide again, a move in at the end", () => {
  const spec = film();
  const frames = spec.shots.map((shot) => shot.frame);
  assert.equal(frames[0], "wide");
  assert.ok(frames.filter((frame) => frame === "part").length >= 3, frames.join(" "));
  assert.equal(spec.shots.at(-1)?.move, "dolly");
  const times = [...spec.shots.map((shot) => shot.at), spec.duration];
  assert.ok(times.every((time, k) => k === 0 || time - times[k - 1]! <= 3.3), times.join(" "));
  assert.ok(spec.shots.every((shot, k) => k === 0 || shot.at - spec.shots[k - 1]!.at >= 0.5));
  for (const shot of spec.shots.filter((item) => item.frame === "part")) assert.ok(shot.share >= 0.4 && shot.hidden <= 0.25, `${shot.at}: ${shot.share} ${shot.hidden}`);
  assert.deepEqual(direct({ manifest: TORCH, steps: TORCH_STEPS, duration: 9, cues: { steps: [], explode: null, assemble: null, labels: [] }, frame: PICTURE, spin: 0.16 }, TORCH_STEPS.map((step) => ({ label: step.label, arrive: null, labelAt: null }))).map((shot) => shot.frame).sort(), ["low", "profile", "top", "wide"]);
});

test("the same plan always gives the same camera", () => {
  assert.deepEqual(film(), film());
  assert.deepEqual(sampleMotion(film(), 30).slice(100, 104), sampleMotion(film(), 30).slice(100, 104));
});
