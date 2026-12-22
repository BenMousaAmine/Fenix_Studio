import { z } from "zod";

export type V3 = readonly [number, number, number];

const Vec = z.tuple([z.number(), z.number(), z.number()]);

export const Manifest = z.object({
  name: z.string(),
  unit: z.literal("m"),
  parts: z
    .array(
      z.object({
        name: z.string().min(1),
        group: z.string().min(1),
        material: z.string().min(1),
        min: Vec,
        max: Vec,
        texture: z.object({ file: z.string(), axis: z.number().int().min(0).max(2), wrap: z.boolean(), kind: z.string() }).optional(),
      }),
    )
    .min(1),
  joints: z.record(z.string(), z.object({ parent: z.string(), at: Vec })).optional(),
  poses: z.record(z.string(), z.object({ turns: z.record(z.string(), Vec), lift: z.number().default(0) })).optional(),
  gate: z
    .object({ triangles: z.number(), eased: z.number(), materials: z.number(), surfaces: z.number(), clashing: z.array(z.tuple([z.string(), z.string(), z.number()])), floating: z.array(z.string()) })
    .optional(),
});
export type Manifest = z.infer<typeof Manifest>;

export interface StepInput {
  readonly parts: readonly string[];
  readonly label?: string | undefined;
  readonly direction?: V3 | undefined;
  readonly distance?: number | undefined;
}

export interface MotionGroup {
  readonly name: string;
  readonly parts: readonly string[];
  readonly step: number;
  readonly order: number;
  readonly center: V3;
  readonly half: V3;
  readonly offset: V3;
}

export interface MotionStep {
  readonly label: string | null;
  readonly groups: readonly number[];
  readonly leads: readonly number[];
  readonly arrive: number | null;
  readonly flashUntil: number | null;
  readonly labelAt: number | null;
  readonly labelUntil: number | null;
}

export interface MotionCamera {
  readonly fov: number;
  readonly elevation: number;
  readonly azimuth: number;
  readonly spin: number;
  readonly assembled: number;
  readonly exploded: number;
  readonly shift: readonly [number, number];
  readonly near: number;
  readonly far: number;
}

export type ShotFrame = "wide" | "part" | "top" | "low" | "profile";
export type ShotMove = "cut" | "dolly" | "orbit" | "rise" | "hold";

export interface ShotInput {
  readonly at: number;
  readonly frame: ShotFrame;
  readonly parts?: readonly string[] | undefined;
  readonly move?: ShotMove | undefined;
  readonly fill?: number | undefined;
  readonly turn?: number | undefined;
}

export interface MotionShot {
  readonly at: number;
  readonly frame: ShotFrame;
  readonly move: ShotMove;
  readonly azimuth: number | null;
  readonly turn: number;
  readonly elevation: number;
  readonly closed: number;
  readonly opened: number;
  readonly target: V3;
  readonly groups: readonly number[];
  readonly clear: readonly number[];
  readonly share: number;
  readonly hidden: number;
}

export interface MotionSpec {
  readonly duration: number;
  readonly frame: readonly [number, number];
  readonly center: V3;
  readonly radius: number;
  readonly groups: readonly MotionGroup[];
  readonly steps: readonly MotionStep[];
  readonly explode: number | null;
  readonly assemble: number | null;
  readonly camera: MotionCamera;
  readonly shots: readonly MotionShot[];
}

export interface MotionInput {
  readonly manifest: Manifest;
  readonly steps: readonly StepInput[];
  readonly duration: number;
  readonly cues: { readonly steps: readonly number[]; readonly explode: number | null; readonly assemble: number | null; readonly labels: readonly number[] };
  readonly frame: {
    readonly width: number;
    readonly height: number;
    readonly center: readonly [number, number];
    readonly assembled: readonly [number, number];
    readonly exploded: readonly [number, number];
    readonly safe?: readonly [number, number, number, number] | undefined;
  };
  readonly shots?: readonly ShotInput[] | undefined;
  readonly spin: number;
  readonly together?: number | undefined;
  readonly azimuth?: number | undefined;
  readonly elevation?: number | undefined;
}

export interface Callout {
  readonly lead: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Pose {
  readonly shot: number;
  readonly close: number;
  readonly offsets: readonly (readonly number[])[];
  readonly visible: readonly number[];
  readonly camera: { readonly position: readonly number[]; readonly target: readonly number[] };
  readonly labels: readonly number[];
  readonly opened: number;
}

const FOV = 30;
const ELEVATION = 0.4;
const AZIMUTH = 0.65;

export function matches(pattern: string, name: string): boolean {
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${source}$`).test(name);
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const round = (a: V3): V3 => [Math.round(a[0] * 1e6) / 1e6, Math.round(a[1] * 1e6) / 1e6, Math.round(a[2] * 1e6) / 1e6];

export function overlaps(a: { readonly center: V3; readonly half: V3 }, b: { readonly center: V3; readonly half: V3 }, margin: number): boolean {
  for (let axis = 0; axis < 3; axis++) {
    const gap = Math.abs(a.center[axis]! - b.center[axis]!) - (a.half[axis]! + b.half[axis]!);
    if (gap >= -margin) return false;
  }
  return true;
}

interface View {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

function view(point: V3, azimuth: number, elevation: number): View {
  const sa = Math.sin(azimuth);
  const ca = Math.cos(azimuth);
  const se = Math.sin(elevation);
  const ce = Math.cos(elevation);
  return {
    x: point[0] * ca - point[2] * sa,
    y: -point[0] * sa * se + point[1] * ce - point[2] * ca * se,
    depth: -(point[0] * ce * sa + point[1] * se + point[2] * ce * ca),
  };
}

function corners(center: V3, half: V3): V3[] {
  return [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k): V3 => [center[0] + i * half[0], center[1] + j * half[1], center[2] + k * half[2]])));
}

const focal = (height: number): number => height / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);

const TILTS = [ELEVATION, 0.55, 0.7, 0.85, 1] as const;
const FILLED = 0.62;

function filled(points: readonly V3[], azimuths: readonly number[], elevation: number, height: number, half: readonly [number, number]): number {
  const unit = focal(height);
  const distance = fitDistance(points, azimuths, elevation, height, half);
  let reach = 0;
  for (const azimuth of azimuths) {
    for (const point of points) {
      const seen = view(point, azimuth, elevation);
      reach = Math.max(reach, (Math.abs(seen.y) * unit) / (distance + seen.depth) / half[1]);
    }
  }
  return reach;
}

export function chooseTilt(points: readonly V3[], azimuths: readonly number[], height: number, half: readonly [number, number]): number {
  const fills = TILTS.map((tilt) => ({ tilt, fill: filled(points, azimuths, tilt, height, half) }));
  return (fills.find((item) => item.fill >= FILLED) ?? [...fills].sort((a, b) => b.fill - a.fill)[0] ?? { tilt: ELEVATION }).tilt;
}

function fitDistance(points: readonly V3[], azimuths: readonly number[], elevation: number, height: number, half: readonly [number, number]): number {
  const unit = focal(height);
  let distance = 0;
  for (const azimuth of azimuths) {
    for (const point of points) {
      const seen = view(point, azimuth, elevation);
      distance = Math.max(distance, Math.max((Math.abs(seen.x) * unit) / half[0], (Math.abs(seen.y) * unit) / half[1]) - seen.depth);
    }
  }
  return distance;
}

export function planMotion(input: MotionInput): MotionSpec {
  const { manifest } = input;
  const boxes = new Map<string, { parts: string[]; min: [number, number, number]; max: [number, number, number] }>();
  const all = { min: [Infinity, Infinity, Infinity] as [number, number, number], max: [-Infinity, -Infinity, -Infinity] as [number, number, number] };
  for (const part of manifest.parts) {
    const box = boxes.get(part.group) ?? { parts: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    box.parts.push(part.name);
    for (let axis = 0; axis < 3; axis++) {
      box.min[axis] = Math.min(box.min[axis]!, part.min[axis]!);
      box.max[axis] = Math.max(box.max[axis]!, part.max[axis]!);
      all.min[axis] = Math.min(all.min[axis]!, part.min[axis]!);
      all.max[axis] = Math.max(all.max[axis]!, part.max[axis]!);
    }
    boxes.set(part.group, box);
  }
  const center: V3 = scale(add(all.min, all.max), 0.5);
  const radius = length(scale(sub(all.max, all.min), 0.5));
  const names = [...boxes.keys()];
  const owner = new Map<string, number>();
  input.steps.forEach((step, index) => {
    for (const pattern of step.parts) {
      const hit = names.filter((name) => matches(pattern, name) || boxes.get(name)!.parts.some((part) => matches(pattern, part)));
      if (hit.length === 0) throw new Error(`step ${index + 1}: "${pattern}" matches no part of ${manifest.name}`);
      for (const name of hit) if (!owner.has(name)) owner.set(name, index);
    }
  });

  const raw = names.map((name) => {
    const box = boxes.get(name)!;
    const middle: V3 = scale(add(box.min, box.max), 0.5);
    const half: V3 = scale(sub(box.max, box.min), 0.5);
    const step = owner.get(name) ?? -1;
    const spec = step >= 0 ? input.steps[step] : undefined;
    const away = sub(middle, center);
    let direction: V3 = [0, 0, 0];
    let size = 0;
    if (spec?.direction) {
      const norm = length(spec.direction);
      if (norm > 0) direction = scale(spec.direction, 1 / norm);
      size = radius * 0.5 * (spec.distance ?? 1);
    } else {
      const weighted: V3 = [away[0], away[1] * 1.8, away[2]];
      const norm = length(weighted);
      if (norm > radius * 0.08) {
        direction = scale(weighted, 1 / norm);
        size = radius * 0.42 * (0.45 + length(away) / radius) * (spec?.distance ?? 1);
      }
    }
    return { name, parts: box.parts, step, center: middle, half, away: length(away), direction, size };
  });

  const margin = radius * 0.002;
  for (let round = 0; round < 120; round++) {
    let moved = false;
    for (let i = 0; i < raw.length; i++) {
      for (let j = i + 1; j < raw.length; j++) {
        const a = raw[i]!;
        const b = raw[j]!;
        const boxA = { center: add(a.center, scale(a.direction, a.size)), half: a.half };
        const boxB = { center: add(b.center, scale(b.direction, b.size)), half: b.half };
        if (!overlaps(boxA, boxB, margin)) continue;
        const aFree = length(a.direction) > 0;
        const bFree = length(b.direction) > 0;
        let mover = a.away >= b.away ? a : b;
        if (aFree && !bFree) mover = a;
        if (bFree && !aFree) mover = b;
        if (length(mover.direction) === 0) {
          mover = a.center[1] >= b.center[1] ? a : b;
          mover.direction = [0, 1, 0];
          mover.size = radius * 0.3;
        } else {
          mover.size = Math.min(radius * 3, mover.size * 1.15 + radius * 0.02);
        }
        moved = true;
      }
    }
    if (!moved) break;
  }

  const sorted = [...raw].sort((a, b) => (a.step < 0 ? 99 : a.step) - (b.step < 0 ? 99 : b.step) || a.away - b.away);
  const groups: MotionGroup[] = raw.map((group) => ({
    name: group.name,
    parts: group.parts,
    step: group.step,
    order: sorted.indexOf(group),
    center: round(group.center),
    half: round(group.half),
    offset: round(scale(group.direction, group.size)),
  }));

  const pace = input.together === undefined ? 0.15 : Math.max(0.15, 1.3 / input.together);
  const steps: (Omit<MotionStep, "labelUntil"> & { labelUntil: number | null })[] = input.steps.map((step, index) => {
    const arrive = input.cues.steps[index] ?? null;
    const next = input.cues.steps[index + 1];
    const explicit = input.cues.labels[index];
    const labelAt = explicit !== undefined ? explicit : input.cues.explode !== null ? input.cues.explode + 0.9 + pace * index : null;
    const flashUntil = arrive === null ? null : next !== undefined ? next : arrive + 1.3;
    const members = groups.flatMap((group, k) => (group.step === index ? [k] : []));
    const first = step.parts.map((pattern) => members.filter((k) => matches(pattern, groups[k]!.name) || groups[k]!.parts.some((part) => matches(pattern, part)))).find((hit) => hit.length > 0);
    return { label: step.label ?? null, groups: members, leads: first ?? members, arrive, flashUntil, labelAt, labelUntil: null };
  });
  if (input.together !== undefined) {
    const shown = steps.filter((step) => step.label !== null && step.labelAt !== null).sort((a, b) => (a.labelAt ?? 0) - (b.labelAt ?? 0));
    shown.forEach((step, k) => {
      step.labelUntil = shown[k + (input.together ?? shown.length)]?.labelAt ?? null;
    });
  }

  const offsetOf = new Map(groups.flatMap((group) => group.parts.map((part) => [part, group.offset] as const)));
  const boxed = manifest.parts.map((part) => {
    const low: V3 = part.min;
    const high: V3 = part.max;
    return { middle: sub(scale(add(low, high), 0.5), center), half: scale(sub(high, low), 0.5), offset: offsetOf.get(part.name) ?? ([0, 0, 0] as V3) };
  });
  const azimuth = input.azimuth ?? AZIMUTH;
  const azimuths = Array.from({ length: 25 }, (_, i) => azimuth + (input.spin * input.duration * i) / 24);
  const { width, height } = input.frame;
  const elevation = input.elevation ?? chooseTilt(boxed.flatMap((box) => corners(box.middle, box.half)), azimuths, height, input.frame.assembled);
  const assembled = fitDistance(boxed.flatMap((box) => corners(box.middle, box.half)), azimuths, elevation, height, input.frame.assembled);
  const exploded = Math.max(
    assembled,
    fitDistance(boxed.flatMap((box) => corners(add(box.middle, box.offset), box.half)), azimuths, elevation, height, input.frame.exploded),
  );
  const camera: MotionCamera = {
    fov: FOV,
    elevation,
    azimuth,
    spin: input.spin,
    assembled,
    exploded,
    shift: [input.frame.center[0] - width / 2, input.frame.center[1] - height / 2],
    near: assembled * 0.25,
    far: exploded * 6,
  };
  const whole: MotionShot = { at: 0, frame: "wide", move: "cut", azimuth: null, turn: 0, elevation, closed: assembled, opened: exploded, target: [0, 0, 0], groups: [], clear: [], share: 1, hidden: 0 };
  const base: MotionSpec = { duration: input.duration, frame: [width, height], center: round(center), radius, groups, steps, explode: input.cues.explode, assemble: input.cues.assemble, camera, shots: [whole] };
  const safe = input.frame.safe ?? [120, 288, 780, 1248];
  const asked = [...(input.shots ?? direct(input, steps))].sort((a, b) => a.at - b.at);
  const listed = asked[0] && asked[0].at <= 0.05 ? asked : [{ at: 0, frame: "wide" as const }, ...asked];
  const sides = all.max[0] - all.min[0] >= all.max[2] - all.min[2] ? 0 : Math.PI / 2;
  const tilts: Readonly<Record<Exclude<ShotFrame, "part">, number>> = { wide: elevation, top: 1.25, low: 0.14, profile: 0.06 };
  const closedPoints = boxed.flatMap((box) => corners(box.middle, box.half));
  const openedPoints = boxed.flatMap((box) => corners(add(box.middle, box.offset), box.half));
  const shots = listed.map((shot): MotionShot => {
    const move = shot.move ?? "cut";
    if (shot.frame !== "part") {
      const tilt = tilts[shot.frame];
      const fixed = shot.frame === "profile" ? sides : null;
      const seen = fixed === null ? azimuths.map((value) => value + (shot.turn ?? 0)) : [fixed];
      const near = shot.frame === "wide" && !shot.turn ? assembled : fitDistance(closedPoints, seen, tilt, height, input.frame.assembled);
      const far = shot.frame === "wide" && !shot.turn ? exploded : Math.max(near, fitDistance(openedPoints, seen, tilt, height, input.frame.exploded));
      return { at: shot.at, frame: shot.frame, move, azimuth: fixed, turn: shot.turn ?? 0, elevation: tilt, closed: near, opened: far, target: [0, 0, 0], groups: [], clear: [], share: 1, hidden: 0 };
    }
    const wanted = shot.parts ?? [];
    const members = groups.flatMap((group, k) => (wanted.some((pattern) => matches(pattern, group.name) || group.parts.some((part) => matches(pattern, part))) ? [k] : []));
    if (members.length === 0) throw new Error(`camera shot at ${shot.at} s: ${wanted.length > 0 ? `"${wanted.join(", ")}" matches no part of ${manifest.name}` : "a part shot needs parts"}`);
    const following = listed.find((other) => other.at > shot.at)?.at ?? input.duration;
    const now = pose(base, Math.min(shot.at + 0.6, (shot.at + following) / 2));
    const boxOf = (name: string, k: number): V3[] => {
      const part = manifest.parts.find((item) => item.name === name)!;
      return corners(add(sub(scale(add(part.min, part.max), 0.5), center), now.offsets[k] as unknown as V3), scale(sub(part.max, part.min), 0.5));
    };
    const mine = members.flatMap((k) => groups[k]!.parts.flatMap((name) => boxOf(name, k)));
    const others = groups.flatMap((group, k) => (members.includes(k) || now.visible[k] === 0 ? [] : group.parts.map((name) => ({ group: k, solid: boxOf(name, k) }))));
    const low: V3 = [0, 1, 2].map((axis) => Math.min(...mine.map((point) => point[axis]!))) as unknown as V3;
    const high: V3 = [0, 1, 2].map((axis) => Math.max(...mine.map((point) => point[axis]!))) as unknown as V3;
    const middle = scale(add(low, high), 0.5);
    const local = mine.map((point) => sub(point, middle));
    const unit = focal(height);
    const spot: readonly [number, number] = [(input.frame.center[0] + (safe[0] + safe[2]) / 2) / 2, (input.frame.center[1] + (safe[1] + safe[3]) / 2) / 2];
    const fill = shot.fill ?? 0.8;
    const around = azimuth + input.spin * shot.at;
    let best: { score: number; azimuth: number; tilt: number; distance: number; share: number; hidden: number; clear: number[]; louder: number[] } | null = null;
    for (const tilt of [0.5, 0.85, 0.25, 1.2]) {
      for (const swing of [0, 0.7, -0.7, 1.4, -1.4, 2.4, -2.4]) {
        const angle = around + swing;
        let distance = fitDistance(local, [angle], tilt, height, [input.frame.assembled[0] * fill, input.frame.assembled[1] * fill]);
        const framed = (): Rect => {
          const flat = local.map((point) => {
            const seen = view(point, angle, tilt);
            return [spot[0] + (seen.x * unit) / (distance + seen.depth), spot[1] - (seen.y * unit) / (distance + seen.depth)] as const;
          });
          const x = Math.min(...flat.map((point) => point[0]));
          const y = Math.min(...flat.map((point) => point[1]));
          return { x, y, w: Math.max(...flat.map((point) => point[0])) - x, h: Math.max(...flat.map((point) => point[1])) - y };
        };
        const inside = (): number => shared(framed(), { x: safe[0], y: safe[1], w: safe[2] - safe[0], h: safe[3] - safe[1] }) / ((safe[2] - safe[0]) * (safe[3] - safe[1]));
        for (let step = 0; step < 16 && inside() < CLOSE_SHARE; step++) distance *= 0.94;
        const flatten = (solid: readonly V3[]): number[][] =>
          solid.map((point) => {
            const seen = view(sub(point, middle), angle, tilt);
            const depth = Math.max(distance * 0.05, distance + seen.depth);
            return [spot[0] + (seen.x * unit) / depth, spot[1] - (seen.y * unit) / depth, depth];
          });
        const reach = Math.min(...local.map((point) => view(point, angle, tilt).depth));
        const front = others.filter((other) => Math.min(...other.solid.map((point) => view(sub(point, middle), angle, tilt).depth)) < reach - 1e-9);
        const rect = framed();
        const clipped = { x: Math.max(0, rect.x), y: Math.max(0, rect.y), w: Math.min(width, rect.x + rect.w) - Math.max(0, rect.x), h: Math.min(height, rect.y + rect.h) - Math.max(0, rect.y) };
        const seenRect = clipped.w > 0 && clipped.h > 0;
        const coveredBy = (solids: readonly (readonly V3[])[]): number => (seenRect && solids.length > 0 ? silhouette(solids.map(flatten), [width, height])(clipped) : 0);
        const blocked = coveredBy(front.map((other) => other.solid));
        const clear = blocked > CLOSE_HIDDEN ? [...new Set(front.filter((other) => coveredBy([other.solid]) > 0.06).map((other) => other.group))] : [];
        const hidden = clear.length > 0 ? coveredBy(front.filter((other) => !clear.includes(other.group)).map((other) => other.solid)) : blocked;
        const score = blocked * 6 + hidden * 10 + Math.abs(swing) * 0.15 + (tilt === 0.5 ? 0 : 0.1) + Math.max(0, CLOSE_SHARE - inside()) * 5;
        if (best !== null && score >= best.score) continue;
        const taken = (solids: readonly (readonly V3[])[]): number => {
          const flat = solids.flatMap(flatten);
          const across = Math.min(width, Math.max(...flat.map((point) => point[0]!))) - Math.max(0, Math.min(...flat.map((point) => point[0]!)));
          const down = Math.min(height, Math.max(...flat.map((point) => point[1]!))) - Math.max(0, Math.min(...flat.map((point) => point[1]!)));
          return Math.max(0, across) * Math.max(0, down);
        };
        const named = Math.max(0, clipped.w) * Math.max(0, clipped.h);
        const louder = now.opened < APART ? [] : [...new Set(others.map((other) => other.group))].filter((k) => !clear.includes(k) && taken(others.filter((other) => other.group === k).map((other) => other.solid)) > named * LOUD);
        best = { score, azimuth: angle, tilt, distance, share: inside(), hidden, clear, louder };
      }
    }
    const chosen = best!;
    const right: V3 = [Math.cos(chosen.azimuth), 0, -Math.sin(chosen.azimuth)];
    const up: V3 = [-Math.sin(chosen.azimuth) * Math.sin(chosen.tilt), Math.cos(chosen.tilt), -Math.cos(chosen.azimuth) * Math.sin(chosen.tilt)];
    const dx = ((spot[0] - input.frame.center[0]) * chosen.distance) / unit;
    const dy = ((spot[1] - input.frame.center[1]) * chosen.distance) / unit;
    const target = round(add(sub(middle, scale(right, dx)), scale(up, dy)));
    return { at: shot.at, frame: "part", move, azimuth: chosen.azimuth, turn: 0, elevation: chosen.tilt, closed: chosen.distance, opened: chosen.distance, target, groups: members, clear: [...chosen.clear, ...chosen.louder], share: Math.round(chosen.share * 1000) / 1000, hidden: Math.round(chosen.hidden * 1000) / 1000 };
  });
  const nearest = Math.min(...shots.map((shot) => shot.closed));
  return { ...base, camera: { ...camera, near: nearest * 0.2 }, shots };
}

const CLOSE_SHARE = 0.45;
const CLOSE_HIDDEN = 0.2;
const APART = 0.6;
const LOUD = 0.6;
const QUIET = 3.2;

export function direct(input: MotionInput, steps: readonly { readonly label: string | null; readonly arrive: number | null; readonly labelAt: number | null }[]): ShotInput[] {
  const cuts: ShotInput[] = [{ at: 0, frame: "wide" }];
  const last = (): ShotInput => cuts[cuts.length - 1]!;
  const { explode, assemble } = input.cues;
  const end = input.duration;
  const arrivals = steps.flatMap((step, index) => (step.arrive !== null && step.label !== null && (explode === null || step.arrive < explode - 0.8) ? [{ index, at: step.arrive }] : []));
  arrivals.forEach((arrival, k) => {
    const until = Math.min(arrivals[k + 1]?.at ?? Infinity, explode ?? Infinity, end);
    if (arrival.at > 0.4 && arrival.at - last().at >= 0.9 && until - arrival.at >= 0.8) cuts.push({ at: arrival.at, frame: "part", parts: input.steps[arrival.index]!.parts, move: "dolly" });
  });
  if (explode !== null) {
    if (last().frame !== "wide") cuts.push({ at: Math.max(last().at + 0.5, explode - 0.15), frame: "wide" });
    const closing = assemble ?? end;
    const named = steps.flatMap((step, index) => (step.label !== null && step.labelAt !== null && step.labelAt >= explode + 0.9 && step.labelAt < closing - 1.6 ? [{ index, at: step.labelAt }] : [])).sort((a, b) => a.at - b.at);
    for (const name of named) {
      if (name.at - last().at >= 1) cuts.push({ at: name.at, frame: "part", parts: input.steps[name.index]!.parts, move: "dolly" });
    }
    if (last().frame === "part") cuts.push({ at: Math.min(last().at + 1.2, closing - 0.6), frame: "wide", turn: 0.6 });
    else if (closing - explode > QUIET) cuts.push({ at: explode + (closing - explode) / 2, frame: "wide", turn: 1.1 });
    if (assemble !== null && end - (assemble + 1.1) >= 0.8) cuts.push({ at: assemble + 1.1, frame: "wide", move: "dolly", turn: 0.5 });
  }
  const closedAt = (time: number): boolean => explode === null || time < explode || (assemble !== null && time > assemble + 1.1);
  const variety: readonly ShotFrame[] = ["low", "profile", "top"];
  let turn = 0;
  for (let guard = 0; guard < 24; guard++) {
    const times = [...cuts.map((cut) => cut.at), end];
    const gap = times.findIndex((time, k) => k > 0 && time - times[k - 1]! > QUIET);
    if (gap < 0) break;
    const at = (times[gap - 1]! + times[gap]!) / 2;
    turn += 1;
    cuts.push(closedAt(at) ? { at, frame: variety[turn % variety.length]!, move: "orbit" } : { at, frame: "wide", turn: turn % 2 ? -1.1 : 1.1 });
    cuts.sort((a, b) => a.at - b.at);
  }
  return cuts.map((cut) => ({ ...cut, at: Math.round(cut.at * 1000) / 1000 }));
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const shared = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const turn = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): number =>
  Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

type Segment = readonly [readonly [number, number], readonly [number, number]];

const touches = (line: Segment, rect: Rect): boolean => {
  const { x, y, w, h } = rect;
  const edges: Segment[] = [
    [[x, y], [x + w, y]],
    [[x + w, y], [x + w, y + h]],
    [[x + w, y + h], [x, y + h]],
    [[x, y + h], [x, y]],
  ];
  return edges.some((edge) => crosses(line, edge));
};

const crosses = (a: Segment, b: Segment): boolean => turn(a[0], a[1], b[0]) !== turn(a[0], a[1], b[1]) && turn(b[0], b[1], a[0]) !== turn(b[0], b[1], a[1]);

export function projector(spec: MotionSpec, t: number): (point: V3) => readonly [number, number, number] {
  const now = pose(spec, t);
  const target = now.camera.target as unknown as V3;
  const from = sub(now.camera.position as unknown as V3, target);
  const distance = length(from);
  const azimuth = Math.atan2(from[0], from[2]);
  const elevation = Math.asin(from[1] / distance);
  const unit = focal(spec.frame[1]);
  const cx = spec.frame[0] / 2 + spec.camera.shift[0];
  const cy = spec.frame[1] / 2 + spec.camera.shift[1];
  return (point) => {
    const seen = view(sub(point, target), azimuth, elevation);
    const depth = distance + seen.depth;
    return [cx + (seen.x * unit) / depth, cy - (seen.y * unit) / depth, depth];
  };
}

const CELL = 6;
const CLEAR = 10;
const FACES = [
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
] as const;

type Covered = (rect: Rect) => number;

function silhouette(solids: readonly (readonly (readonly number[])[])[], frame: readonly [number, number]): Covered {
  const columns = Math.ceil(frame[0] / CELL);
  const rows = Math.ceil(frame[1] / CELL);
  const grid = new Uint8Array(columns * rows);
  const fill = (a: readonly number[], b: readonly number[], c: readonly number[]): void => {
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!);
    if (Math.abs(area) < 1e-6) return;
    const top = Math.max(0, Math.floor(Math.min(a[1]!, b[1]!, c[1]!) / CELL));
    const bottom = Math.min(rows - 1, Math.floor(Math.max(a[1]!, b[1]!, c[1]!) / CELL));
    const first = Math.max(0, Math.floor(Math.min(a[0]!, b[0]!, c[0]!) / CELL));
    const last = Math.min(columns - 1, Math.floor(Math.max(a[0]!, b[0]!, c[0]!) / CELL));
    for (let row = top; row <= bottom; row++) {
      for (let column = first; column <= last; column++) {
        const x = (column + 0.5) * CELL;
        const y = (row + 0.5) * CELL;
        const u = ((b[0]! - x) * (c[1]! - y) - (c[0]! - x) * (b[1]! - y)) / area;
        const v = ((c[0]! - x) * (a[1]! - y) - (a[0]! - x) * (c[1]! - y)) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) grid[row * columns + column] = 1;
      }
    }
  };
  for (const solid of solids) {
    for (const [a, b, c, d] of FACES) {
      fill(solid[a]!, solid[b]!, solid[c]!);
      fill(solid[a]!, solid[c]!, solid[d]!);
    }
  }
  const sums = new Uint32Array((columns + 1) * (rows + 1));
  for (let row = 0; row < rows; row++) {
    let run = 0;
    for (let column = 0; column < columns; column++) {
      run += grid[row * columns + column]!;
      sums[(row + 1) * (columns + 1) + column + 1] = sums[row * (columns + 1) + column + 1]! + run;
    }
  }
  const at = (column: number, row: number): number => sums[Math.min(rows, Math.max(0, row)) * (columns + 1) + Math.min(columns, Math.max(0, column))]!;
  return ({ x, y, w, h }) => {
    const x0 = Math.floor(x / CELL);
    const y0 = Math.floor(y / CELL);
    const x1 = Math.ceil((x + w) / CELL);
    const y1 = Math.ceil((y + h) / CELL);
    return (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / ((x1 - x0) * (y1 - y0));
  };
}

export interface Placement {
  readonly callouts: readonly (Callout | null)[];
  readonly covered: number;
}

export interface Arrangement extends Placement {
  readonly spec: MotionSpec;
}

const SIZES = [1, 0.92, 0.84];

const CROWDED = 0.12;
const TOGETHER = [undefined, 3, 2] as const;

export function arrange(input: MotionInput, sizes: readonly (readonly [number, number] | null)[], safe: readonly [number, number, number, number]): Arrangement {
  let best: Arrangement | null = null;
  for (const together of TOGETHER) {
    const tried = arrangeAll(together === undefined ? input : { ...input, together }, sizes, safe);
    if (best === null || tried.covered < best.covered - 0.02) best = tried;
    if (best.covered <= CROWDED && best.callouts.every((callout, i) => callout !== null || !sizes[i])) break;
  }
  return best!;
}

function arrangeAll(input: MotionInput, sizes: readonly (readonly [number, number] | null)[], safe: readonly [number, number, number, number]): Arrangement {
  const { assembled, exploded } = input.frame;
  const tries = SIZES.flatMap((open) => SIZES.map((closed) => ({ open, closed, loss: 1 - open + (1 - closed) * 1.5 }))).sort((a, b) => a.loss - b.loss);
  let best: Arrangement | null = null;
  let lowest = Infinity;
  for (const { open, closed, loss } of tries) {
    if (loss >= lowest) break;
    const spec = planMotion({
      ...input,
      frame: { ...input.frame, assembled: [assembled[0] * closed, assembled[1] * closed], exploded: [exploded[0] * open, exploded[1] * open] },
    });
    const placement = placeCallouts(spec, input.manifest, sizes, safe);
    const cost = loss + Math.max(0, placement.covered - 0.03) * 4;
    if (cost < lowest) {
      lowest = cost;
      best = { spec, ...placement };
    }
  }
  return best!;
}

export function placeCallouts(
  spec: MotionSpec,
  manifest: Manifest,
  sizes: readonly (readonly [number, number] | null)[],
  safe: readonly [number, number, number, number],
): Placement {
  const gap = 14;
  const boxes = new Map(manifest.parts.map((part) => [part.name, { middle: sub(scale(add(part.min, part.max), 0.5), spec.center), half: scale(sub(part.max, part.min), 0.5) }]));
  const scenes = new Map<number, { readonly covers: Covered; readonly anchors: readonly (readonly [number, number, number])[] }>();
  const sceneAt = (t: number) => {
    const known = scenes.get(t);
    if (known) return known;
    const now = pose(spec, t);
    const project = projector(spec, t);
    const solids = spec.groups.flatMap((group, k) => {
      if (now.visible[k] === 0) return [];
      const offset = now.offsets[k] as unknown as V3;
      return group.parts.map((name) => corners(add(boxes.get(name)!.middle, offset), boxes.get(name)!.half).map(project));
    });
    const anchors = spec.groups.map((group, k) => project(add(sub(group.center, spec.center), now.offsets[k] as unknown as V3)));
    const made = { covers: silhouette(solids, spec.frame), anchors };
    scenes.set(t, made);
    return made;
  };

  const opened = spec.explode === null ? null : spec.explode + 1.2;
  const closing = spec.assemble ?? spec.duration;
  const reference = opened === null ? spec.duration / 2 : Math.min(opened, spec.duration);
  const around = sceneAt(reference);
  const jobs = spec.steps.flatMap((step, index) => {
    const size = sizes[index];
    if (!size || step.label === null || step.groups.length === 0) return [];
    const height = step.groups.reduce((sum, k) => sum + around.anchors[k]![1], 0) / step.groups.length;
    const times: number[] = [];
    if (step.arrive !== null && step.flashUntil !== null) times.push(Math.min(step.arrive + 0.2, spec.duration), Math.min(step.flashUntil, spec.duration));
    if (step.labelAt !== null) {
      const from = Math.min(Math.max(step.labelAt, opened ?? step.labelAt), spec.duration);
      const to = Math.max(from, Math.min(closing, step.labelUntil ?? closing));
      for (let i = 0; i < 4; i++) times.push(from + ((to - from) * i) / 3);
    }
    return [{ index, height, leads: step.leads, size, times: times.length > 0 ? times : [reference], from: step.labelAt ?? 0, until: step.labelUntil ?? Infinity }];
  });
  const nearest = Math.min(...around.anchors.map((anchor) => anchor[2]));
  jobs.sort((a, b) => a.height - b.height);

  const moments = opened === null || opened >= closing ? [reference] : [0, 1, 2, 3].map((i) => opened + ((closing - opened) * i) / 3);
  const hides = (body: Rect, lead: number): number =>
    moments.filter((t) => {
      const anchor = sceneAt(t).anchors[lead]!;
      return shared({ x: anchor[0] - 12, y: anchor[1] - 12, w: 24, h: 24 }, body) > 0;
    }).length / moments.length;

  const segment = (item: Callout): Segment => {
    const anchor = around.anchors[item.lead]!;
    return [[item.x + item.w / 2 < anchor[0] ? item.x + item.w : item.x, item.y + item.h / 2], [anchor[0], anchor[1]]];
  };
  const crossed = (line: Segment): number => {
    const [from, to] = line;
    let hits = 0;
    for (let i = 1; i <= 10; i++) {
      const k = i / 12;
      hits += around.covers({ x: from[0] + (to[0] - from[0]) * k - 2, y: from[1] + (to[1] - from[1]) * k - 2, w: 4, h: 4 });
    }
    return (hits / 10) * Math.hypot(to[0] - from[0], to[1] - from[1]);
  };

  interface Candidate {
    readonly from: number;
    readonly until: number;
    readonly item: Callout;
    readonly line: Segment;
    readonly covered: number;
    readonly cost: number;
  }
  const options = jobs.map((job): Candidate[] => {
    const [w, h] = job.size;
    const span = Math.max(0, safe[2] - w - safe[0]);
    const stops = Math.max(1, Math.round(span / 24));
    const found: Candidate[] = [];
    for (let stop = 0; stop <= stops; stop++) {
      const x = safe[0] + (span * stop) / stops;
      for (let y = safe[1]; y <= safe[3] - h; y += 12) {
        const room = { x: x - CLEAR, y: y - CLEAR, w: w + CLEAR * 2, h: h + CLEAR * 2 };
        const covered = job.times.reduce((sum, t) => sum + sceneAt(t).covers(room), 0) / job.times.length;
        for (const lead of job.leads) {
          const item = { lead, x, y, w, h };
          const line = segment(item);
          let cost = covered * 24 + (stop > 0 && stop < stops ? 0.4 : 0) + (around.anchors[lead]![2] / nearest - 1) * 2 + crossed(line) / 90;
          for (const t of job.times) {
            const anchor = sceneAt(t).anchors[lead]!;
            const dx = Math.max(x - anchor[0], anchor[0] - x - w, 0);
            const dy = Math.max(y - anchor[1], anchor[1] - y - h, 0);
            const reach = Math.hypot(dx, dy);
            cost += (reach / 150 + (reach / 300) ** 2 + (dx + dy === 0 ? 2 : 0)) / job.times.length;
          }
          found.push({ from: job.from, until: job.until, item, line, covered, cost });
        }
      }
    }
    return found.sort((one, other) => one.cost - other.cost);
  });
  const between = (a: Candidate, b: Candidate): number => {
    if (a.until <= b.from || b.until <= a.from) return 0;
    const room = { x: a.item.x - gap, y: a.item.y - gap, w: a.item.w + gap * 2, h: a.item.h + gap * 2 };
    if (shared(room, b.item) > 0) return 1000;
    return (crosses(a.line, b.line) ? 1.2 : 0) + (touches(a.line, b.item) ? 2 : 0) + (touches(b.line, a.item) ? 2 : 0) + (hides(a.item, b.item.lead) + hides(b.item, a.item.lead)) * 3;
  };
  const place = (chosen: (Candidate | null)[], k: number): void => {
    let lowest = Infinity;
    chosen[k] = null;
    const others = chosen.filter((other) => other !== null);
    let best: Candidate | null = null;
    for (const candidate of options[k]!) {
      if (candidate.cost >= lowest) break;
      let cost = candidate.cost;
      for (const other of others) {
        cost += between(candidate, other);
        if (cost >= lowest) break;
      }
      if (cost < lowest) {
        lowest = cost;
        best = candidate;
      }
    }
    chosen[k] = best;
  };
  const total = (chosen: readonly (Candidate | null)[]): number =>
    chosen.reduce((sum, a, i) => sum + (a === null ? 1000 : a.cost) + chosen.slice(i + 1).reduce((more, b) => more + (a && b ? between(a, b) : 0), 0), 0);

  let chosen: (Candidate | null)[] = jobs.map(() => null);
  for (let pass = 0; pass < 2; pass++) jobs.forEach((_, k) => place(chosen, k));
  let lowest = total(chosen);
  for (let round = 0; round < 4; round++) {
    const before = lowest;
    for (let i = 0; i < jobs.length; i++) {
      for (let j = 0; j < jobs.length; j++) {
        if (i === j) continue;
        const tried = [...chosen];
        tried[j] = null;
        place(tried, i);
        place(tried, j);
        place(tried, i);
        const sum = total(tried);
        if (sum < lowest - 1e-6) {
          lowest = sum;
          chosen = tried;
        }
      }
    }
    if (lowest === before) break;
  }
  const result: (Callout | null)[] = spec.steps.map(() => null);
  jobs.forEach((job, k) => {
    result[job.index] = chosen[k]?.item ?? null;
  });
  return { callouts: result, covered: Math.max(0, ...chosen.map((candidate) => candidate?.covered ?? 0)) };
}

export function pose(spec: MotionSpec, t: number): Pose {
  const clamp = (v: number): number => Math.min(1, Math.max(0, v));
  const inOut = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const outCubic = (x: number): number => 1 - Math.pow(1 - x, 3);
  const FLY = 0.6;
  const spread = (at: number | null, order: number): number => (at === null ? 0 : inOut(clamp((t - at - order * 0.045) / 0.9)));
  let index = 0;
  for (let i = 0; i < spec.shots.length; i++) if (t >= spec.shots[i]!.at) index = i;
  const shot = spec.shots[index]!;
  const offsets: number[][] = [];
  const visible: number[] = [];
  for (const group of spec.groups) {
    const out = spread(spec.explode, group.order);
    const back = spread(spec.assemble, group.order);
    const amount = Math.max(0, out - back);
    const step = group.step >= 0 ? spec.steps[group.step] : null;
    const arrive = step ? step.arrive : null;
    let fly = 0;
    let shown = 1;
    if (arrive !== null) {
      shown = t >= arrive - FLY ? 1 : 0;
      fly = 1 - outCubic(clamp((t - (arrive - FLY)) / FLY));
    }
    const still = group.offset[0] === 0 && group.offset[1] === 0 && group.offset[2] === 0;
    const away = still ? [0, spec.radius * 1.3, 0] : [group.offset[0] * 2.4, group.offset[1] * 2.4, group.offset[2] * 2.4];
    offsets.push([0, 1, 2].map((axis) => group.offset[axis]! * amount + away[axis]! * fly));
    visible.push(shot.clear.includes(visible.length) ? 0 : shown);
  }
  const opened = spec.explode === null ? 0 : inOut(clamp((t - spec.explode) / 1.1));
  const closed = spec.assemble === null ? 0 : inOut(clamp((t - spec.assemble) / 1.1));
  const camera = spec.camera;
  const spread3 = Math.max(0, opened - closed);
  const following = spec.shots[index + 1];
  const local = t - shot.at;
  const eased = outCubic(clamp(local / Math.max(0.2, Math.min((following ? following.at : spec.duration) - shot.at, 1.8))));
  let distance = shot.closed + (shot.opened - shot.closed) * spread3;
  let azimuth = shot.azimuth === null ? camera.azimuth + camera.spin * t + shot.turn : shot.azimuth;
  let elevation = shot.elevation;
  if (shot.frame === "wide" && shot.move === "cut") distance *= 1.05 - 0.05 * clamp(t / Math.max(spec.duration, 0.1));
  if (shot.move === "dolly") distance *= 1.16 - 0.16 * eased;
  if (shot.move === "orbit") azimuth += 0.3 * local * (index % 2 ? -1 : 1);
  if (shot.move === "rise") elevation -= 0.22 * (1 - eased);
  const position = [
    shot.target[0] + distance * Math.cos(elevation) * Math.sin(azimuth),
    shot.target[1] + distance * Math.sin(elevation),
    shot.target[2] + distance * Math.cos(elevation) * Math.cos(azimuth),
  ];
  const labels = spec.steps.map((step) => {
    if (step.label === null) return 0;
    let shown = step.labelAt === null ? 0 : outCubic(clamp((t - step.labelAt) / 0.35));
    if (step.labelUntil !== null) shown *= 1 - clamp((t - step.labelUntil + 0.2) / 0.2);
    if (step.arrive !== null && step.flashUntil !== null) {
      const flash = outCubic(clamp((t - step.arrive) / 0.3)) * (1 - clamp((t - step.flashUntil + 0.25) / 0.25));
      shown = Math.max(shown, flash);
    }
    const fadeOut = spec.assemble === null ? 0 : clamp((t - spec.assemble) / 0.3);
    const aside = shot.frame === "part" && !step.groups.some((k) => shot.groups.includes(k)) ? 0 : 1;
    return shown * (1 - fadeOut) * aside;
  });
  return { shot: index, close: shot.frame === "part" ? 1 : 0, offsets, visible, camera: { position, target: [shot.target[0], shot.target[1], shot.target[2]] }, labels, opened: spread3 };
}

export function sampleMotion(spec: MotionSpec, fps: number): Pose[] {
  const count = Math.max(1, Math.ceil(spec.duration * fps - 1e-6));
  return Array.from({ length: count }, (_, frame) => pose(spec, frame / fps));
}
