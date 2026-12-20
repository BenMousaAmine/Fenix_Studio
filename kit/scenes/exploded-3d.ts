import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { Tone } from "../plan/schema.ts";
import { animator, BASE_CSS, cameraTimes, caps, cased, CHROME, cue, cueList, fitFont, heavy, round, strong, toneColor, tooMany, track, TYPE } from "./kit.ts";
import { surface, threeScript } from "./three.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const TITLE = 130;
const CHIP = 74;

const Props = z.strictObject({
  title: text.optional(),
  layers: z.array(z.strictObject({ label: text, tone: Tone.default("concept") })).min(2).max(5),
  shots: z.array(z.strictObject({ frame: z.enum(["wide", "part"]), layer: z.int().min(1).max(5).optional() })).min(1).max(8).optional(),
});

export const exploded3d = defineScene({
  name: "exploded-3d",
  slots: ["full"],
  props: Props,
  cues: { explode: { many: false, required: false }, highlights: { many: true, required: false }, camera: { many: true, required: false } },
  check: (props, counts) => tooMany("highlights", counts["highlights"] ?? 0, props.layers.length, "layers"),
  box: () => ({ width: 1, height: 1, textHeight: 0 }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const { picture, safe } = ctx;
    const across = safe.right - safe.left;
    const top = picture.top + (props.title ? TITLE : 0);
    const view = { left: picture.left, top, width: picture.right - picture.left, height: picture.bottom - top };
    const explode = cue(ctx, "explode", 0.4);
    const colors = props.layers.map((layer) => (layer.tone === "plain" ? theme.stage.plain : toneColor(theme, layer.tone)));
    const views = props.shots ? cameraTimes(props.shots.length, cueList(ctx, "camera")).map((at, i) => ({ at, layer: props.shots![i]!.frame === "part" ? Math.min(props.layers.length, props.shots![i]!.layer ?? 1) - 1 : null })) : [{ at: 0, layer: null }];
    const tl = animator(theme.motion);
    if (props.title) tl.fromTo(`#${id}-t`, { y: -24, opacity: 0 }, { y: 0, opacity: 1 }, Math.max(0, explode - 0.3), 0.35, "power3.out");
    const params = { colors, explode, highlights: cueList(ctx, "highlights"), labels: props.layers.map((_, i) => `${id}-l${i}`), frame: ctx.height, bottom: safe.bottom - 10, chip: CHIP, views };
    const setup = `
const P = ${JSON.stringify(params)};
const scene = new THREE.Scene();
await studio(THREE, renderer, scene, 3);
const n = P.colors.length;
const size = 1.9 + n * 0.62;
const wide = (size * W) / H;
const camera = aim(new THREE.OrthographicCamera(-wide / 2, wide / 2, size / 2, -size / 2, 0.1, 100));
camera.position.set(6, 4.8, 6);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld();
const RB = window.THREE_ADDONS.RoundedBoxGeometry;
const group = new THREE.Group();
group.scale.setScalar(Math.min(1.3, (wide * 0.92) / 3.3));
group.position.y = -0.06 * size;
scene.add(group);
const layers = P.colors.map((color) => {
  const material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), ${surface(theme, { metalness: 0.15, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 })}, emissive: new THREE.Color(color), emissiveIntensity: 0 });
  const mesh = caster(new THREE.Mesh(new RB(2.3, 0.2, 2.3, 4, 0.06), material));
  group.add(mesh);
  return mesh;
});
const labels = P.labels.map((label) => document.getElementById(label));
const lines = P.labels.map((label) => document.getElementById(label + "k"));
const point = new THREE.Vector3();
return (t) => {
  const gap = 0.26 + 0.6 * inOut(span(t, P.explode, 0.9));
  const lit = P.highlights.filter((at) => t >= at).length;
  group.rotation.y = 0.08 * Math.sin(t * 0.6);
  layers.forEach((mesh, i) => {
    const order = P.highlights[i];
    const lift = order == null ? 0 : 0.2 * outBack(span(t, order, 0.4));
    mesh.position.y = ((n - 1) / 2 - i) * gap + lift;
    mesh.material.emissiveIntensity = order == null ? 0 : 0.35 * span(t, order, 0.3);
  });
  let view = P.views[0];
  for (const item of P.views) if (t >= item.at) view = item;
  const lift = view.layer == null ? 0 : layers[view.layer].position.y * group.scale.y + group.position.y;
  camera.zoom = view.layer == null ? 1 : 1.7;
  camera.position.set(6, 4.8 + lift, 6);
  camera.lookAt(0, lift, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const wants = layers.map((mesh) => {
    mesh.getWorldPosition(point);
    point.project(camera);
    return ((1 - point.y) / 2) * P.frame - 4;
  });
  let limit = P.bottom;
  for (let i = n - 1; i >= 0; i--) {
    const label = labels[i];
    if (!label) continue;
    const tall = P.chip;
    const y = Math.min(wants[i], limit - tall);
    limit = y - 10;
    const appear = outCubic(span(t, P.explode + 0.25 + i * 0.1, 0.3));
    const dim = lit > 0 && !(P.highlights[i] != null && t >= P.highlights[i]) ? 0.45 : 1;
    label.style.transform = "translateY(" + y.toFixed(1) + "px)";
    label.style.opacity = String(appear * dim);
    const drop = Math.max(0, wants[i] + tall / 2 - (y + tall));
    lines[i].style.transform = "translateY(" + (y + tall).toFixed(1) + "px)";
    lines[i].style.height = drop.toFixed(1) + "px";
    lines[i].style.opacity = String(drop > 12 ? appear * dim : 0);
  }
  present(scene, camera);
};`;
    const labels = props.layers
      .map(
        (layer, i) =>
          `<i class="ex-k" id="${id}-l${i}k" style="background:${colors[i]}"></i><div class="ex-l" id="${id}-l${i}"><i style="background:${colors[i]}"></i><span>${escapeHtml(layer.label)}</span></div>`,
      )
      .join("");
    const title = props.title ? `<div class="ex-t" id="${id}-t">${escapeHtml(props.title)}</div>` : "";
    const css = `${BASE_CSS}
.ex-t{position:absolute;left:${safe.left}px;top:${picture.top}px;width:${across}px;height:${TITLE}px;display:flex;align-items:center;justify-content:center;white-space:nowrap;font:${heavy(theme, 800)} ${props.title ? Math.max(TYPE.label, fitFont(cased(theme, props.title), across, Math.round(84 * Math.min(1.3, theme.set.scale)), 0.66, theme.set.display)) : 84}px/1 "${theme.type.display}";color:${theme.palette.ink};${caps(theme)}letter-spacing:${track(theme, ".01em")}}
.ex-c{position:absolute;left:0;top:0;width:${ctx.width}px;height:${ctx.height}px}
.ex-l{position:absolute;left:${safe.left}px;top:0;max-width:${across}px;box-sizing:border-box;height:${CHIP}px;white-space:nowrap;padding:0 20px;border-radius:${round(theme, 14)}px;background:${theme.stage.chip[theme.mode]};display:flex;align-items:center;gap:16px;font:${strong(theme, 700)} ${TYPE.label}px/1.1 "${theme.type.body}";color:${theme.palette.ink};opacity:0}
.ex-l i{width:20px;height:20px;border-radius:${theme.shape.disc};flex:none}
.ex-k{position:absolute;left:${safe.left + 30}px;top:0;width:4px;height:0;border-radius:2px;opacity:0}`;
    const html = `<div id="${id}-s"><canvas class="ex-c" id="${id}-c" width="${ctx.width}" height="${ctx.height}" ${CHROME}></canvas>${title}${labels}</div>`;
    return { css, html, script: `${tl.script()}\n${threeScript(ctx, `${id}-c`, setup, view)}`, three: true, cameras: views.map((item) => item.at) };
  },
});
