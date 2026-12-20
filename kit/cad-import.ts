import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type Matrix = readonly number[];

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}

interface Gltf {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: GltfNode[];
  meshes: { primitives: { attributes: { POSITION: number }; material?: number }[] }[];
  accessors: { min?: number[]; max?: number[] }[];
  materials?: { pbrMetallicRoughness?: { baseColorFactor?: number[]; metallicFactor?: number; roughnessFactor?: number } }[];
}

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Matrix, b: Matrix): number[] {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) out[column * 4 + row]! += a[k * 4 + row]! * b[column * 4 + k]!;
  return out;
}

function local(node: GltfNode): Matrix {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y! * y! + z! * z!)) * sx!, 2 * (x! * y! + z! * w!) * sx!, 2 * (x! * z! - y! * w!) * sx!, 0,
    2 * (x! * y! - z! * w!) * sy!, (1 - 2 * (x! * x! + z! * z!)) * sy!, 2 * (y! * z! + x! * w!) * sy!, 0,
    2 * (x! * z! + y! * w!) * sz!, 2 * (y! * z! - x! * w!) * sz!, (1 - 2 * (x! * x! + y! * y!)) * sz!, 0,
    tx!, ty!, tz!, 1,
  ];
}

function hex(color: readonly number[]): string {
  const channel = (value: number): string => Math.round(Math.min(1, Math.max(0, value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055)) * 255).toString(16).padStart(2, "0");
  return `#${channel(color[0] ?? 0.5)}${channel(color[1] ?? 0.5)}${channel(color[2] ?? 0.5)}`;
}

export function materialOf(material: NonNullable<Gltf["materials"]>[number] | undefined): string {
  const pbr = material?.pbrMetallicRoughness;
  const color = hex(pbr?.baseColorFactor ?? [0.5, 0.5, 0.5]);
  if ((pbr?.metallicFactor ?? 1) > 0.5) return `metal:${color}`;
  return `${(pbr?.roughnessFactor ?? 1) < 0.3 ? "gloss" : (pbr?.roughnessFactor ?? 1) < 0.6 ? "satin" : "matte"}:${color}`;
}

export function readGlb(bytes: Buffer): { json: Gltf; rest: Buffer } {
  if (bytes.readUInt32LE(0) !== 0x46546c67) throw new Error("this is not a binary glTF file");
  const length = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.subarray(20, 20 + length).toString("utf8")) as Gltf, rest: bytes.subarray(20 + length) };
}

export function writeGlb(json: Gltf, rest: Buffer): Buffer {
  const text = Buffer.from(JSON.stringify(json), "utf8");
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length + rest.length, 8);
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([header, padded, rest]);
}

export interface ImportedPart {
  readonly name: string;
  readonly group: string;
  readonly material: string;
  readonly min: [number, number, number];
  readonly max: [number, number, number];
}

export function partsOf(json: Gltf): ImportedPart[] {
  const parts: ImportedPart[] = [];
  const used = new Map<string, number>();
  const walk = (index: number, parent: Matrix): void => {
    const node = json.nodes[index]!;
    const world = multiply(parent, local(node));
    if (node.mesh !== undefined) {
      const base = (node.name ?? `part_${parts.length + 1}`).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `part_${parts.length + 1}`;
      const count = (used.get(base) ?? 0) + 1;
      used.set(base, count);
      const name = count === 1 ? base : `${base}_${count}`;
      node.name = name;
      const low: [number, number, number] = [Infinity, Infinity, Infinity];
      const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      const primitives = json.meshes[node.mesh]!.primitives;
      for (const primitive of primitives) {
        const accessor = json.accessors[primitive.attributes.POSITION]!;
        if (!accessor.min || !accessor.max) continue;
        for (let corner = 0; corner < 8; corner++) {
          const point = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? accessor.max![axis]! : accessor.min![axis]!));
          for (let row = 0; row < 3; row++) {
            const value = world[row]! * point[0]! + world[4 + row]! * point[1]! + world[8 + row]! * point[2]! + world[12 + row]!;
            low[row] = Math.min(low[row]!, value);
            high[row] = Math.max(high[row]!, value);
          }
        }
      }
      const round = (value: number): number => Math.round(value * 1e6) / 1e6;
      parts.push({ name, group: name, material: materialOf(json.materials?.[primitives[0]?.material ?? -1]), min: low.map(round) as [number, number, number], max: high.map(round) as [number, number, number] });
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0]!.nodes) walk(root, IDENTITY);
  return parts;
}

export async function importGlb(file: string, outDir: string): Promise<{ parts: number }> {
  const { json, rest } = readGlb(await readFile(file));
  const parts = partsOf(json);
  if (parts.length === 0) throw new Error(`${file} holds no mesh`);
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "model.glb"), writeGlb(json, rest));
  await writeFile(path.join(outDir, "parts.json"), `${JSON.stringify({ name: path.basename(file, path.extname(file)), unit: "m", parts }, null, 1)}\n`);
  return { parts: parts.length };
}
