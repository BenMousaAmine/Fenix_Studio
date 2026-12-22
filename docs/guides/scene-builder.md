# Scene builder: one scene for one video

You write `scenes/<name>.ts` in the project, for something the stage cannot do: a swarm, a wave, a wire that draws itself,
pages that fly. It belongs to this video only.

```ts
import { cue, defineScene, PlanError, threeScript, z } from "../../../kit/scene.ts";

export const scene = defineScene({
  name: "wave",
  slots: ["full"],
  props: z.strictObject({ count: z.int().min(10).max(4000).default(600) }),
  cues: { break: { many: false, required: true } },
  box: () => ({ width: 1, height: 1, textHeight: 0 }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const setup = `
const scene = new THREE.Scene();
await studio(THREE, renderer, scene, 2);
const camera = new THREE.PerspectiveCamera(28, W / H, 0.1, 100);
return (t) => {
  present(scene, camera);
};`;
    return {
      css: `.w-c{position:absolute;left:0;top:0;width:${ctx.width}px;height:${ctx.height}px}`,
      html: `<canvas class="w-c" id="${id}-c" width="${ctx.width}" height="${ctx.height}" data-layout-allow-safe-zone></canvas>`,
      script: threeScript(ctx, `${id}-c`, setup),
      three: true,
    };
  },
});
```

- `setup` is JavaScript that runs in the page. It has `THREE`, `renderer`, `W`, `H`, `studio`, `present`, `caster`, `catcher`,
  `clamp`, `span(t, at, length)`, `outCubic`, `outBack`, `inOut`, `seeded(seed, build)`. It returns a function that draws the
  scene at the time `t`, in seconds from its start.
- The same `t` must always give the same picture: no `Math.random()` outside `seeded`, no clock, nothing that adds up from one
  frame to the next. The frames are drawn in any order.
- Colours from `theme.palette` (`concept`, `loss`, `payoff`, `ink`, `surface`), `theme.ground`; never your own.
- Texts in HTML over the canvas, at least 44 px, inside `ctx.safe`. `ctx.duration` is the length, `cue(ctx, "break", 0)` a time.
- Many things of the same kind: one `THREE.InstancedMesh`.
- No comments in the code, no `any`, no packages.

Try it with a plan of your own, `scenes/try/plan.json`, that shows only that scene (`"use": "../<name>"`): build, check, look.
It is done when the check has no errors and the picture shows what was asked. Say in your notes its name, its props and its cues.
