import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { materialOf, partsOf, readGlb, writeGlb } from "../kit/cad-import.ts";
import { cad, GATE, judgeModel, type Gate } from "../kit/cad.ts";
import { PYTHON } from "../kit/prepare.ts";
import { Manifest } from "../kit/scenes/assembly-motion.ts";

const fine: Gate = { triangles: 20_000, eased: 0.4, materials: 4, surfaces: 2, clashing: [], floating: [] };

test("a model with parts through each other or in the air does not pass", () => {
  assert.deepEqual(judgeModel(fine), { problems: [], advice: [] });
  const broken = judgeModel({ ...fine, clashing: [["battery", "body", 0.4]], floating: ["lens"], triangles: GATE.triangles + 1 });
  assert.equal(broken.problems.length, 3);
  assert.match(broken.problems[0] ?? "", /"battery" and "body" run through each other \(40%/);
  assert.match(broken.problems[1] ?? "", /"lens" touches nothing/);
});

test("a toy-like model is told what to improve", () => {
  const toy = judgeModel({ ...fine, eased: 0.05, materials: 1, surfaces: 0 });
  assert.deepEqual(toy.problems, []);
  assert.equal(toy.advice.length, 3);
});

async function model(t: TestContext, body: string): Promise<{ dir: string; script: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-cad-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const script = path.join(dir, "thing.py");
  await writeFile(script, `from build123d import Box, Cylinder, Pos\nfrom lib import ON_FLOOR, eased, fitted, knurled, pin_header, rounded_box\n\nNAME = "thing"\n\n\ndef parts(params):\n${body}\n`);
  return { dir: path.join(dir, "thing"), script };
}

test("the kit measures a real model: eased edges, materials, surfaces, clashes, floating parts", { skip: !existsSync(PYTHON.cad) }, async (t) => {
  const good = await model(
    t,
    `    board = rounded_box(40, 20, 1.6, 2)\n    strip, pins = pin_header(4)\n    return [\n        {"name": "board", "shape": fitted(board, Pos(0, 6, -2.5) * pins), "material": "pcb_green", "surface": {"kind": "pcb", "text": "TEST"}},\n        {"name": "strip", "shape": Pos(0, 6, -2.5) * strip, "material": "plastic_black", "group": "header"},\n        {"name": "pins", "shape": Pos(0, 6, -2.5) * pins, "material": "brass", "group": "header"},\n        {"name": "grip", "shape": Pos(-12, -4, 1.6) * knurled(3, 6, 12), "material": "aluminum", "surface": {"kind": "knurl", "wrap": True}},\n    ]`,
  );
  const result = await cad(good.script, good.dir);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.advice, []);
  assert.equal(result.gate.materials, 4);
  assert.equal(result.gate.surfaces, 2);
  assert.ok(result.gate.eased >= GATE.eased, `eased ${result.gate.eased}`);
  const manifest = Manifest.parse(JSON.parse(await readFile(path.join(good.dir, "parts.json"), "utf8")));
  const board = manifest.parts.find((part) => part.name === "board");
  assert.deepEqual(board?.texture, { file: "textures/board.png", axis: 1, wrap: false, kind: "pcb" });
  assert.deepEqual(manifest.parts.find((part) => part.name === "grip")?.texture?.wrap, true);
  assert.ok((await stat(path.join(good.dir, "textures", "board.png"))).size > 5000);

  const bad = await model(
    t,
    `    return [\n        {"name": "body", "shape": Box(20, 20, 20, align=ON_FLOOR), "material": "aluminum"},\n        {"name": "battery", "shape": Pos(0, 0, 5) * Cylinder(5, 10, align=ON_FLOOR), "material": "aluminum"},\n        {"name": "lens", "shape": Pos(0, 0, 40) * Cylinder(5, 2, align=ON_FLOOR), "material": "aluminum"},\n    ]`,
  );
  const failed = await cad(bad.script, bad.dir);
  assert.deepEqual(failed.gate.clashing.map(([a, b]) => [a, b]), [["body", "battery"]]);
  assert.deepEqual(failed.gate.floating, ["lens"]);
  assert.equal(failed.gate.eased, 0);
  assert.equal(failed.problems.length, 2);
  assert.equal(failed.advice.length, 3);
});

test("a glTF file is split into named parts with catalog-like materials and bounds", async () => {
  const drone = await readFile(new URL("./fixtures/drone/model.glb", import.meta.url));
  const { json, rest } = readGlb(drone);
  const parts = partsOf(json);
  const known = Manifest.parse(JSON.parse(await readFile(new URL("./fixtures/drone/parts.json", import.meta.url), "utf8")));
  assert.equal(parts.length, known.parts.length);
  const battery = parts.find((part) => part.name === "battery");
  const expected = known.parts.find((part) => part.name === "battery");
  assert.ok(battery && expected);
  for (const axis of [0, 1, 2]) {
    assert.ok(Math.abs(battery.min[axis]! - expected.min[axis]!) < 0.001 && Math.abs(battery.max[axis]! - expected.max[axis]!) < 0.001, `axis ${axis}: ${battery.min} ${expected.min}`);
  }
  assert.equal(new Set(parts.map((part) => part.name)).size, parts.length);
  assert.deepEqual(partsOf(readGlb(writeGlb(json, rest)).json).map((part) => part.name), parts.map((part) => part.name));
  assert.equal(materialOf({ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], metallicFactor: 1 } }), "metal:#ff0000");
  assert.equal(materialOf({ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.2 } }), "gloss:#ffffff");
});

test("the built-in drone passes its own checks and keeps the names old plans use", async () => {
  const drone = Manifest.parse(JSON.parse(await readFile(new URL("../kit/assets/models/drone/parts.json", import.meta.url), "utf8")));
  assert.ok(drone.gate);
  assert.deepEqual(judgeModel(drone.gate), { problems: [], advice: [] });
  const groups = new Set(drone.parts.map((part) => part.group));
  for (const name of ["frame_bottom", "skids", "frame_top", "standoffs", "screws", "arm_fl", "motor_rr", "prop_fl", "battery", "battery_strap", "gps", "camera"]) assert.ok(groups.has(name), name);
  for (const part of drone.parts.filter((item) => item.texture)) assert.ok((await stat(new URL(`../kit/assets/models/drone/${part.texture?.file}`, import.meta.url))).size > 1000, part.name);
});
