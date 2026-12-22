import type { Manifest } from "./assembly-motion.ts";

export type V3 = readonly [number, number, number];

export type Curve = "smooth" | "out" | "in" | "gravity" | "pop" | "linear";

export interface Segment {
  readonly at: number;
  readonly length: number;
  readonly kind: "to" | "spin" | "swing" | "shake";
  readonly curve: Curve;
  readonly from: V3;
  readonly to: V3;
  readonly hop: number;
  readonly period: number;
}

export interface StageNode {
  readonly name: string;
  readonly actor: string;
  readonly part: string | null;
  readonly parent: number;
  readonly pivot: V3;
  readonly min: V3;
  readonly max: V3;
  readonly rest: { readonly position: V3; readonly turn: V3; readonly scale: number; readonly shown: boolean };
  readonly grounded: boolean;
  readonly position: readonly Segment[];
  readonly turn: readonly Segment[];
  readonly scale: readonly Segment[];
  readonly glow: readonly Segment[];
  readonly lift: readonly Segment[];
  readonly shown: readonly { readonly at: number; readonly shown: boolean }[];
}

export interface StageShot {
  readonly at: number;
  readonly until: number;
  readonly travel: number;
  readonly target: readonly [V3, V3];
  readonly azimuth: readonly [number, number];
  readonly elevation: readonly [number, number];
  readonly distance: readonly [number, number];
  readonly shift: readonly [number, number];
}

export interface StageSpec {
  readonly duration: number;
  readonly frame: readonly [number, number];
  readonly fov: number;
  readonly radius: number;
  readonly nodes: readonly StageNode[];
  readonly shots: readonly StageShot[];
}

export interface NodePose {
  readonly position: V3;
  readonly turn: V3;
  readonly scale: number;
  readonly glow: number;
  readonly shown: boolean;
}

export interface StagePose {
  readonly nodes: readonly NodePose[];
  readonly shot: number;
  readonly camera: { readonly position: V3; readonly target: V3; readonly shift: readonly [number, number] };
}

export function stagePose(spec: StageSpec, time: number): StagePose {
  const TAU = Math.PI * 2;
  const clamp = (value: number): number => Math.min(1, Math.max(0, value));
  const shaped = (x: number, curve: string): number => {
    if (curve === "linear") return x;
    if (curve === "out") return 1 - Math.pow(1 - x, 3);
    if (curve === "in") return x * x * x;
    if (curve === "pop") return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
    if (curve === "gravity") {
      if (x < 0.62) return (x / 0.62) * (x / 0.62);
      if (x < 0.86) return 1 - 0.075 * (1 - Math.pow((x - 0.74) / 0.12, 2));
      return 1 - 0.015 * (1 - Math.pow((x - 0.93) / 0.07, 2));
    }
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const channel = (segments: readonly Segment[], rest: V3): V3 => {
    let current: Segment | null = null;
    for (const segment of segments) if (segment.at <= time) current = segment;
    if (!current) return rest;
    const { from, to } = current;
    const passed = time - current.at;
    const x = current.length > 0 ? clamp(passed / current.length) : 1;
    if (current.kind === "spin") {
      const turned = Math.min(passed, current.length);
      return [from[0] + to[0] * turned, from[1] + to[1] * turned, from[2] + to[2] * turned];
    }
    if (current.kind === "swing" || current.kind === "shake") {
      const fade = current.kind === "swing" ? 1 - 0.75 * x : 1 - x;
      const wave = x >= 1 ? 0 : Math.sin((passed / current.period) * TAU) * fade;
      const second = current.kind === "shake" && x < 1 ? Math.sin((passed / current.period) * TAU * 1.37 + 1.1) * fade : wave;
      return [from[0] + to[0] * wave, from[1] + to[1] * wave, from[2] + to[2] * second];
    }
    const e = shaped(x, current.curve);
    const arc = current.hop * 4 * x * (1 - x);
    return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + arc, from[2] + (to[2] - from[2]) * e];
  };
  const nodes = spec.nodes.map((node): NodePose => {
    const position = channel(node.position, node.rest.position);
    const turn = channel(node.turn, node.rest.turn);
    const scale = channel(node.scale, [node.rest.scale, 0, 0])[0];
    const glow = channel(node.glow, [0, 0, 0])[0];
    const raised = channel(node.lift, [0, 0, 0])[0];
    let shown = node.rest.shown;
    for (const change of node.shown) if (change.at <= time + 1e-6) shown = change.shown;
    const over = (angle: number, half: number): number => Math.abs(Math.sin(angle)) * half + Math.max(0, -Math.cos(angle)) * (node.max[1] - node.min[1]);
    const lift = node.grounded ? scale * Math.max(over(turn[2], (node.max[0] - node.min[0]) / 2), over(turn[0], (node.max[2] - node.min[2]) / 2)) : 0;
    return { position: [position[0], position[1] + lift + raised, position[2]], turn, scale: Math.max(1e-4, scale), glow, shown: shown && scale > 1e-3 };
  });
  const view = (shot: StageShot, at: number): { position: V3; target: V3 } => {
    const x = clamp((at - shot.at) / Math.max(1e-6, shot.until - shot.at));
    const e = x * x * (3 - 2 * x) * 0.35 + x * 0.65;
    const mix = (pair: readonly [number, number]): number => pair[0] + (pair[1] - pair[0]) * e;
    const [a, b] = shot.target;
    const target: V3 = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    const [azimuth, elevation, distance] = [mix(shot.azimuth), mix(shot.elevation), mix(shot.distance)];
    const flat = Math.cos(elevation) * distance;
    return { target, position: [target[0] + Math.sin(azimuth) * flat, Math.max(0.02 * spec.radius, target[1] + Math.sin(elevation) * distance), target[2] + Math.cos(azimuth) * flat] };
  };
  let index = 0;
  spec.shots.forEach((shot, i) => {
    if (shot.at <= time + 1e-6) index = i;
  });
  const shot = spec.shots[index]!;
  let camera: StagePose["camera"] = { ...view(shot, time), shift: shot.shift };
  const before = spec.shots[index - 1];
  if (before && shot.travel > 0 && time < shot.at + shot.travel) {
    const e = shaped(clamp((time - shot.at) / shot.travel), "smooth");
    const old = view(before, before.until);
    const mix = (from: V3, to: V3): V3 => [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, from[2] + (to[2] - from[2]) * e];
    camera = { position: mix(old.position, camera.position), target: mix(old.target, camera.target), shift: [before.shift[0] + (shot.shift[0] - before.shift[0]) * e, before.shift[1] + (shot.shift[1] - before.shift[1]) * e] };
  }
  return { nodes, shot: index, camera };
}

export interface ActorInput {
  readonly name: string;
  readonly manifest: Manifest | null;
  readonly box: { readonly min: V3; readonly max: V3 };
  readonly size: number | null;
  readonly at: V3;
  readonly on: string | null;
  readonly rides: string | null;
  readonly turn: number;
  readonly hidden: boolean;
}

export interface MoveInput {
  readonly at: number;
  readonly actor: readonly string[];
  readonly do: "appear" | "vanish" | "drop" | "rise" | "move" | "turn" | "tip" | "spin" | "swing" | "shake" | "grow" | "glow" | "pose";
  readonly pose?: string | undefined;
  readonly step?: boolean | undefined;
  readonly to?: V3 | undefined;
  readonly by?: V3 | undefined;
  readonly on?: string | undefined;
  readonly face?: string | undefined;
  readonly degrees?: number | undefined;
  readonly side?: "left" | "right" | "front" | "back" | undefined;
  readonly axis?: "x" | "y" | "z" | undefined;
  readonly speed?: number | undefined;
  readonly scale?: number | undefined;
  readonly strength?: number | undefined;
  readonly hop?: number | undefined;
  readonly for?: number | undefined;
  readonly each?: number | undefined;
  readonly curve?: Curve | undefined;
}

export interface ShotInput {
  readonly at: number;
  readonly look: readonly string[];
  readonly from?: readonly [number, number] | undefined;
  readonly fill: number;
  readonly move: "hold" | "push" | "pull" | "orbit" | "rise" | "follow";
  readonly travel: number;
}

export interface StageInput {
  readonly actors: readonly ActorInput[];
  readonly moves: readonly MoveInput[];
  readonly shots: readonly ShotInput[];
  readonly duration: number;
  readonly frame: { readonly width: number; readonly height: number; readonly area: (at: number, until: number) => { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } };
}

export class StageError extends Error {}

const RAD = Math.PI / 180;
const FOV = 26;
const LENGTHS: Readonly<Record<MoveInput["do"], number>> = { appear: 0, vanish: 0, drop: 0.6, rise: 0.7, move: 0.8, turn: 0.7, tip: 0.7, spin: 3, swing: 3, shake: 0.5, grow: 0.5, glow: 0.4, pose: 0.45 };
const CURVES: Partial<Readonly<Record<MoveInput["do"], Curve>>> = { drop: "gravity", tip: "gravity", rise: "out", appear: "pop", vanish: "in" };
const ANGLES: readonly (readonly [number, number])[] = [[32, 14], [-32, 14], [18, 10], [-24, 22], [52, 12], [-54, 16], [0, 12], [8, 38]];

type Channel = "position" | "turn" | "scale" | "glow" | "lift";

interface Draft extends Omit<StageNode, Channel | "shown" | "rest" | "pivot"> {
  pivot: V3;
  rest: StageNode["rest"];
  readonly position: Segment[];
  readonly turn: Segment[];
  readonly scale: Segment[];
  readonly glow: Segment[];
  readonly lift: Segment[];
  readonly shown: { readonly at: number; readonly shown: boolean }[];
}

const ARRIVES: ReadonlySet<MoveInput["do"]> = new Set(["appear", "drop", "rise"]);

const sized = (actor: ActorInput): number => (actor.size === null ? 1 : actor.size / Math.max(1e-6, actor.box.max[1] - actor.box.min[1]));

function wild(pattern: string): (name: string) => boolean {
  if (!pattern.includes("*")) return (name) => name === pattern;
  const test = new RegExp(`^${pattern.split("*").map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return (name) => test.test(name);
}

function valueAt(node: Draft, channel: Channel, rest: V3, at: number): V3 {
  const probe: StageNode = { ...node, grounded: false, turn: [], scale: [], glow: [], lift: [], shown: [], rest: { position: rest, turn: [0, 0, 0], scale: 1, shown: true }, position: node[channel] };
  const shot: StageShot = { at: 0, until: 1, travel: 0, target: [[0, 0, 0], [0, 0, 0]], azimuth: [0, 0], elevation: [0, 0], distance: [1, 1], shift: [0, 0] };
  return stagePose({ duration: 1, frame: [1, 1], fov: FOV, radius: 1, nodes: [probe], shots: [shot] }, at).nodes[0]!.position;
}

function rotate(point: V3, turn: V3): V3 {
  const [pitch, yaw, roll] = turn;
  const [x, y, z] = point;
  const [x1, y1] = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
  const [y2, z2] = [y1 * Math.cos(pitch) - z * Math.sin(pitch), y1 * Math.sin(pitch) + z * Math.cos(pitch)];
  return [x1 * Math.cos(yaw) + z2 * Math.sin(yaw), y2, -x1 * Math.sin(yaw) + z2 * Math.cos(yaw)];
}

function unrotate(point: V3, turn: V3): V3 {
  const [pitch, yaw, roll] = turn;
  const [x, y, z] = point;
  const [x1, z1] = [x * Math.cos(yaw) - z * Math.sin(yaw), x * Math.sin(yaw) + z * Math.cos(yaw)];
  const [y2, z2] = [y * Math.cos(pitch) + z1 * Math.sin(pitch), -y * Math.sin(pitch) + z1 * Math.cos(pitch)];
  return [x1 * Math.cos(roll) + y2 * Math.sin(roll), -x1 * Math.sin(roll) + y2 * Math.cos(roll), z2];
}

function inside(spec: Pick<StageSpec, "nodes">, pose: readonly NodePose[], index: number, point: V3): V3 {
  const node = spec.nodes[index]!;
  const now = pose[index]!;
  const outer = node.parent < 0 ? point : inside(spec, pose, node.parent, point);
  const turned = unrotate([outer[0] - now.position[0], outer[1] - now.position[1], outer[2] - now.position[2]], now.turn);
  return [turned[0] / now.scale + node.pivot[0], turned[1] / now.scale + node.pivot[1], turned[2] / now.scale + node.pivot[2]];
}

function place(spec: Pick<StageSpec, "nodes">, pose: readonly NodePose[], index: number, point: V3): V3 {
  const node = spec.nodes[index]!;
  const now = pose[index]!;
  const local: V3 = [(point[0] - node.pivot[0]) * now.scale, (point[1] - node.pivot[1]) * now.scale, (point[2] - node.pivot[2]) * now.scale];
  const turned = rotate(local, now.turn);
  const here: V3 = [turned[0] + now.position[0], turned[1] + now.position[1], turned[2] + now.position[2]];
  return node.parent < 0 ? here : place(spec, pose, node.parent, here);
}

const corners = (min: V3, max: V3): V3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

export function cloud(spec: StageSpec, time: number, wanted: readonly number[]): V3[] {
  const pose = stagePose(spec, time).nodes;
  const shown = (index: number): boolean => pose[index]!.shown && (spec.nodes[index]!.parent < 0 || shown(spec.nodes[index]!.parent));
  return wanted.filter(shown).flatMap((index) => corners(spec.nodes[index]!.min, spec.nodes[index]!.max).map((corner) => place(spec, pose, index, corner)));
}

interface Basis {
  readonly right: V3;
  readonly up: V3;
  readonly back: V3;
}

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function basisOf(azimuth: number, elevation: number): Basis {
  const back: V3 = [Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation)];
  const right: V3 = [Math.cos(azimuth), 0, -Math.sin(azimuth)];
  const up: V3 = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  return { right, up, back };
}

function frameOn(points: readonly V3[], azimuth: number, elevation: number, half: readonly [number, number], fill: number): { target: V3; distance: number } {
  const { right, up, back } = basisOf(azimuth, elevation);
  const flat = points.map((point) => [dot(point, right), dot(point, up), dot(point, back)] as const);
  const span = (axis: 0 | 1 | 2): [number, number] => [Math.min(...flat.map((p) => p[axis])), Math.max(...flat.map((p) => p[axis]))];
  const [[left, rightmost], [low, high], [far, near]] = [span(0), span(1), span(2)];
  let [cx, cy] = [(left + rightmost) / 2, (low + high) / 2];
  const cz = (far + near) / 2;
  let distance = 0;
  for (let round = 0; round < 6; round++) {
    distance = Math.max(...flat.map(([x, y, z]) => z - cz + Math.max(Math.abs(x - cx) / (half[0] * fill), Math.abs(y - cy) / (half[1] * fill))));
    const edges = flat.map(([x, y, z]) => [(x - cx) / (distance - (z - cz)), (y - cy) / (distance - (z - cz))] as const);
    const middle = (axis: 0 | 1): number => (Math.min(...edges.map((p) => p[axis])) + Math.max(...edges.map((p) => p[axis]))) / 2;
    cx += middle(0) * distance * 0.8;
    cy += middle(1) * distance * 0.8;
  }
  return { distance, target: [right[0] * cx + up[0] * cy + back[0] * cz, right[1] * cx + up[1] * cy + back[1] * cz, right[2] * cx + up[2] * cy + back[2] * cz] };
}

function hiddenBy(points: readonly V3[], others: readonly V3[][], azimuth: number, elevation: number): number {
  if (points.length === 0) return 0;
  const { right, up, back } = basisOf(azimuth, elevation);
  const box = (list: readonly V3[]): { x0: number; x1: number; y0: number; y1: number; z: number } => {
    const flat = list.map((point) => [dot(point, right), dot(point, up), dot(point, back)] as const);
    return { x0: Math.min(...flat.map((p) => p[0])), x1: Math.max(...flat.map((p) => p[0])), y0: Math.min(...flat.map((p) => p[1])), y1: Math.max(...flat.map((p) => p[1])), z: Math.max(...flat.map((p) => p[2])) };
  };
  const mine = box(points);
  const area = Math.max(1e-9, (mine.x1 - mine.x0) * (mine.y1 - mine.y0));
  return others.reduce((sum, list) => {
    if (list.length === 0) return sum;
    const other = box(list);
    if (other.z <= mine.z) return sum;
    return sum + (Math.max(0, Math.min(mine.x1, other.x1) - Math.max(mine.x0, other.x0)) * Math.max(0, Math.min(mine.y1, other.y1) - Math.max(mine.y0, other.y0))) / area;
  }, 0);
}

export function directStage(input: StageInput): StageSpec {
  const nodes: Draft[] = [];
  const lead = new Map<string, number>();
  const scaleOf = new Map<string, number>();
  for (const actor of input.actors) {
    const scale = sized(actor);
    const { min, max } = actor.box;
    const pivot: V3 = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    lead.set(actor.name, nodes.length);
    scaleOf.set(actor.name, scale);
    const rootIndex = nodes.length;
    const blank = { position: [], turn: [], scale: [], glow: [], lift: [], shown: [] };
    nodes.push({ name: actor.name, actor: actor.name, part: null, parent: -1, pivot, min, max, rest: { position: actor.at, turn: [0, actor.turn * RAD, 0], scale, shown: !actor.hidden }, grounded: true, ...structuredClone(blank) });
    const groups = new Map<string, { min: V3; max: V3 }>();
    for (const part of actor.manifest?.parts ?? []) {
      const known = groups.get(part.group);
      const join = (a: V3, b: V3, pick: (x: number, y: number) => number): V3 => [pick(a[0], b[0]), pick(a[1], b[1]), pick(a[2], b[2])];
      groups.set(part.group, known ? { min: join(known.min, part.min, Math.min), max: join(known.max, part.max, Math.max) } : { min: part.min, max: part.max });
    }
    const joints = actor.manifest?.joints ?? {};
    const depth = (group: string): number => (joints[group] ? 1 + depth(joints[group].parent) : 0);
    for (const [group, box] of [...groups].sort((a, b) => depth(a[0]) - depth(b[0]))) {
      const middle: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
      const joint = joints[group];
      const pivot: V3 = joint ? [joint.at[0], joint.at[1], joint.at[2]] : middle;
      lead.set(`${actor.name}/${group}`, nodes.length);
      nodes.push({ name: `${actor.name}/${group}`, actor: actor.name, part: group, parent: joint ? lead.get(`${actor.name}/${joint.parent}`)! : rootIndex, pivot, min: box.min, max: box.max, rest: { position: pivot, turn: [0, 0, 0], scale: 1, shown: true }, grounded: false, ...structuredClone(blank) });
    }
  }
  const named = (pattern: string, what: string): number[] => {
    const test = wild(pattern);
    const found = [...lead].flatMap(([name, index]) => (test(name) && name.includes("/") === pattern.includes("/") ? [index] : []));
    if (found.length > 0) return found;
    const [actor] = pattern.split("/");
    const parts = [...lead.keys()].filter((name) => name.startsWith(`${actor}/`)).map((name) => name.split("/")[1]);
    throw new StageError(`${what}: nothing is called "${pattern}" (${pattern.includes("/") && parts.length > 0 ? `parts of ${actor}: ${parts.join(", ")}` : `on stage: ${input.actors.map((item) => item.name).join(", ")}`})`);
  };
  const draftSpec = (): StageSpec => ({
    duration: input.duration,
    frame: [input.frame.width, input.frame.height],
    fov: FOV,
    radius: 1,
    nodes,
    shots: [{ at: 0, until: input.duration, travel: 0, target: [[0, 0, 0], [0, 0, 0]], azimuth: [0, 0], elevation: [0, 0], distance: [1, 1], shift: [0, 0] }],
  });
  const topOf = (name: string, at: number, what: string): V3 => {
    const index = named(name, what)[0]!;
    const spec = draftSpec();
    const pose = stagePose(spec, at).nodes;
    const points = corners(nodes[index]!.min, nodes[index]!.max).map((corner) => place(spec, pose, index, corner));
    const mean = (axis: 0 | 2): number => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
    return [mean(0), Math.max(...points.map((point) => point[1])), mean(2)];
  };
  input.actors.forEach((actor) => {
    const index = lead.get(actor.name)!;
    if (actor.on) {
      const top = topOf(actor.on, 0, `actors.${actor.name}.on`);
      nodes[index]!.rest = { ...nodes[index]!.rest, position: [top[0] + actor.at[0], top[1] + actor.at[1], top[2] + actor.at[2]] };
    }
    if (!actor.rides) return;
    const carrier = named(actor.rides, `actors.${actor.name}.rides`)[0]!;
    if (nodes[carrier]!.actor === actor.name) throw new StageError(`actors.${actor.name}.rides: an actor cannot ride itself`);
    const spec = draftSpec();
    const pose = stagePose(spec, 0).nodes;
    const reach = (k: number): number => pose[k]!.scale * (nodes[k]!.parent < 0 ? 1 : reach(nodes[k]!.parent));
    const node = nodes[index]!;
    nodes[index] = { ...node, parent: carrier, rest: { ...node.rest, position: inside(spec, pose, carrier, node.rest.position), scale: node.rest.scale / reach(carrier) } };
  });
  const tallest = Math.max(...input.actors.map((actor) => (actor.box.max[1] - actor.box.min[1]) * scaleOf.get(actor.name)!), 0.1);
  const add = (node: Draft, channel: Channel, segment: Omit<Segment, "from" | "hop" | "period"> & { from?: V3; hop?: number; period?: number }, rest: V3): void => {
    const from = segment.from ?? valueAt(node, channel, rest, segment.at);
    node[channel].push({ hop: 0, period: 1, ...segment, from });
  };
  const posesOf = (actor: string): Readonly<Record<string, { readonly turns: Readonly<Record<string, readonly number[]>>; readonly lift: number }>> => input.actors.find((item) => item.name === actor)?.manifest?.poses ?? {};
  const strike = (actor: string, name: string, at: number, length: number, curve: Curve): void => {
    const poses = posesOf(actor);
    const pose = name === "rest" ? { turns: {}, lift: 0 } : poses[name];
    if (!pose) throw new StageError(`the pose "${name}" of ${actor} does not exist (it has: ${["rest", ...Object.keys(poses)].join(", ")})`);
    const root = nodes[lead.get(actor)!]!;
    for (const node of nodes) {
      if (node.actor !== actor || node.part === null) continue;
      const turn = pose.turns[node.part] ?? [0, 0, 0];
      add(node, "turn", { at, length, kind: "to", curve, to: [(turn[0]! * Math.PI) / 180, (turn[1]! * Math.PI) / 180, (turn[2]! * Math.PI) / 180] }, node.rest.turn);
    }
    add(root, "lift", { at, length, kind: "to", curve, to: [pose.lift * scaleOf.get(actor)!, 0, 0] }, [0, 0, 0]);
  };
  const ordering = input.moves.map((move, i) => ({ move, i })).sort((a, b) => a.move.at - b.move.at || a.i - b.i);
  const met = new Set<number>();
  for (const { move, i } of ordering) {
    if (!ARRIVES.has(move.do) && move.do !== "vanish") continue;
    for (const index of move.actor.flatMap((name) => named(name, `moves[${i}]`))) {
      if (!met.has(index) && ARRIVES.has(move.do)) nodes[index]!.rest = { ...nodes[index]!.rest, shown: false };
      met.add(index);
    }
  }
  ordering.forEach(({ move, i }) => {
      const what = `moves[${i}]`;
      const found = move.actor.flatMap((name) => named(name, what));
      found.forEach((index, order) => {
        const node = nodes[index]!;
        const at = move.at + (move.each ?? 0) * order;
        const length = move.for ?? LENGTHS[move.do];
        const curve = move.curve ?? CURVES[move.do] ?? "smooth";
        const base = node.rest;
        const spot = valueAt(node, "position", base.position, at);
        const turned = valueAt(node, "turn", base.turn, at);
        const unit = node.parent < 0 ? scaleOf.get(node.actor)! : 1;
        const show = (shown: boolean, when: number): void => {
          node.shown.push({ at: when, shown });
        };
        const rider = node.part === null && node.parent >= 0;
        const reach = node.part === null ? 1 : 1 / scaleOf.get(node.actor)!;
        const local = (v: V3): V3 => (rider ? inside(draftSpec(), stagePose(draftSpec(), at).nodes, node.parent, v) : v);
        const moved = (v: V3): V3 => local([v[0] * reach, v[1] * reach, v[2] * reach]);
        if (move.do === "appear") {
          show(true, at);
          if (length > 0) add(node, "scale", { at, length, kind: "to", curve, from: [0.001, 0, 0], to: [unit, 0, 0] }, [base.scale, 0, 0]);
        } else if (move.do === "vanish") {
          if (length > 0) add(node, "scale", { at, length, kind: "to", curve, to: [0.001, 0, 0] }, [base.scale, 0, 0]);
          show(false, at + length);
        } else if (move.do === "drop" || move.do === "rise") {
          const height = node.parent < 0 ? tallest * (move.strength ?? 2.2) : (node.max[1] - node.min[1]) * (move.strength ?? 2.5);
          const land = move.on ? local(topOf(move.on, at, what)) : move.to ? moved(move.to) : spot;
          show(true, at);
          add(node, "position", { at, length, kind: "to", curve, from: [land[0], land[1] + (move.do === "drop" ? height : -height), land[2]], to: land }, base.position);
        } else if (move.do === "move") {
          const shift = move.by ? moved(move.by) : ([0, 0, 0] as const);
          const goal = move.on ? local(topOf(move.on, at, what)) : move.to ? moved(move.to) : spot;
          add(node, "position", { at, length, kind: "to", curve, to: [goal[0] + shift[0], goal[1] + shift[1], goal[2] + shift[2]], hop: (move.hop ?? 0) * reach }, base.position);
          const gait = posesOf(node.actor);
          if (move.step && node.part === null && gait["step_a"] && gait["step_b"]) {
            const beats = Math.max(2, Math.round(length / 0.28));
            for (let k = 0; k < beats; k++) strike(node.actor, k % 2 === 0 ? "step_a" : "step_b", at + (k * length) / beats, length / beats, "smooth");
            strike(node.actor, "rest", at + length, 0.2, "smooth");
          }
        } else if (move.do === "turn") {
          const axis = { x: 0, y: 1, z: 2 }[move.axis ?? "y"];
          const aimed = move.face ? topOf(move.face, at, what) : null;
          const goal = aimed ? Math.atan2(aimed[0] - spot[0], aimed[2] - spot[2]) : turned[axis]! + (move.degrees ?? 90) * RAD;
          const to = [...turned] as [number, number, number];
          to[axis] = aimed ? turned[axis]! + Math.atan2(Math.sin(goal - turned[axis]!), Math.cos(goal - turned[axis]!)) : goal;
          add(node, "turn", { at, length, kind: "to", curve, to }, base.turn);
        } else if (move.do === "tip") {
          const angle = (move.degrees ?? 90) * RAD;
          const side = move.side ?? "right";
          const to: V3 = side === "left" || side === "right" ? [turned[0], turned[1], turned[2] + (side === "left" ? angle : -angle)] : [turned[0] + (side === "front" ? angle : -angle), turned[1], turned[2]];
          add(node, "turn", { at, length, kind: "to", curve, to }, base.turn);
        } else if (move.do === "spin" || move.do === "swing") {
          const rate = move.do === "spin" ? (move.speed ?? 0.5) * Math.PI * 2 : (move.degrees ?? 20) * RAD;
          const axis = move.axis ?? (move.do === "spin" ? "y" : "z");
          add(node, "turn", { at, length, kind: move.do, curve: "linear", to: [axis === "x" ? rate : 0, axis === "y" ? rate : 0, axis === "z" ? rate : 0], period: 1 / (move.speed ?? 0.8) }, base.turn);
        } else if (move.do === "shake") {
          const wide = Math.max(node.max[0] - node.min[0], node.max[2] - node.min[2]) * unit * 0.05 * (move.strength ?? 1);
          add(node, "position", { at, length, kind: "shake", curve: "linear", to: [wide, 0, wide], period: 0.09 }, base.position);
        } else if (move.do === "grow") {
          add(node, "scale", { at, length, kind: "to", curve, to: [unit * (move.scale ?? 1.4), 0, 0] }, [base.scale, 0, 0]);
        } else if (move.do === "pose") {
          if (node.part !== null) throw new StageError(`${what}: a pose is for a whole actor, not for ${node.name}`);
          strike(node.actor, move.pose ?? "rest", at, length, curve);
        } else {
          add(node, "glow", { at, length, kind: "to", curve, to: [move.strength ?? 1, 0, 0] }, [0, 0, 0]);
        }
      });
    });
  for (const node of nodes) node.shown.sort((a, b) => a.at - b.at);
  const pivotAt = (index: number): void => {
    const node = nodes[index]!;
    if (node.parent < 0 || !node.turn.some((segment) => segment.kind === "swing")) return;
    const top: V3 = [node.pivot[0], node.max[1], node.pivot[2]];
    nodes[index] = { ...node, pivot: top, rest: { ...node.rest, position: top } };
  };
  nodes.forEach((_, index) => pivotAt(index));

  const { area: areaOf, width, height } = input.frame;
  const roots = nodes.flatMap((node, index) => (node.parent < 0 ? [index] : []));
  const spec = draftSpec();
  const times = [...new Set([0, input.duration, ...input.moves.flatMap((move) => [move.at, move.at + (move.for ?? LENGTHS[move.do]) + (move.each ?? 0) * 8])])].filter((time) => time <= input.duration);
  const everything = times.flatMap((time) => cloud(spec, time, roots)).filter((point) => point[1] < tallest * 3 && point[1] > -tallest);
  const radius = Math.min(tallest * 7, Math.max(0.05, tallest, ...everything.map((point) => Math.hypot(point[0], point[2]))));
  const tangent = Math.tan((FOV * RAD) / 2);
  let last: readonly [number, number] | null = null;
  const asked: readonly ShotInput[] = input.shots.length > 0 ? input.shots : [{ at: 0, look: ["all"], fill: 0.86, move: "push", travel: 0 }];
  const ordered = [...asked].sort((a, b) => a.at - b.at);
  const shots = ordered.map((shot, i): StageShot => {
    const at = i === 0 ? 0 : shot.at;
    const until = ordered[i + 1]?.at ?? input.duration;
    const area = areaOf(at, until);
    const half: readonly [number, number] = [(tangent * (area.right - area.left)) / height, (tangent * (area.bottom - area.top)) / height];
    const all = shot.look.includes("all");
    const wanted = all ? roots : shot.look.flatMap((name) => named(name, `shots[${i}].look`));
    const moments = [at + (until - at) * 0.35, at + (until - at) * 0.7, until - 0.02, at + 0.02];
    const seen = moments.map((time) => cloud(spec, time, wanted)).filter((points) => points.length > 0);
    if (seen.length === 0) throw new StageError(`shots[${i}]: ${shot.look.join(", ")} is never visible between ${at.toFixed(2)} and ${until.toFixed(2)} s of the scene`);
    const still = shot.move === "follow" ? seen.slice(0, 1) : seen.slice(0, 3);
    const low = all ? tallest * 2.6 : Infinity;
    const union = still.flat().filter((point) => point[1] <= low);
    const points = union.length > 0 ? union : still.flat();
    const rivals = all ? [] : roots.filter((index) => !wanted.some((item) => nodes[item]!.actor === nodes[index]!.actor)).map((index) => cloud(spec, moments[0]!, [index]));
    const score = ([azimuth, elevation]: readonly [number, number]): number => hiddenBy(points, rivals, azimuth * RAD, elevation * RAD) * 3 + (last ? Math.max(0, 28 - Math.abs(azimuth - last[0])) / 28 : 0) + ANGLES.findIndex((item) => item[0] === azimuth) * 0.05;
    const [azimuth, elevation] = shot.from ?? [...ANGLES].sort((a, b) => score(a) - score(b))[0]!;
    last = [azimuth, elevation];
    const turn = shot.move === "orbit" ? 11 * Math.min(1.8, (until - at) / 2) : 0;
    const climb = shot.move === "rise" ? 9 : 0;
    const { target, distance } = frameOn(points, azimuth * RAD, elevation * RAD, half, shot.fill);
    const end = shot.move === "follow" ? frameOn(seen[Math.min(2, seen.length - 1)]!, azimuth * RAD, elevation * RAD, half, shot.fill).target : target;
    const zoom: readonly [number, number] = shot.move === "push" ? [1.16, 1] : shot.move === "pull" ? [1, 1.22] : [1.02, 1.02];
    return { at, until, travel: i === 0 ? 0 : Math.min(shot.travel, (until - at) * 0.8), target: [target, end], azimuth: [(azimuth - turn) * RAD, (azimuth + turn) * RAD], elevation: [(elevation - climb) * RAD, (elevation + climb) * RAD], distance: [distance * zoom[0], distance * zoom[1]], shift: [(area.left + area.right) / 2 - width / 2, (area.top + area.bottom) / 2 - height / 2] };
  });
  return { ...spec, radius, nodes, shots };
}

export function sampleStage(spec: StageSpec, fps: number): StagePose[] {
  const count = Math.max(1, Math.ceil(spec.duration * fps - 1e-6));
  return Array.from({ length: count }, (_, frame) => stagePose(spec, frame / fps));
}
