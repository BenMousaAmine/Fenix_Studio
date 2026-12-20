import { readFile } from "node:fs/promises";
import path from "node:path";
import { importGlb } from "./cad-import.ts";
import { python, PYTHON } from "./prepare.ts";
import { Manifest } from "./scenes/assembly-motion.ts";
import { knownMaterial, MATERIALS } from "./scenes/materials.ts";

export const GATE = { triangles: 400_000, eased: 0.25, materials: 3, surfaces: 1 } as const;

export interface Gate {
  readonly triangles: number;
  readonly eased: number;
  readonly materials: number;
  readonly surfaces: number;
  readonly clashing: readonly (readonly [string, string, number])[];
  readonly floating: readonly string[];
}

export interface CadResult {
  readonly dir: string;
  readonly parts: number;
  readonly groups: number;
  readonly unknownMaterials: readonly string[];
  readonly gate: Gate;
  readonly problems: readonly string[];
  readonly advice: readonly string[];
}

export function judgeModel(gate: Gate): { problems: string[]; advice: string[] } {
  const problems = [
    ...gate.clashing.map(([a, b, share]) => `"${a}" and "${b}" run through each other (${Math.round(share * 100)}% of the smaller one): make room for one inside the other or move them apart`),
    ...gate.floating.map((name) => `"${name}" touches nothing: let it rest on or fit into another part`),
    ...(gate.triangles > GATE.triangles ? [`the model has ${gate.triangles} triangles, over the ${GATE.triangles} allowed: use fewer or simpler details`] : []),
  ];
  const advice = [
    ...(gate.eased < GATE.eased ? [`only ${Math.round(gate.eased * 100)}% of the edges are rounded or chamfered (at least ${Math.round(GATE.eased * 100)}%): real objects have eased edges`] : []),
    ...(gate.materials < GATE.materials ? [`${gate.materials} materials (at least ${GATE.materials}): different parts are made of different things`] : []),
    ...(gate.surfaces < GATE.surfaces ? ["no part has a surface detail: give at least one a surface (print, traces, weave, knurling)"] : []),
  ];
  return { problems, advice };
}

export async function cad(script: string, outDir: string, params = "{}"): Promise<CadResult> {
  const dir = path.resolve(outDir);
  if (/\.glb$/i.test(script)) await importGlb(path.resolve(script), dir);
  const colors = JSON.stringify(Object.fromEntries(Object.entries(MATERIALS).map(([name, finish]) => [name, finish.color])));
  if (!/\.glb$/i.test(script)) await python(PYTHON.cad, "cad.py", [path.resolve(script), "--out", dir, "--params", params, "--colors", colors]);
  const manifest = Manifest.parse(JSON.parse(await readFile(path.join(dir, "parts.json"), "utf8")));
  const unknown = [...new Set(manifest.parts.map((part) => part.material))].filter((name) => !knownMaterial(name));
  const gate: Gate = manifest.gate ?? { triangles: 0, eased: 0, materials: 0, surfaces: 0, clashing: [], floating: [] };
  return { dir, parts: manifest.parts.length, groups: new Set(manifest.parts.map((part) => part.group)).size, unknownMaterials: unknown, gate, ...judgeModel(gate) };
}
