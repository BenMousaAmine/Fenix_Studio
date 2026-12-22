import { z } from "zod";
import type { Area } from "../compile/safe.ts";
import { escapeHtml } from "../compile/html.ts";
import { PlanError } from "../plan/errors.ts";
import { TimeRef, Tone } from "../plan/schema.ts";
import type { Rig } from "../theme/rigs.ts";
import type { Theme } from "../theme/theme.ts";
import { chipLines, floorScript } from "./assembly-3d.ts";
import type { Manifest } from "./assembly-motion.ts";
import { animator, BASE_CSS, caps, cased, CHROME, fitFont, heavy, round, strong, toneColor, TYPE, type Animator } from "./kit.ts";
import { finishOf, knownMaterial, type Finish } from "./materials.ts";
import { directStage, StageError, stagePose, type ActorInput, type StageSpec, type V3 } from "./stage-motion.ts";
import { ENVIRONMENT, RIM, threeScript } from "./three.ts";
import { defineScene, type SceneContext } from "./types.ts";

const Name = z.string().regex(/^[a-z][a-z0-9_-]*$/, { error: "use lowercase letters, digits, dashes, starting with a letter" });
const Point = z.tuple([z.number(), z.number(), z.number()]);
const Place = z.tuple([z.number(), z.number()]).transform(([x, z]): [number, number, number] => [x, 0, z]).or(Point);
const Who = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).transform((value) => (typeof value === "string" ? [value] : value));
const seconds = z.number().min(0).max(30).optional();
const CurveName = z.enum(["smooth", "out", "in", "gravity", "pop", "linear"]).optional();

const Actor = z
  .strictObject({
    model: z.string().min(1).optional(),
    shape: z.enum(["box", "sphere", "cylinder", "cone", "ring", "capsule"]).optional(),
    size: z.union([z.number().positive(), z.tuple([z.number().positive(), z.number().positive(), z.number().positive()])]).optional(),
    material: z.string().min(1).optional(),
    paint: z.record(z.string(), z.string()).optional(),
    at: Place.default([0, 0, 0]),
    on: z.string().min(1).optional(),
    rides: z.string().min(1).optional(),
    turn: z.number().default(0),
    hidden: z.boolean().default(false),
    copies: z.strictObject({ count: z.int().min(2).max(60), as: z.enum(["ring", "row", "grid", "scatter"]).default("row"), gap: z.number().positive().default(1) }).optional(),
  })
  .refine((actor) => (actor.model === undefined) !== (actor.shape === undefined), { error: 'give "model" (a folder in models/) or "shape", not both' });

const move = { at: TimeRef, actor: Who, for: seconds, each: z.number().min(0).max(2).optional(), curve: CurveName };
const strength = z.number().min(0).max(5).optional();

const Move = z.discriminatedUnion("do", [
  z.strictObject({ ...move, do: z.literal("appear") }),
  z.strictObject({ ...move, do: z.literal("vanish") }),
  z.strictObject({ ...move, do: z.literal("drop"), to: Place.optional(), on: z.string().optional(), strength }),
  z.strictObject({ ...move, do: z.literal("rise"), to: Place.optional(), on: z.string().optional(), strength }),
  z.strictObject({ ...move, do: z.literal("move"), to: Place.optional(), by: Point.optional(), on: z.string().optional(), hop: z.number().min(0).max(10).optional(), step: z.boolean().optional() }),
  z.strictObject({ ...move, do: z.literal("pose"), pose: z.string().min(1) }),
  z.strictObject({ ...move, do: z.literal("turn"), degrees: z.number().optional(), face: z.string().optional(), axis: z.enum(["x", "y", "z"]).optional() }),
  z.strictObject({ ...move, do: z.literal("tip"), degrees: z.number().min(0).max(360).optional(), side: z.enum(["left", "right", "front", "back"]).optional() }),
  z.strictObject({ ...move, do: z.literal("spin"), speed: z.number().min(-6).max(6).optional(), axis: z.enum(["x", "y", "z"]).optional() }),
  z.strictObject({ ...move, do: z.literal("swing"), degrees: z.number().min(0).max(120).optional(), speed: z.number().min(0.1).max(6).optional(), axis: z.enum(["x", "y", "z"]).optional() }),
  z.strictObject({ ...move, do: z.literal("shake"), strength }),
  z.strictObject({ ...move, do: z.literal("grow"), scale: z.number().min(0.01).max(20) }),
  z.strictObject({ ...move, do: z.literal("glow"), strength }),
]);

const Shot = z.strictObject({
  at: TimeRef,
  look: Who.default(["all"]),
  from: z.tuple([z.number(), z.number().min(-10).max(89)]).optional(),
  fill: z.number().min(0.1).max(1.4).default(0.86),
  move: z.enum(["hold", "push", "pull", "orbit", "rise", "follow"]).default("push"),
  travel: z.number().min(0).max(5).default(0),
});

const Word = z.strictObject({
  at: TimeRef,
  until: TimeRef.optional(),
  text: z.string().min(1).max(90),
  as: z.enum(["title", "line", "label"]).default("title"),
  place: z.enum(["top", "middle", "bottom"]).default("top"),
  on: z.string().min(1).optional(),
  tone: Tone.default("plain"),
});

const Props = z.strictObject({
  actors: z.record(Name, Actor).refine((actors) => Object.keys(actors).length > 0, { error: "a stage needs at least one actor" }),
  moves: z.array(Move).max(120).default([]),
  shots: z.array(Shot).max(24).default([]),
  words: z.array(Word).max(30).default([]),
  floor: z.enum(["look", "shadow", "ground", "none"]).default("look"),
  light: z.enum(["look", "low", "night"]).default("look"),
  sun: z.number().min(-180).max(180).optional(),
});

type Props = z.output<typeof Props>;
type ActorProps = z.output<typeof Actor>;

const TOKENS = ["ink", "muted", "surface", "edge", "concept", "loss", "payoff", "paper", "marker", "highlight"] as const;

export function materialIn(theme: Theme, name: string): string {
  const match = /^(matte|satin|gloss|metal):([a-z]+)$/.exec(name);
  if (!match) return name;
  const token = match[2]!;
  if (token === "ground") return `${match[1]}:${theme.ground}`;
  const known = TOKENS.find((item) => item === token);
  return known ? `${match[1]}:${theme.palette[known]}` : name;
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function copied(name: string, actor: ActorProps): { name: string; at: V3; turn: number }[] {
  const { copies, at, turn } = actor;
  if (!copies) return [{ name, at, turn }];
  const { count, as, gap } = copies;
  const random = seeded([...name].reduce((sum, char) => sum * 31 + char.charCodeAt(0), count));
  const side = Math.ceil(Math.sqrt(count));
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const spot: readonly [number, number, number] =
      as === "ring" ? [Math.sin(angle) * gap, Math.cos(angle) * gap, (angle * 180) / Math.PI]
      : as === "row" ? [(i - (count - 1) / 2) * gap, 0, 0]
      : as === "grid" ? [((i % side) - (side - 1) / 2) * gap, (Math.floor(i / side) - (Math.ceil(count / side) - 1) / 2) * gap, 0]
      : [((i % side) - (side - 1) / 2 + random() * 0.7 - 0.35) * gap, (Math.floor(i / side) - (Math.ceil(count / side) - 1) / 2 + random() * 0.7 - 0.35) * gap, random() * 360];
    return { name: `${name}-${i + 1}`, at: [at[0] + spot[0], at[1], at[2] + spot[1]], turn: turn + spot[2] };
  });
}

function boxOf(actor: ActorProps, manifest: Manifest | null): { min: V3; max: V3 } {
  if (!manifest) {
    const [w, h, d] = typeof actor.size === "number" || actor.size === undefined ? [actor.size ?? 1, actor.size ?? 1, actor.size ?? 1] : actor.size;
    const deep = actor.shape === "ring" ? w * 0.28 : d;
    return { min: [-w / 2, 0, -deep / 2], max: [w / 2, h, deep / 2] };
  }
  const pick = (axis: 0 | 1 | 2, end: "min" | "max"): number => (end === "min" ? Math.min : Math.max)(...manifest.parts.map((part) => part[end][axis]));
  return { min: [pick(0, "min"), pick(1, "min"), pick(2, "min")], max: [pick(0, "max"), pick(1, "max"), pick(2, "max")] };
}

export function litRig(rig: Rig, light: Props["light"], sun: number | undefined): Rig {
  const turned = (height: number, angle: number): readonly [number, number, number] => [Math.sin((angle * Math.PI) / 180) * 2.2, height, Math.cos((angle * Math.PI) / 180) * 2.2];
  const place = sun === undefined ? null : sun;
  if (light === "low") return { environment: rig.environment * 0.55, world: rig.world * 0.55, areas: rig.areas.map((area) => ({ ...area, intensity: area.intensity * 0.45 })), sun: { color: "#ffd9a8", intensity: rig.sun.intensity * 2.1, at: turned(0.85, place ?? -62) } };
  if (light === "night") return { environment: rig.environment * 0.2, world: rig.world * 0.2, areas: rig.areas.map((area, i) => ({ ...area, intensity: area.intensity * (i === 1 ? 0.9 : 0.12) })), sun: { color: "#dfe9ff", intensity: rig.sun.intensity * 1.5, at: turned(3.4, place ?? -35) } };
  return place === null ? rig : { ...rig, sun: { ...rig.sun, at: turned(2.2, place) } };
}

interface WordBox {
  readonly lines: readonly string[];
  readonly size: number;
  readonly height: number;
}

const LEADING = 1.06;
const TALLEST = 320;
const LEAST = { title: 72, line: 56 } as const;
const ROOM = 480;

function setWord(text: string, as: "title" | "line", width: number, theme: Theme): WordBox {
  const shown = as === "title" ? cased(theme, text, false) : text;
  const most = as === "title" ? Math.round(148 * Math.min(1.25, theme.set.scale)) : 68;
  const advances = as === "title" ? theme.set.display : theme.set.body;
  const given = shown.split("\n");
  const words = shown.split(/\s+/);
  const options: string[][] = given.length > 1 ? [given] : [];
  for (let count = 1; count <= Math.min(4, words.length); count++) {
    const longest = words.join(" ").length / count;
    const lines: string[] = [];
    for (const word of words) {
      const last = lines.at(-1);
      if (last !== undefined && (`${last} ${word}`.length <= longest * 1.18 || lines.length === count)) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    options.push(lines);
  }
  const sized = options.map((lines) => ({ lines, size: Math.min(fitFont(lines.join("\n"), width, most, as === "title" ? 0.64 : 0.56, advances), Math.floor(TALLEST / Math.min(3, lines.length))) }));
  const value = (option: { lines: readonly string[]; size: number }): number => option.size * (1 - option.lines.length * 0.07) + (option.size >= LEAST[as] ? 1000 + (option.lines === given ? 500 : 0) : 0);
  const best = sized.reduce((a, b) => (value(b) > value(a) ? b : a));
  return { ...best, height: Math.round(best.size * LEADING * best.lines.length) };
}

type Placed = Props["words"][number] & { readonly at: number; readonly end: number; readonly index: number };

const when = (time: z.output<typeof TimeRef>): number => (typeof time === "number" ? time : 0);

function endings(words: Props["words"], duration: number): Placed[] {
  return words.map((word, index) => {
    const at = when(word.at);
    const rivals = words.filter((other) => !other.on && !word.on && when(other.at) > at + 1e-3).map((other) => when(other.at));
    return { ...word, at, index, end: word.until === undefined ? Math.min(duration, ...rivals) : when(word.until) };
  });
}

const LABEL = TYPE.label;
const CHIP = 74;

function labelMarkup(word: Placed, id: string, theme: Theme, room: number): string {
  const lines = chipLines(word.text, theme, room);
  return `<i class="st-d" id="${id}-p${word.index}d"></i><div class="st-l" id="${id}-p${word.index}" style="height:${CHIP + Math.round(LABEL * 1.1) * (lines.length - 1)}px;color:${toneColor(theme, word.tone)}">${lines.map(escapeHtml).join("<br>")}</div>`;
}

function enter(tl: Animator, target: string, word: Placed, duration: number): void {
  tl.fromTo(target, { y: 34, opacity: 0 }, { y: 0, opacity: 1 }, word.at, 0.34, "power3.out");
  if (word.end < duration - 0.02) tl.fromTo(target, { opacity: 1 }, { opacity: 0 }, Math.max(word.at + 0.3, word.end - 0.14), 0.14, "none");
}

function compose(props: Props, ctx: SceneContext) {
  const { theme, picture, safe } = ctx;
  const words = endings(props.words, ctx.duration);
  const width = safe.right - safe.left;
  const set = words.map((word) => (word.on || word.as === "label" ? null : setWord(word.text, word.as, width, theme)));
  const top = Math.max(picture.top, safe.top) + 34;
  const area = (at: number, until: number): Area => {
    const live = words.filter((word) => word.at < until - 0.05 && word.end > at + 0.05);
    const tall = (place: "top" | "bottom"): number => Math.max(0, ...live.filter((word) => word.place === place).map((word) => set[word.index]?.height ?? 0));
    const [upper, lower] = [tall("top"), tall("bottom")];
    const start = upper > 0 ? top + upper + 36 : picture.top + 20;
    return { left: picture.left, right: picture.right, top: start, bottom: lower > 0 ? Math.max(start + ROOM, safe.bottom - lower - 40) : picture.bottom };
  };
  const actors = Object.entries(props.actors).flatMap(([name, actor]) => {
    const loaded = actor.model === undefined ? null : ctx.models?.get(actor.model);
    if (actor.model !== undefined && !loaded) throw new StageError(`actors.${name}: the model "${actor.model}" is not there`);
    const manifest = loaded?.manifest ?? null;
    const size = manifest === null ? null : typeof actor.size === "number" ? actor.size : null;
    return copied(name, actor).map((copy): { input: ActorInput; props: ActorProps; url: string | null; manifest: Manifest | null } => ({
      input: { name: copy.name, manifest, box: boxOf(actor, manifest), size, at: copy.at, on: actor.on ?? null, rides: actor.rides ?? null, turn: copy.turn, hidden: actor.hidden },
      props: actor,
      url: loaded?.url ?? null,
      manifest,
    }));
  });
  const spec = directStage({
    actors: actors.map((item) => item.input),
    moves: props.moves.map((item) => ({ ...item, at: when(item.at) })),
    shots: props.shots.map((shot) => ({ ...shot, at: when(shot.at) })),
    duration: ctx.duration,
    frame: { width: ctx.width, height: ctx.height, area },
  });
  return { actors, spec, words, set, top, width };
}

const BUILD = `
const templates = new Map();
const painted = (f) => new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(f.color), metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat ?? 0, clearcoatRoughness: f.clearcoatRoughness ?? 0,
  transmission: f.transmission ?? 0, ior: f.ior ?? 1.5, thickness: f.transmission ? P.spec.radius * 0.02 : 0,
});
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false });
const load = async (url, textures) => {
  if (templates.has(url)) return templates.get(url);
  const gltf = await new window.THREE_ADDONS.GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const images = {};
  for (const [name, map] of Object.entries(textures)) {
    const image = await new THREE.TextureLoader().loadAsync(map.url);
    image.colorSpace = THREE.SRGBColorSpace;
    image.wrapS = image.wrapT = THREE.RepeatWrapping;
    image.anisotropy = 8;
    images[name] = image;
    const object = gltf.scene.getObjectByName(name);
    if (object && !P.finished) object.traverse((node) => { if (node.isMesh) wrapUv(THREE, node, map); });
  }
  const made = { scene: gltf.scene, images };
  templates.set(url, made);
  return made;
};
const shapes = (shape, w, h, d) => {
  const least = Math.min(w, h, d);
  const g =
    shape === "sphere" ? new THREE.SphereGeometry(0.5, 64, 48)
    : shape === "cylinder" ? new THREE.CylinderGeometry(0.5, 0.5, 1, 96)
    : shape === "cone" ? new THREE.ConeGeometry(0.5, 1, 96)
    : shape === "ring" ? new THREE.TorusGeometry(0.36, 0.14, 48, 128)
    : shape === "capsule" ? new THREE.CapsuleGeometry(w / 2, Math.max(0.001, h - w), 16, 64)
    : new window.THREE_ADDONS.RoundedBoxGeometry(w, h, d, 5, least * 0.07);
  if (shape !== "capsule" && shape !== "box") g.scale(w, h, shape === "ring" ? w : d);
  g.translate(0, h / 2, 0);
  return g;
};
const nodes = [];
const mounts = [];
for (const actor of P.actors) {
  const root = new THREE.Group();
  root.rotation.order = "YXZ";
  const holder = new THREE.Group();
  const own = {};
  const mat = (key, name, image) => {
    const slot = key + "|" + (image ? name : "");
    if (!own[slot]) {
      own[slot] = P.finished ? ghost : painted(P.finishes[key]);
      if (image && !P.finished) { own[slot].color.set("#ffffff"); own[slot].map = image; }
    }
    return own[slot];
  };
  const dress = (object, key, name, image, group) => object.traverse((node) => {
    if (!node.isMesh) return;
    node.material = group ? mat(key, name, image).clone() : mat(key, name, image);
    node.castShadow = node.receiveShadow = true;
  });
  const rootNode = P.spec.nodes[actor.node];
  nodes[actor.node] = { object: root, materials: [] };
  mounts[actor.node] = holder;
  if (actor.url) {
    const template = await load(actor.url, actor.textures);
    const copy = template.scene.clone(true);
    copy.updateMatrixWorld(true);
    for (const item of actor.groups) {
      const node = P.spec.nodes[item.node];
      const group = new THREE.Group();
      group.rotation.order = "YXZ";
      group.position.set(node.pivot[0], node.pivot[1], node.pivot[2]);
      const mount = new THREE.Group();
      mount.position.set(-node.pivot[0], -node.pivot[1], -node.pivot[2]);
      group.add(mount);
      mounts[node.parent].add(group);
      mounts[item.node] = mount;
      holder.updateMatrixWorld(true);
      for (const part of item.parts) {
        const object = copy.getObjectByName(part.name);
        if (!object) continue;
        mount.attach(object);
        dress(object, part.material, part.name, template.images[part.name], P.lit);
      }
      nodes[item.node] = { object: group, materials: [] };
    }
  } else {
    const mesh = new THREE.Mesh(shapes(actor.shape, actor.size[0], actor.size[1], actor.size[2]));
    dress(mesh, actor.material, actor.name, null, P.lit);
    holder.add(mesh);
  }
  holder.position.set(-rootNode.pivot[0], -rootNode.pivot[1], -rootNode.pivot[2]);
  root.add(holder);
  if (rootNode.parent >= 0) mounts[rootNode.parent].add(root);
  else scene.add(root);
}
if (P.lit && !P.finished) nodes.forEach((item) => item.object.traverse((node) => { if (node.isMesh) { node.material.emissive = new THREE.Color(P.glow); node.material.emissiveIntensity = 0; item.materials.push(node.material); } }));`;

export const stage3d = defineScene({
  name: "stage-3d",
  slots: ["full"],
  props: Props,
  cues: {},
  timed: ["moves", "shots", "words"],
  check: (props) => [
    ...Object.entries(props.actors).flatMap(([name, actor]) => [...(actor.material === undefined ? [] : [actor.material]), ...Object.values(actor.paint ?? {})].flatMap((material) => (/^(matte|satin|gloss|metal):(ground|ink|muted|surface|edge|concept|loss|payoff|paper|marker|highlight)$/.test(material) || knownMaterial(material) ? [] : [`actors.${name}: unknown material "${material}"`]))),
    ...props.words.flatMap((word, i) => (word.as === "label" && !word.on ? [`words[${i}]: a label needs "on", the actor it points at`] : [])),
  ],
  box: () => ({ width: 1, height: 1, textHeight: 0 }),
  render: (props, ctx) => {
    const { id, theme, safe } = ctx;
    const staged = (() => {
      try {
        return compose(props, ctx);
      } catch (error) {
        if (error instanceof StageError) throw new PlanError("plan", [{ path: `scenes.${id.replace(/^scene-/, "")}.props`, message: error.message }]);
        throw error;
      }
    })();
    const { spec, words, set, top, width } = staged;
    const stage = props.light === "night" ? "dark" : theme.mode;
    const rig = litRig(theme.stage.rigs[stage], props.light, props.sun);
    const finished = ctx.finish !== undefined;
    const indexOf = new Map(spec.nodes.map((node, i) => [node.name, i]));
    const finishes: Record<string, Finish> = {};
    const named = (material: string): string => {
      const known = materialIn(theme, material);
      finishes[known] = finishOf(known);
      return known;
    };
    const order = (name: string): number => {
      const ride = staged.actors.find((item) => item.input.name === name)?.input.rides;
      return ride ? 1 + order(ride.split("/")[0]!) : 0;
    };
    const actors = [...staged.actors].sort((a, b) => order(a.input.name) - order(b.input.name)).map(({ input, props: actor, url, manifest }) => {
      const { min, max } = input.box;
      const base = { name: input.name, node: indexOf.get(input.name)!, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
      if (!manifest || !url) return { ...base, url: null, shape: actor.shape!, material: named(actor.material ?? "matte:concept"), groups: [], textures: {} };
      const painted = (part: Manifest["parts"][number]): string | undefined => actor.paint?.[part.group] ?? actor.paint?.[part.name] ?? actor.paint?.["*"];
      const groups = [...new Set(manifest.parts.map((part) => part.group))].sort((a, b) => indexOf.get(`${input.name}/${a}`)! - indexOf.get(`${input.name}/${b}`)!).map((group) => ({
        node: indexOf.get(`${input.name}/${group}`)!,
        parts: manifest.parts.filter((part) => part.group === group).map((part) => ({ name: part.name, material: named(painted(part) ?? part.material) })),
      }));
      const textures = Object.fromEntries(manifest.parts.flatMap((part) => (part.texture && !painted(part) ? [[part.name, { url: `${url.replace(/\.glb$/, "-textures")}/${part.texture.file.split("/").pop()}`, axis: part.texture.axis, wrap: part.texture.wrap, min: part.min, max: part.max }]] : [])));
      return { ...base, url, shape: null, material: null, groups, textures };
    });
    const pinned = words.filter((word) => word.on !== undefined).map((word) => {
      const name = word.on!;
      const index = indexOf.get(name);
      if (index === undefined) throw new PlanError("plan", [{ path: `scenes.${id.replace(/^scene-/, "")}.props.words[${word.index}].on`, message: `nothing is called "${name}" (there are: ${[...indexOf.keys()].join(", ")})` }]);
      return { id: `${id}-p${word.index}`, node: index, at: word.at, end: word.end };
    });
    const lit = props.moves.some((item) => item.do === "glow");
    const params = { spec, actors, finishes, finished, pinned, lit, glow: theme.palette.concept, safe, floor: props.floor };
    const shadow = theme.stage.shadow[stage];
    const floor =
      props.floor === "none" ? ""
      : props.floor === "ground" ? `
const fade = document.createElement("canvas");
fade.width = fade.height = 1024;
{
  const g = fade.getContext("2d");
  const ramp = g.createRadialGradient(512, 512, 90, 512, 512, 512);
  ramp.addColorStop(0, "#fff");
  ramp.addColorStop(0.55, "#bbb");
  ramp.addColorStop(1, "#000");
  g.fillStyle = ramp;
  g.fillRect(0, 0, 1024, 1024);
}
const soil = new THREE.Mesh(new THREE.CircleGeometry(P.spec.radius * 7, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(${JSON.stringify(theme.stage.floorColor)}), transparent: true, depthWrite: false, toneMapped: false, alphaMap: new THREE.CanvasTexture(fade) }));
soil.rotation.x = -Math.PI / 2;
soil.position.y = -0.002 * P.spec.radius;
scene.add(soil);
scene.add(catcher(THREE, P.spec.radius * 16, 0, ${shadow}));`
      : `
const ground = catcher(THREE, P.spec.radius * 16, 0, ${shadow});
scene.add(ground);${props.floor === "look" ? floorScript(theme) : ""}`;
    const setup = `
const P = ${JSON.stringify(params)};
const stagePose = ${stagePose.toString()};
const FW = P.spec.frame[0];
const FH = P.spec.frame[1];
const scene = new THREE.Scene();
await studio(THREE, renderer, scene, P.spec.radius * 1.5, ${JSON.stringify(rig)});
const camera = new THREE.PerspectiveCamera(P.spec.fov, FW / FH, P.spec.radius * 0.02, P.spec.radius * 80);${BUILD}${floor}
const pins = P.pinned.map((pin) => ({ ...pin, label: document.getElementById(pin.id), dot: document.getElementById(pin.id + "d"), w: 0, h: 0 }));
const point = new THREE.Vector3();
return (t) => {
  const now = stagePose(P.spec, t);
  now.nodes.forEach((pose, i) => {
    const item = nodes[i];
    if (!item) return;
    item.object.position.set(pose.position[0], pose.position[1], pose.position[2]);
    item.object.rotation.set(pose.turn[0], pose.turn[1], pose.turn[2]);
    item.object.scale.setScalar(pose.scale);
    item.object.visible = pose.shown;
  });
  if (P.lit) now.nodes.forEach((pose, i) => { if (P.spec.nodes[i].parent < 0 || pose.glow > 0) for (const material of nodes[i].materials) material.emissiveIntensity = pose.glow * 0.6; });
  camera.setViewOffset(FW, FH, -now.camera.shift[0], -now.camera.shift[1], FW, FH);
  camera.position.set(now.camera.position[0], now.camera.position[1], now.camera.position[2]);
  camera.lookAt(now.camera.target[0], now.camera.target[1], now.camera.target[2]);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const taken = [];
  for (const pin of pins) {
    const node = P.spec.nodes[pin.node];
    const item = nodes[pin.node].object;
    const alpha = clamp((t - pin.at) / 0.2) * clamp((pin.end - t) / 0.12);
    let shown = item.visible && alpha > 0;
    if (node.parent >= 0) shown = shown && nodes[node.parent].object.visible;
    if (shown) {
      point.set(0, node.max[1] - node.pivot[1], 0);
      item.localToWorld(point).project(camera);
      shown = point.z < 1;
    }
    pin.label.style.opacity = pin.dot.style.opacity = shown ? String(alpha) : "0";
    if (!shown) continue;
    if (!pin.w) { pin.w = pin.label.offsetWidth; pin.h = pin.label.offsetHeight; }
    const px = ((point.x + 1) / 2) * FW;
    const py = ((1 - point.y) / 2) * FH;
    const x = Math.min(P.safe.right - pin.w, Math.max(P.safe.left, px - pin.w / 2));
    let y = Math.min(P.safe.bottom - pin.h, Math.max(P.safe.top, py - pin.h - 34));
    for (const other of taken) if (Math.abs(other.x - x) < (other.w + pin.w) / 2 + 12 && Math.abs(other.y - y) < pin.h + 10) y = Math.max(P.safe.top, other.y - pin.h - 12);
    taken.push({ x, y, w: pin.w });
    pin.label.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
    pin.dot.style.transform = "translate(" + (px - 7).toFixed(1) + "px," + (py - 7).toFixed(1) + "px)";
  }
  present(scene, camera);
};`;
    const ink = theme.stage.ink[stage];
    const tl = animator(theme.motion);
    const left = theme.set.align === "left";
    const texts = words
      .map((word) => {
        const box = set[word.index];
        if (!box) return "";
        enter(tl, `#${id}-w${word.index}`, word, ctx.duration);
        const y = word.place === "top" ? top : word.place === "bottom" ? safe.bottom - box.height - 10 : Math.round((safe.top + safe.bottom - box.height) / 2);
        const color = word.tone === "plain" ? ink : toneColor(theme, word.tone);
        return `<div class="${word.as === "title" ? "st-t" : "st-s"}" id="${id}-w${word.index}" style="top:${y}px;font-size:${box.size}px;color:${color}">${box.lines.map(escapeHtml).join("<br>")}</div>`;
      })
      .join("");
    const labels = words.filter((word) => word.on !== undefined).map((word) => labelMarkup(word, id, theme, width)).join("");
    const font = theme.type;
    const css = `${BASE_CSS}
.st-bg{position:absolute;left:0;top:0;width:${ctx.width}px;height:${ctx.height}px;background:${theme.stage.backdrop[stage]}}
.st-c{position:absolute;left:0;top:0;width:${ctx.width}px;height:${ctx.height}px}
.st-t,.st-s{position:absolute;left:${safe.left}px;width:${width}px;text-align:${left ? "left" : "center"};white-space:nowrap}
.st-t{font-weight:${heavy(theme, 800)};line-height:${LEADING};font-family:"${font.display}";${caps(theme, false)}${theme.set.tracking ? `letter-spacing:${theme.set.tracking};` : ""}}
.st-s{font-weight:${strong(theme, 650)};line-height:${LEADING};font-family:"${font.body}"}
.st-o{position:absolute;left:0;top:0;width:${ctx.width}px;height:${ctx.height}px;pointer-events:none}
.st-l{position:absolute;left:0;top:0;opacity:0;white-space:nowrap;box-sizing:border-box;padding:0 26px;display:flex;align-items:center;justify-content:center;text-align:center;border-radius:${round(theme, 14)}px;background:${theme.stage.chip[stage]};font:${strong(theme, 700)} ${LABEL}px/1.1 "${font.body}"}
.st-d{position:absolute;left:0;top:0;width:14px;height:14px;border-radius:${theme.shape.disc};background:${theme.palette.concept};opacity:0}`;
    const canvas = `<canvas class="st-c" id="${id}-c" width="${ctx.width}" height="${ctx.height}" ${CHROME}></canvas>`;
    const film = finished ? `<video id="${id}-v" class="clip st-c" src="${ctx.finish}" data-start="0" data-duration="${ctx.duration}" data-track-index="0" muted playsinline ${CHROME}></video>` : "";
    const html = `<div id="${id}-s"><div class="st-bg" ${CHROME}></div>${canvas}${film}${texts}<div class="st-o">${labels}</div></div>`;
    const motion = JSON.stringify({ stage: spec, actors, finishes, glow: theme.palette.concept, environment: rig.environment * ENVIRONMENT, rig, rim: RIM, width: ctx.width, height: ctx.height, fps: ctx.fps });
    return { css, html, script: `${tl.script()}\n${threeScript(ctx, `${id}-c`, setup)}`, three: true, cameras: spec.shots.map((shot) => shot.at), files: new Map([[`motion/${id}.json`, motion]]) };
  },
});

export type { StageSpec };
