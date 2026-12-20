import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, cameraTimes, caps, cased, CHROME, cue, cueList, fitFont, framed, heavy, strong, tooMany, TYPE } from "./kit.ts";
import { surface, threeScript } from "./three.ts";
import { defineScene, type SceneContext } from "./types.ts";

const text = z.string().min(1);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: "use a hex colour like #2EE6D6" });
const WIDTH = 820;
const Shots = z.array(z.strictObject({ frame: z.enum(["wide", "part"]) })).min(1).max(8).optional();

type Slot = "panel" | "full";

function areas(slot: Slot, labelled: boolean): { label: number; canvas: number; height: number } {
  const height = slot === "full" ? 1000 : 640;
  const label = labelled ? (slot === "full" ? 220 : 150) : 0;
  return { label, canvas: height - label, height };
}

interface Look {
  readonly shape: "phone" | "cube" | "orb" | "ring" | "capsule";
  readonly color: string;
  readonly label: string | undefined;
  readonly sublabel: string | undefined;
  readonly app: string;
  readonly items: readonly { readonly title: string; readonly detail: string }[];
  readonly resting: number;
  readonly shots: readonly { readonly frame: "wide" | "part" }[] | undefined;
}

function renderObject(look: Look, ctx: SceneContext, slot: Slot) {
  const { id, theme } = ctx;
  const labelled = look.label !== undefined || look.sublabel !== undefined;
  const { label: labelArea, canvas } = areas(slot, labelled);
  const enter = cue(ctx, "in", 0);
  const itemTimes = cueList(ctx, "items");
  const full = slot === "full";
  const { picture, safe } = ctx;
  const across = full ? safe.right - safe.left : WIDTH;
  const small = full ? 48 : TYPE.body;
  const labelSize = look.label ? Math.max(small, fitFont(cased(theme, look.label, false), across - (full ? 0 : 40), Math.round((full ? 110 : 62) * Math.min(1.3, theme.set.scale)), 0.64, theme.set.display)) : 0;
  const rise = full ? 34 : 0;
  const heading = full && labelled ? rise + Math.round(labelSize * 1.1) + (look.sublabel ? Math.round(small * 1.25) + 12 : 0) + 30 : 0;
  const tall = picture.bottom - picture.top - heading;
  const view = full ? { left: picture.left, top: picture.top + heading + Math.round(tall * (look.shape === "phone" ? 0.13 : 0.05)), width: picture.right - picture.left, height: tall } : null;
  const views = look.shots ? cameraTimes(look.shots.length, cueList(ctx, "camera")).map((at, i) => ({ at, close: look.shots![i]!.frame === "part" })) : [{ at: 0, close: false }];
  const tl = animator(theme.motion);
  if (look.label) tl.fromTo(`#${id}-l`, { y: -30, opacity: 0 }, { y: 0, opacity: 1 }, enter + 0.35, 0.3, "power3.out");
  if (look.sublabel) tl.fromTo(`#${id}-u`, { y: -24, opacity: 0 }, { y: 0, opacity: 1 }, enter + 0.5, 0.3, "power3.out");
  const params = {
    shape: look.shape,
    color: look.color,
    app: look.app,
    items: look.items,
    resting: look.resting,
    itemTimes,
    inAt: enter,
    near: full ? 0.84 : 1,
    views,
    spins: cueList(ctx, "spin"),
    body: theme.type.body,
    ink: theme.palette.ink,
    screen: theme.mode === "light" ? { top: "#ffffff", row: "rgba(20,24,32,0.07)", clock: "rgba(20,24,32,0.8)" } : { top: "#0d1626", row: "rgba(255,255,255,0.10)", clock: "rgba(255,255,255,0.85)" },
    plinth: theme.stage.plinth,
  };
  const setup = `
const P = ${JSON.stringify(params)};
const scene = new THREE.Scene();
await studio(THREE, renderer, scene, 2.4);
const phone = P.shape === "phone";
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
const reach = (phone ? 6.3 : 5.6) * P.near;
const RB = window.THREE_ADDONS.RoundedBoxGeometry;
const group = new THREE.Group();
scene.add(group);
let screenCanvas = null;
let screenTexture = null;
if (phone) {
  const body = new THREE.Mesh(new RB(1.18, 2.38, 0.14, 6, 0.17), new THREE.MeshPhysicalMaterial({ color: 0x1a1e26, metalness: 0.8, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.18 }));
  screenCanvas = document.createElement("canvas");
  screenCanvas.width = 512;
  screenCanvas.height = 1040;
  screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 2.25), new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }));
  screen.position.z = 0.0712;
  group.add(body, screen);
} else {
  const material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(P.color), ${surface(theme, { metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 })} });
  const geometry =
    P.shape === "orb" ? new THREE.SphereGeometry(0.95, 96, 64)
    : P.shape === "ring" ? new THREE.TorusGeometry(0.78, 0.3, 64, 180)
    : P.shape === "capsule" ? new THREE.CapsuleGeometry(0.55, 1.0, 16, 64)
    : new RB(1.45, 1.45, 1.45, 6, 0.24);
  group.add(new THREE.Mesh(geometry, material));
}
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.22, 96), new THREE.MeshStandardMaterial({ color: new THREE.Color(P.plinth), metalness: 0.25, roughness: 0.5 }));
plinth.position.y = -1.62;
caster(group);
caster(plinth);
scene.add(plinth);
const drawScreen = (t) => {
  const g = screenCanvas.getContext("2d");
  const w = screenCanvas.width;
  const h = screenCanvas.height;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, P.screen.top);
  bg.addColorStop(1, P.color);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = P.screen.clock;
  g.font = "600 26px '" + P.body + "', sans-serif";
  g.fillText("9:41", 40, 56);
  g.font = "800 46px '" + P.body + "', sans-serif";
  g.fillStyle = P.ink;
  g.fillText(P.app, 40, 150);
  const Z = P.items.length <= 3 ? 1.42 : 1;
  const left = 52 + 68 * Z + 22;
  const line = (text, weight, size, baseline) => {
    g.font = weight + " " + size + "px '" + P.body + "', sans-serif";
    const fit = Math.min(1, (w - 56 - left) / Math.max(1, g.measureText(text).width));
    if (fit < 1) g.font = weight + " " + Math.floor(size * fit) + "px '" + P.body + "', sans-serif";
    g.fillText(text, left, baseline);
  };
  const start = P.resting;
  P.items.forEach((item, k) => {
    const at = k < start ? -1 : P.itemTimes[k - start];
    if (at == null) return;
    const shown = at < 0 ? 1 : outCubic(span(t, at, 0.35));
    if (shown <= 0) return;
    const slot = P.items.length - 1 - k;
    const y = 200 + slot * 150 * Z - (1 - shown) * 60;
    g.globalAlpha = shown;
    roundRect(g, 28, y, w - 56, 128 * Z, 28);
    g.fillStyle = P.screen.row;
    g.fill();
    g.fillStyle = P.color;
    roundRect(g, 52, y + 30 * Z, 68 * Z, 68 * Z, 18 * Z);
    g.fill();
    g.fillStyle = P.ink;
    line(item.title, 800, 34 * Z, y + 56 * Z);
    g.globalAlpha = shown * 0.82;
    line(item.detail, 600, 30 * Z, y + 98 * Z);
    g.globalAlpha = 1;
  });
  screenTexture.needsUpdate = true;
};
return (t) => {
  const visible = t >= P.inAt;
  group.visible = visible;
  const rise = outCubic(span(t, P.inAt, 0.7));
  const pop = outBack(span(t, P.inAt, 0.7));
  let spin = 0;
  for (const at of P.spins) spin += inOut(span(t, at, 0.8)) * Math.PI * 2;
  group.position.y = (phone ? 0.05 : -0.3) - 1.3 * (1 - rise) + Math.sin(t * 1.7) * 0.05 * rise;
  group.scale.setScalar(0.55 + 0.45 * pop);
  group.rotation.y = phone ? -0.42 + 0.22 * Math.sin(t * 0.8) + spin : -0.6 + t * 0.45 + spin;
  group.rotation.x = phone ? 0.08 : 0.2;
  if (phone) drawScreen(t);
  let view = P.views[0];
  for (const item of P.views) if (t >= item.at) view = item;
  camera.position.set(0, view.close ? (phone ? 0.2 : 0.35) : 0.45, reach * (view.close ? (phone ? 0.6 : 0.74) : 1));
  camera.lookAt(0, view.close ? (phone ? 0.12 : 0.05) : -0.35, 0);
  present(scene, camera);
};`;
  const labels = [
    look.label ? `<div class="o3-l" id="${id}-l" style="top:${rise}px;font-size:${labelSize}px">${escapeHtml(look.label)}</div>` : "",
    look.sublabel ? `<div class="o3-u" id="${id}-u" style="top:${rise + Math.round(labelSize * 1.1) + 12}px">${escapeHtml(look.sublabel)}</div>` : "",
  ].join("");
  const css = `${BASE_CSS}
.o3-c{position:absolute;left:0;top:${full ? 0 : labelArea}px;width:${full ? ctx.width : WIDTH}px;height:${full ? ctx.height : canvas}px}
.o3-h{position:absolute;left:${safe.left}px;top:${picture.top}px;width:${across}px;height:${heading}px}
.o3-l{position:absolute;left:0;width:${across}px;text-align:center;font-weight:${heavy(theme, 800)};line-height:1.05;${caps(theme, false)}${theme.set.tracking ? `letter-spacing:${theme.set.tracking};` : ""}font-family:"${theme.type.display}";color:${theme.palette.ink}}
.o3-u{position:absolute;left:0;width:${across}px;text-align:center;font:${strong(theme, 600)} ${small}px/1.25 "${theme.type.body}";${theme.set.body ? "text-wrap:balance;" : ""}color:${theme.palette.muted}}`;
  const html = full
    ? `<div id="${id}-s"><canvas class="o3-c" id="${id}-c" width="${ctx.width}" height="${ctx.height}" ${CHROME}></canvas><div class="o3-h">${labels}</div></div>`
    : `<div id="${id}-s">${framed(ctx, `<canvas class="o3-c" id="${id}-c" width="${WIDTH}" height="${canvas}"></canvas>${labels}`)}</div>`;
  return { css, html, script: `${tl.script()}\n${threeScript(ctx, `${id}-c`, setup, view)}`, three: true, cameras: views.map((item) => item.at) };
}

export const object3d = defineScene({
  name: "object-3d",
  slots: ["full", "panel"],
  props: z.strictObject({
    shape: z.enum(["cube", "orb", "ring", "capsule"]).default("cube"),
    color: hex.optional(),
    label: text.optional(),
    sublabel: text.optional(),
    shots: Shots,
  }),
  cues: { in: { many: false, required: false }, spin: { many: true, required: false }, camera: { many: true, required: false } },
  box: (props, slot) => {
    if (slot === "full") return { width: 1, height: 1, textHeight: 0 };
    const { height, label } = areas(slot, props.label !== undefined || props.sublabel !== undefined);
    return { width: WIDTH, height, textHeight: Math.max(1, label) };
  },
  render: (props, ctx) =>
    renderObject(
      { shape: props.shape, color: props.color ?? ctx.theme.palette.concept, label: props.label, sublabel: props.sublabel, app: "", items: [], resting: 0, shots: props.shots },
      ctx,
      ctx.height >= 1920 ? "full" : "panel",
    ),
});

export const phone3d = defineScene({
  name: "phone-3d",
  slots: ["full", "panel"],
  props: z
    .strictObject({
      app: text,
      items: z.array(z.strictObject({ title: text, detail: z.string().default("") })).min(1).max(5),
      resting: z.int().min(0).default(0),
      color: hex.optional(),
      label: text.optional(),
      sublabel: text.optional(),
      shots: Shots,
    })
    .superRefine((props, ctx) => {
      if (props.resting > props.items.length) ctx.addIssue({ code: "custom", path: ["resting"], message: `is more than the ${props.items.length} items` });
    }),
  cues: { in: { many: false, required: false }, items: { many: true, required: false }, spin: { many: true, required: false }, camera: { many: true, required: false } },
  check: (props, counts) => tooMany("items", counts["items"] ?? 0, props.items.length - props.resting, "items left to show"),
  box: (props, slot) => {
    if (slot === "full") return { width: 1, height: 1, textHeight: 0 };
    const { height, label } = areas(slot, props.label !== undefined || props.sublabel !== undefined);
    return { width: WIDTH, height, textHeight: Math.max(1, label) };
  },
  render: (props, ctx) =>
    renderObject(
      { shape: "phone", color: props.color ?? ctx.theme.palette.concept, label: props.label, sublabel: props.sublabel, app: props.app, items: props.items, resting: props.resting, shots: props.shots },
      ctx,
      ctx.height >= 1920 ? "full" : "panel",
    ),
});
