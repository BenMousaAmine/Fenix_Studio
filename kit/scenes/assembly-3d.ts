import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { arrange, pose, type MotionInput } from "./assembly-motion.ts";
import type { Theme } from "../theme/theme.ts";
import { BASE_CSS, cameraTimes, caps, cased, CHROME, cueList, fitFont, heavy, round, strong, textWidth, tooMany } from "./kit.ts";
import { finishOf, stageFor, type Finish } from "./materials.ts";
import { ENVIRONMENT, RIM, threeScript } from "./three.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const TITLE = 130;
const LABEL = 44;
const CHIP = 74;

function chipWidth(label: string, theme: Theme): number {
  if (theme.set.body) return Math.ceil(textWidth(label, theme.set.body) * LABEL) + 48;
  return Math.ceil([...label].reduce((sum, c) => sum + (/[\p{Lu}mw@%&]/u.test(c) ? 0.8 : 0.56), 0) * LABEL) + 44;
}

const tallOf = (lines: number): number => CHIP + Math.round(LABEL * 1.1) * (lines - 1);

export function chipLines(label: string, theme: Theme, room: number): readonly string[] {
  const words = label.split(" ");
  if (chipWidth(label, theme) <= room || words.length < 2) return [label];
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const widest = (lines: readonly string[]): number => Math.max(...lines.map((line) => chipWidth(line, theme)));
  return splits.reduce((best, lines) => (widest(lines) < widest(best) ? lines : best));
}

export function floorScript(theme: Theme): string {
  const { floor, floorColor } = theme.stage;
  if (floor === "none") return "";
  if (floor === "disc") {
    return `
const slab = P.spec.radius * 0.09;
const plate = new THREE.Mesh(new THREE.CylinderGeometry(P.spec.radius * 1.16, P.spec.radius * 1.2, slab, 128), new THREE.MeshStandardMaterial({ color: new THREE.Color(${JSON.stringify(floorColor)}), metalness: 0, roughness: 0.92 }));
plate.position.z = -slab / 2 - P.spec.radius * 0.002;
plate.rotation.x = Math.PI / 2;
plate.castShadow = plate.receiveShadow = true;
ground.add(plate);
const under = catcher(THREE, P.spec.radius * 14, 0, ${theme.stage.shadow[theme.mode]});
under.rotation.x = 0;
under.position.z = -slab - P.spec.radius * 0.004;
ground.add(under);
const top = new THREE.Mesh(new THREE.CircleGeometry(P.spec.radius * 1.155, 128), new THREE.ShadowMaterial({ opacity: ${theme.stage.shadow[theme.mode]} }));
top.position.z = -P.spec.radius * 0.001;
top.receiveShadow = true;
ground.add(top);
ground.material.opacity = 0;
ground.receiveShadow = false;`;
  }
  return `
const sheet = document.createElement("canvas");
sheet.width = sheet.height = 2048;
{
  const g = sheet.getContext("2d");
  g.strokeStyle = ${JSON.stringify(floorColor)};
  for (let i = 0; i <= 48; i++) {
    const at = 1 + (i * 2046) / 48;
    g.globalAlpha = i % 4 === 0 ? 0.85 : 0.32;
    g.lineWidth = i % 4 === 0 ? 4 : 2;
    g.beginPath();
    g.moveTo(at, 0);
    g.lineTo(at, 2048);
    g.moveTo(0, at);
    g.lineTo(2048, at);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-in";
  const fade = g.createRadialGradient(1024, 1024, 100, 1024, 1024, 1000);
  fade.addColorStop(0, "rgba(0,0,0,.75)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 2048, 2048);
}
const lines = new THREE.CanvasTexture(sheet);
lines.colorSpace = THREE.SRGBColorSpace;
lines.anisotropy = 16;
const board = new THREE.Mesh(new THREE.PlaneGeometry(P.spec.radius * 6, P.spec.radius * 6), new THREE.MeshBasicMaterial({ map: lines, transparent: true, depthWrite: false, toneMapped: false }));
board.position.z = -P.spec.radius * 0.004;
ground.add(board);`;
}

const Props = z.strictObject({
  model: text,
  title: text.optional(),
  steps: z
    .array(
      z.strictObject({
        parts: z.array(text).min(1),
        label: text.optional(),
        direction: z.tuple([z.number(), z.number(), z.number()]).optional(),
        distance: z.number().positive().max(4).optional(),
      }),
    )
    .min(1)
    .max(8),
  shots: z
    .array(
      z.strictObject({
        frame: z.enum(["wide", "part", "top", "low", "profile"]),
        parts: z.array(text).min(1).optional(),
        move: z.enum(["cut", "dolly", "orbit", "rise", "hold"]).default("cut"),
        fill: z.number().min(0.4).max(1).optional(),
      }),
    )
    .min(1)
    .max(12)
    .optional(),
  stage: z.enum(["auto", "dark", "light"]).default("auto"),
  spin: z.number().min(-1).max(1).default(0.16),
  angle: z.number().min(-360).max(360).default(37),
  tilt: z.number().min(0).max(80).default(23),
  zoom: z.number().min(0.6).max(1.5).default(1),
});

export const assembly3d = defineScene({
  name: "assembly-3d",
  slots: ["full"],
  props: Props,
  cues: {
    steps: { many: true, required: false },
    explode: { many: false, required: false },
    labels: { many: true, required: false },
    assemble: { many: false, required: false },
    camera: { many: true, required: false },
  },
  check: (props, counts) => [
    ...tooMany("steps", counts["steps"] ?? 0, props.steps.length, "steps"),
    ...tooMany("labels", counts["labels"] ?? 0, props.steps.length, "steps"),
    ...tooMany("camera", counts["camera"] ?? 0, props.shots?.length ?? 0, "shots"),
    ...(props.shots && (counts["camera"] ?? 0) < props.shots.length - 1 ? [`"shots" has ${props.shots.length} shots: give "camera" a time for each one (the first may be left out and starts at 0)`] : []),
    ...(props.shots ?? []).flatMap((shot, i) => (shot.frame === "part" && !shot.parts ? [`shots[${i}]: a "part" shot needs "parts"`] : [])),
  ],
  box: () => ({ width: 1, height: 1, textHeight: 0 }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const model = ctx.models?.get(props.model);
    if (!model) throw new Error(`assembly-3d: model "${props.model}" was not loaded`);
    const frameWidth = ctx.width;
    const frameHeight = ctx.height;
    const { picture, safe } = ctx;
    const upper = picture.top + (props.title ? TITLE : 0);
    const lower = picture.bottom;
    const half = (lower - upper) / 2;
    const wide = (picture.right - picture.left) / 2;
    const motionInput = {
      manifest: model.manifest,
      steps: props.steps,
      duration: ctx.duration,
      cues: {
        steps: cueList(ctx, "steps"),
        explode: ctx.cues["explode"]?.[0] ?? null,
        assemble: ctx.cues["assemble"]?.[0] ?? null,
        labels: cueList(ctx, "labels"),
      },
      frame: {
        width: frameWidth,
        height: frameHeight,
        center: [(picture.left + picture.right) / 2, (upper + lower) / 2],
        assembled: [wide * 0.92 * props.zoom, half * 0.92 * props.zoom],
        exploded: [wide * 0.94 * props.zoom, half * 0.96 * props.zoom],
        safe: [safe.left, upper, safe.right, safe.bottom],
      },
      shots: props.shots ? cameraTimes(props.shots.length, cueList(ctx, "camera")).map((at, i) => ({ at, frame: props.shots![i]!.frame, parts: props.shots![i]!.parts, move: props.shots![i]!.move, fill: props.shots![i]!.fill })) : undefined,
      spin: props.spin,
      azimuth: props.angle === 37 ? undefined : (props.angle * Math.PI) / 180,
      elevation: props.tilt === 23 ? undefined : (props.tilt * Math.PI) / 180,
    } satisfies MotionInput;
    const chips = props.steps.map((step) => (step.label ? chipLines(step.label, theme, safe.right - safe.left) : null));
    const { spec, callouts } = arrange(
      motionInput,
      chips.map((lines) => (lines ? ([Math.max(...lines.map((line) => chipWidth(line, theme))), tallOf(lines.length)] as const) : null)),
      [safe.left, upper, safe.right, safe.bottom],
    );
    const material = Object.fromEntries(model.manifest.parts.map((part) => [part.name, part.material]));
    const textures = Object.fromEntries(model.manifest.parts.flatMap((part) => (part.texture ? [[part.name, { url: `${model.url.replace(/\.glb$/, "-textures")}/${part.texture.file.split("/").pop()}`, axis: part.texture.axis, wrap: part.texture.wrap, min: part.min, max: part.max }]] : [])));
    const finishes: Record<string, Finish> = Object.fromEntries([...new Set(Object.values(material))].map((name) => [name, finishOf(name)]));
    const under = (opened: boolean): number =>
      Math.min(...spec.groups.map((group) => group.center[1] - group.half[1] + (opened ? group.offset[1] : 0))) - spec.radius * 0.1 - spec.center[1];
    const floor = [under(false), Math.min(under(false), under(true))];
    const stage = props.stage !== "auto" ? props.stage : theme.stage.follows === "look" ? theme.mode : stageFor(model.manifest.parts);
    const rig = theme.stage.rigs[stage];
    const finished = ctx.finish !== undefined;
    const params = {
      spec,
      url: model.url,
      material,
      finishes,
      floor,
      stage,
      finished,
      callouts,
      labels: props.steps.map((_, i) => `${id}-l${i}`),
      textures,
      rim: RIM,
      edge: RIM.intensity,
      reach: spec.radius * 1.5,
    };
    const setup = `
const P = ${JSON.stringify(params)};
const pose = ${pose.toString()};
const FW = P.spec.frame[0];
const FH = P.spec.frame[1];
const scene = new THREE.Scene();
await studio(THREE, renderer, scene, P.spec.radius * 1.6, RIGS[P.stage]);
const camera = new THREE.PerspectiveCamera(P.spec.camera.fov, FW / FH, P.spec.camera.near, P.spec.camera.far);
camera.setViewOffset(FW, FH, -P.spec.camera.shift[0], -P.spec.camera.shift[1], FW, FH);
const C = P.spec.center;
const holder = new THREE.Group();
scene.add(holder);
const groups = P.spec.groups.map(() => []);
{
  const gltf = await new window.THREE_ADDONS.GLTFLoader().loadAsync(P.url);
  gltf.scene.updateMatrixWorld(true);
  const mats = {};
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false });
  for (const [key, f] of Object.entries(P.finishes)) {
    mats[key] = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(f.color),
      metalness: f.metalness,
      roughness: f.roughness,
      clearcoat: f.clearcoat ?? 0,
      clearcoatRoughness: f.clearcoatRoughness ?? 0,
      transmission: f.transmission ?? 0,
      ior: f.ior ?? 1.5,
      thickness: f.transmission ? P.spec.radius * 0.02 : 0,
    });
  }
  const painted = {};
  for (const [name, map] of Object.entries(P.textures)) {
    const image = await new THREE.TextureLoader().loadAsync(map.url);
    image.colorSpace = THREE.SRGBColorSpace;
    image.wrapS = image.wrapT = THREE.RepeatWrapping;
    image.anisotropy = 8;
    painted[name] = mats[P.material[name]].clone();
    painted[name].color.set("#ffffff");
    painted[name].map = image;
  }
  P.spec.groups.forEach((group, i) => {
    for (const name of group.parts) {
      const object = gltf.scene.getObjectByName(name);
      if (!object) continue;
      holder.attach(object);
      const map = P.textures[name];
      object.traverse((node) => {
        if (node.isMesh) {
          if (map && !P.finished) wrapUv(THREE, node, map);
          node.material = P.finished ? ghost : map ? painted[name] : mats[P.material[name]];
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      groups[i].push({ object, base: object.position.clone() });
    }
  });
  holder.position.set(-C[0], -C[1], -C[2]);
}
const ground = catcher(THREE, P.spec.radius * 14, P.floor[0], ${theme.stage.shadow[stage]});
scene.add(ground);${floorScript(theme)}
const edge = new THREE.RectAreaLight(P.rim.color, 0, P.spec.radius * 0.9, P.spec.radius * 1.6);
scene.add(edge);
const side = new THREE.Vector3();
const labels = P.labels.map((label) => [document.getElementById(label), document.getElementById(label + "k"), document.getElementById(label + "d")]);
const point = new THREE.Vector3();
return (t) => {
  const now = pose(P.spec, t);
  camera.position.set(now.camera.position[0], now.camera.position[1], now.camera.position[2]);
  camera.lookAt(now.camera.target[0], now.camera.target[1], now.camera.target[2]);
  edge.intensity = now.close ? P.edge : 0;
  if (now.close) {
    side.set(now.camera.position[0] - now.camera.target[0], 0, now.camera.position[2] - now.camera.target[2]).normalize();
    edge.position.set(now.camera.target[0] - side.z * P.reach - side.x * P.reach * 0.6, now.camera.target[1] + P.reach * 0.7, now.camera.target[2] + side.x * P.reach - side.z * P.reach * 0.6);
    edge.lookAt(now.camera.target[0], now.camera.target[1], now.camera.target[2]);
  }
  camera.updateMatrixWorld();
  ground.position.y = P.floor[0] + (P.floor[1] - P.floor[0]) * now.opened;
  groups.forEach((items, i) => {
    const offset = now.offsets[i];
    for (const item of items) {
      item.object.position.set(item.base.x + offset[0], item.base.y + offset[1], item.base.z + offset[2]);
      item.object.visible = now.visible[i] > 0;
    }
  });
  P.callouts.forEach((callout, i) => {
    const [label, line, dot] = labels[i];
    if (!callout || !label) return;
    const alpha = P.spec.steps[i].groups.some((k) => now.visible[k] === 0) ? 0 : now.labels[i];
    label.style.opacity = line.style.opacity = dot.style.opacity = String(alpha);
    if (alpha <= 0.001) return;
    const group = P.spec.groups[callout.lead];
    const offset = now.offsets[callout.lead];
    point.set(group.center[0] - C[0] + offset[0], group.center[1] - C[1] + offset[1], group.center[2] - C[2] + offset[2]).project(camera);
    if (point.z > 1) { label.style.opacity = line.style.opacity = dot.style.opacity = "0"; return; }
    const px = ((point.x + 1) / 2) * FW;
    const py = ((1 - point.y) / 2) * FH;
    const over = px > callout.x + 14 && px < callout.x + callout.w - 14;
    const sx = over ? px : px > callout.x + callout.w / 2 ? callout.x + callout.w : callout.x;
    const sy = over ? (py > callout.y ? callout.y + callout.h : callout.y) : clamp(py, callout.y + 12, callout.y + callout.h - 12);
    line.style.width = Math.hypot(px - sx, py - sy).toFixed(1) + "px";
    line.style.transform = "translate(" + sx.toFixed(1) + "px," + (sy - 1).toFixed(1) + "px) rotate(" + Math.atan2(py - sy, px - sx).toFixed(4) + "rad)";
    dot.style.transform = "translate(" + (px - 7).toFixed(1) + "px," + (py - 7).toFixed(1) + "px)";
  });
  present(scene, camera);
};`;
    const ink = theme.stage.ink[stage];
    const chip = theme.stage.chip[stage];
    const pointer = theme.stage.follows === "look" && theme.set.body && stage !== theme.mode ? ink : theme.palette.concept;
    const css = `${BASE_CSS}
.as-bg{position:absolute;left:0;top:0;width:${frameWidth}px;height:${frameHeight}px;background:${theme.stage.backdrop[stage]}}
.as-c{position:absolute;left:0;top:0;width:${frameWidth}px;height:${frameHeight}px}
.as-o{position:absolute;left:0;top:0;width:${frameWidth}px;height:${frameHeight}px;pointer-events:none}
.as-l{position:absolute;left:0;top:0;opacity:0;white-space:nowrap;box-sizing:border-box;height:${CHIP}px;display:flex;align-items:center;justify-content:center;border-radius:${round(theme, 14)}px;background:${chip};font:${strong(theme, 700)} ${LABEL}px/1.1 "${theme.type.body}";color:${ink}}
.as-k{position:absolute;left:0;top:0;height:${theme.set.body ? 4 : 2}px;background:${pointer};transform-origin:0 50%;opacity:0}
.as-d{position:absolute;left:0;top:0;width:14px;height:14px;border-radius:${theme.shape.disc};background:${pointer};box-shadow:0 0 0 5px ${pointer}44;opacity:0}
.as-t{position:absolute;left:${safe.left}px;top:${picture.top}px;width:${safe.right - safe.left}px;height:${TITLE}px;display:flex;align-items:center;white-space:nowrap;font:${heavy(theme, 800)} ${props.title ? Math.max(LABEL, fitFont(cased(theme, props.title, false), safe.right - safe.left, Math.round(72 * Math.min(1.3, theme.set.scale)), 0.62, theme.set.display)) : 72}px/1.05 "${theme.type.display}";${caps(theme, false)}color:${ink}}`;
    const surface = finished
      ? `<canvas class="as-c" id="${id}-c" width="${frameWidth}" height="${frameHeight}" ${CHROME}></canvas><video id="${id}-v" class="clip as-c" src="${ctx.finish}" data-start="0" data-duration="${ctx.duration}" data-track-index="0" muted playsinline ${CHROME}></video>`
      : `<canvas class="as-c" id="${id}-c" width="${frameWidth}" height="${frameHeight}" ${CHROME}></canvas>`;
    const labels = props.steps
      .map((step, i) => {
        const callout = callouts[i];
        if (!step.label || !callout) return "";
        const at = `left:${callout.x.toFixed(1)}px;top:${callout.y.toFixed(1)}px;width:${callout.w}px${callout.h === CHIP ? "" : `;height:${callout.h}px;text-align:center`}`;
        return `<div class="as-k" id="${id}-l${i}k"></div><i class="as-d" id="${id}-l${i}d"></i><div class="as-l" id="${id}-l${i}" style="${at}">${(chips[i] ?? [step.label]).map(escapeHtml).join("<br>")}</div>`;
      })
      .join("");
    const title = props.title ? `<div class="as-t">${escapeHtml(props.title)}</div>` : "";
    const html = `<div id="${id}-s"><div class="as-bg" ${CHROME}></div>${surface}${title}<div class="as-o">${labels}</div></div>`;
    const motion = JSON.stringify({ spec, glb: model.url, material, finishes, textures, environment: rig.environment * ENVIRONMENT, rig, rim: { ...RIM, reach: spec.radius * 1.5, size: [spec.radius * 0.9, spec.radius * 1.6] }, width: frameWidth, height: frameHeight, fps: ctx.fps });
    return {
      css,
      html,
      script: threeScript(ctx, `${id}-c`, setup),
      three: true,
      cameras: spec.shots.map((shot) => shot.at),
      files: new Map([[`motion/${id}.json`, motion]]),
    };
  },
});
