import type { SceneContext } from "./types.ts";

const ADDONS = [
  "environments/RoomEnvironment.js",
  "geometries/RoundedBoxGeometry.js",
  "postprocessing/EffectComposer.js",
  "postprocessing/SSAARenderPass.js",
  "postprocessing/GTAOPass.js",
  "postprocessing/OutputPass.js",
  "postprocessing/Pass.js",
  "postprocessing/ShaderPass.js",
  "postprocessing/MaskPass.js",
  "shaders/CopyShader.js",
  "shaders/GTAOShader.js",
  "shaders/PoissonDenoiseShader.js",
  "shaders/OutputShader.js",
  "math/SimplexNoise.js",
  "lights/RectAreaLightUniformsLib.js",
  "lights/RectAreaLightTexturesLib.js",
  "loaders/GLTFLoader.js",
  "loaders/HDRLoader.js",
  "utils/BufferGeometryUtils.js",
  "utils/SkeletonUtils.js",
];

export const THREE_FILES: readonly string[] = ["build/three.module.js", "build/three.core.js", ...ADDONS.map((file) => `examples/jsm/${file}`)];

export const THREE_LOADER = `<script type="importmap">{"imports":{"three":"./assets/three/build/three.module.js","three/addons/":"./assets/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { SSAARenderPass } from "three/addons/postprocessing/SSAARenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
window.THREE = THREE;
window.THREE_ADDONS = { RoomEnvironment, RoundedBoxGeometry, EffectComposer, SSAARenderPass, GTAOPass, OutputPass, RectAreaLightUniformsLib, GLTFLoader, HDRLoader };
window.dispatchEvent(new Event("fenix-three"));
</script>`;

export interface Light {
  readonly color: string;
  readonly intensity: number;
  readonly size: readonly [number, number];
  readonly at: readonly [number, number, number];
}

export interface Rig {
  readonly environment: number;
  readonly world: number;
  readonly areas: readonly Light[];
  readonly sun: { readonly color: string; readonly intensity: number; readonly at: readonly [number, number, number] };
}

export const RIGS: Readonly<Record<"base" | "dark" | "light", Rig>> = {
  base: {
    environment: 0.4,
    world: 0.32,
    areas: [
      { color: "#fff1e0", intensity: 3.5, size: [1.2, 1.2], at: [-1.1, 1.6, 1.4] },
      { color: "#9fd4ff", intensity: 6, size: [0.6, 1.4], at: [1.5, 0.9, -1.3] },
      { color: "#ffffff", intensity: 1.8, size: [1.6, 1.0], at: [1.6, 0.3, 1.2] },
    ],
    sun: { color: "#fff4e6", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
  dark: {
    environment: 0.5,
    world: 0.36,
    areas: [
      { color: "#fff1e0", intensity: 3.5, size: [1.2, 1.2], at: [-1.1, 1.6, 1.4] },
      { color: "#9fd4ff", intensity: 16, size: [0.5, 1.6], at: [1.6, 0.8, -1.2] },
      { color: "#cfe4ff", intensity: 12, size: [0.5, 1.6], at: [-1.6, 0.7, -1.2] },
      { color: "#ffffff", intensity: 9, size: [2.0, 0.5], at: [0, 1.7, -1.5] },
      { color: "#ffffff", intensity: 2.2, size: [1.6, 1.0], at: [1.6, 0.3, 1.2] },
    ],
    sun: { color: "#fff4e6", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
  light: {
    environment: 0.6,
    world: 0.5,
    areas: [
      { color: "#fff6ec", intensity: 4, size: [1.4, 1.4], at: [-1.1, 1.6, 1.4] },
      { color: "#eef4ff", intensity: 6, size: [0.6, 1.4], at: [1.5, 0.9, -1.3] },
      { color: "#ffffff", intensity: 3, size: [1.6, 1.2], at: [1.6, 0.4, 1.2] },
    ],
    sun: { color: "#fffaf3", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
};

export const ENVIRONMENT = 1;

export const RIM = { color: "#eaf3ff", intensity: 14 } as const;

const HELPERS = `
const RIGS = ${JSON.stringify(RIGS)};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t, at, length) => clamp((t - at) / length);
const outBack = (x) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const outCubic = (x) => 1 - Math.pow(1 - x, 3);
const RIG = { size: 2 };
const seeded = (seed, build) => {
  const native = Math.random;
  let state = seed >>> 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return build();
  } finally {
    Math.random = native;
  }
};
const studio = async (THREE, renderer, scene, size = 2, rig = RIGS.base) => {
  RIG.size = size;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  if (!window.__fenixAreaLights) {
    window.THREE_ADDONS.RectAreaLightUniformsLib.init();
    window.__fenixAreaLights = true;
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sky = await new window.THREE_ADDONS.HDRLoader().loadAsync("assets/hdri/studio.hdr");
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(sky).texture;
  sky.dispose();
  scene.environmentIntensity = rig.environment * ${ENVIRONMENT};
  for (const item of rig.areas) {
    const light = new THREE.RectAreaLight(item.color, item.intensity, item.size[0] * size, item.size[1] * size);
    light.position.set(item.at[0] * size, item.at[1] * size, item.at[2] * size);
    light.lookAt(0, 0, 0);
    scene.add(light);
  }
  const sun = new THREE.DirectionalLight(rig.sun.color, rig.sun.intensity);
  sun.position.set(rig.sun.at[0] * size, rig.sun.at[1] * size, rig.sun.at[2] * size);
  sun.castShadow = true;
  const box = sun.shadow.camera;
  box.left = box.bottom = -size;
  box.right = box.top = size;
  box.near = 0.01 * size;
  box.far = 6 * size;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 10;
  sun.shadow.blurSamples = 20;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.002 * size;
  scene.add(sun);
};
const wrapUv = (THREE, mesh, map) => {
  if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();
  const position = mesh.geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  const point = new THREE.Vector3();
  const size = [0, 1, 2].map((k) => Math.max(1e-9, map.max[k] - map.min[k]));
  const middle = [0, 1, 2].map((k) => (map.max[k] + map.min[k]) / 2);
  const [ui, vi] = map.axis === 0 ? [2, 1] : map.axis === 1 ? [0, 2] : [0, 1];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const p = [point.x, point.y, point.z];
    if (map.wrap) {
      uv[i * 2] = Math.atan2(p[ui] - middle[ui], p[vi] - middle[vi]) / (Math.PI * 2) + 0.5;
      uv[i * 2 + 1] = (p[map.axis] - map.min[map.axis]) / size[map.axis];
    } else {
      const u = (p[ui] - map.min[ui]) / size[ui];
      const v = (p[vi] - map.min[vi]) / size[vi];
      uv[i * 2] = map.axis === 0 ? 1 - u : u;
      uv[i * 2 + 1] = map.axis === 1 ? 1 - v : v;
    }
  }
  if (map.wrap) {
    for (let i = 0; i < position.count; i += 3) {
      const us = [uv[i * 2], uv[i * 2 + 2], uv[i * 2 + 4]];
      if (Math.max(...us) - Math.min(...us) > 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0.5) uv[(i + k) * 2] += 1;
    }
  }
  mesh.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
};
const caster = (object) => {
  object.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return object;
};
const catcher = (THREE, size, y, opacity = 0.32) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
};
const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};
`;

export interface View {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function threeScript(ctx: SceneContext, canvasId: string, setup: string, view: View | null = null): string {
  return `(() => {
const START = ${ctx.start};
const LENGTH = ${ctx.duration};
${HELPERS}
const ready = new Promise((resolve, reject) => {
  const go = async () => {
    try {
      await document.fonts.ready;
      const THREE = window.THREE;
      const canvas = document.getElementById(${JSON.stringify(canvasId)});
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(canvas.width, canvas.height, false);
      const capture = Boolean(window.__HF_RENDER_CAPTURE_MODE || window.__HF_VIRTUAL_TIME__);
      let composer = null;
      const VIEW = ${JSON.stringify(view)};
      const aim = (camera) => {
        if (VIEW && !camera.userData.framed) {
          camera.setViewOffset(VIEW.width, VIEW.height, -VIEW.left, -VIEW.top, canvas.width, canvas.height);
          camera.userData.framed = true;
        }
        return camera;
      };
      const present = (scene, camera) => {
        aim(camera);
        if (!capture) {
          renderer.render(scene, camera);
          return;
        }
        if (!composer) {
          composer = seeded(7, () => {
            const A = window.THREE_ADDONS;
            const chain = new A.EffectComposer(renderer);
            const ssaa = new A.SSAARenderPass(scene, camera, 0x000000, 0);
            ssaa.sampleLevel = 4;
            ssaa.unbiased = true;
            chain.addPass(ssaa);
            const ao = new A.GTAOPass(scene, camera, canvas.width, canvas.height);
            ao.updateGtaoMaterial({ radius: 0.12 * RIG.size, distanceExponent: 1, thickness: 1, scale: 1 });
            ao.blendIntensity = 0.85;
            chain.addPass(ao);
            chain.addPass(new A.OutputPass());
            return chain;
          });
        }
        composer.render();
      };
      const render = await (async (THREE, renderer, W, H, present) => {
${setup}
      })(THREE, renderer, VIEW ? VIEW.width : canvas.width, VIEW ? VIEW.height : canvas.height, present);
      const draw = (time) => {
        const local = time - START;
        if (local < -0.1 || local > LENGTH + 0.1) return;
        render(clamp(local, 0, LENGTH));
      };
      window.addEventListener("hf-seek", (event) => draw(event.detail.time));
      draw(window.__hfThreeTime ?? START);
      resolve();
    } catch (error) {
      reject(error);
    }
  };
  if (window.THREE && window.THREE_ADDONS) void go();
  else window.addEventListener("fenix-three", () => void go(), { once: true });
});
const hf = (window.__hf = window.__hf || {});
(hf.buildReady = hf.buildReady || {})[${JSON.stringify(ctx.id)}] = ready;
})();`;
}
