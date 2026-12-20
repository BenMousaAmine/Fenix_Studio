import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, caps, cased, cue, fitFont, frames, framed, heavy, paint, round } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 768;
const HALF = WIDTH / 2;
const HEIGHT = 1100;
const KNOB = 770;
const TEXT_HEIGHT = 400;

export const comparison = defineScene({
  name: "comparison",
  slots: ["full"],
  props: z.strictObject({
    left: z.strictObject({ label: text, count: z.int().min(1).max(10) }),
    right: z.strictObject({ label: text }),
    stamp: text.optional(),
  }),
  cues: {
    split: { many: false, required: true },
    drop: { many: false, required: false },
    stamp: { many: false, required: false },
  },
  check: (props, counts) => ((counts["stamp"] ?? 0) > 0 && !props.stamp ? ['cue "stamp" needs the "stamp" prop'] : []),
  box: () => ({ width: WIDTH, height: HEIGHT, textHeight: TEXT_HEIGHT }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const f = (n: number): number => frames(ctx, n);
    const split = cue(ctx, "split", 0.5);
    const drop = cue(ctx, "drop", split + 0.1);
    const count = props.left.count;
    const { x, y, scale } = ctx.content;
    const divider = Math.round(x + HALF * scale);
    const blocks = Array.from(
      { length: count },
      (_, i) => `<div class="cp-blk" id="${id}-k${i}" style="left:${i % 2 ? HALF + 10 : HALF - 160}px;top:${100 + Math.floor(i / 2) * 176}px"></div>`,
    ).join("");
    const tickStart = HALF - ((count - 1) * 30 + 12) / 2;
    const ticks = Array.from({ length: count }, (_, i) => `<i style="left:${tickStart + i * 30}px"></i>`).join("");
    const room = theme.set.display ? HALF - 64 : HALF - 24;
    const leftSize = fitFont(cased(theme, props.left.label, false), room, Math.round(72 * theme.set.scale), 0.7, theme.set.display);
    const rightSize = fitFont(cased(theme, props.right.label, false), room, Math.round(72 * theme.set.scale), 0.7, theme.set.display);
    const stampSize = props.stamp ? fitFont(cased(theme, props.stamp, false), HALF - 80, Math.round(52 * Math.min(1.3, theme.set.scale)), 0.72, theme.set.display) : 52;

    const tl = animator(theme.motion);
    tl.set(`#${id}-bg`, { clipPath: "inset(0px 0px 0px 1080px)" }, 0);
    tl.set(`#${id}-bin`, { clipPath: `inset(-1000px 0px -200px ${WIDTH}px)` }, 0);
    tl.set(`#${id}-dv`, { x: 1140 }, 0);
    tl.set(`#${id}-ain`, { x: 0 }, 0);
    tl.set(`#${id}-big`, { y: -1400 }, 0);
    tl.set(`#${id}-tick`, { scaleY: 0, transformOrigin: "50% 100%" }, 0);
    if (props.stamp) tl.set(`#${id}-st`, { opacity: 0, scale: 1.7 }, 0);
    for (let i = 0; i < count; i++) {
      tl.fromTo(`#${id}-k${i}`, { y: 0 }, { y: i % 2 ? -8 : 8 }, (i % 3) * f(1), 0.55, "sine.inOut", { yoyo: true, repeat: 2 });
    }
    const wipe = Math.max(0, split - f(2));
    tl.fromTo(`#${id}-bg`, { clipPath: "inset(0px 0px 0px 1080px)" }, { clipPath: `inset(0px 0px 0px ${divider}px)` }, wipe, 0.34, "sine.inOut");
    tl.fromTo(`#${id}-bin`, { clipPath: `inset(-1000px 0px -200px ${WIDTH}px)` }, { clipPath: `inset(-1000px 0px -200px ${HALF}px)` }, wipe, 0.34, "sine.inOut");
    tl.fromTo(`#${id}-dv`, { x: 1140 }, { x: divider - 3 }, wipe, 0.34, "sine.inOut");
    tl.fromTo(`#${id}-ain`, { x: 0 }, { x: -HALF / 2 }, wipe, 0.34, "sine.inOut");
    const fall = Math.max(0, drop - 0.18);
    tl.fromTo(`#${id}-big`, { y: -1400 }, { y: 0 }, fall, drop - fall, "power4.in");
    tl.fromTo(`#${id}-big`, { scaleY: 0.9, scaleX: 1.05, transformOrigin: "50% 100%" }, { scaleY: 1, scaleX: 1 }, drop, 0.3, "back.out(3)");
    const shake: readonly (readonly [number, number])[] = [[-14, 10], [11, -8], [-7, 6], [4, -3], [0, 0]];
    shake.forEach(([dx, dy], j) => {
      const [px, py] = j === 0 ? [0, 0] : (shake[j - 1] ?? [0, 0]);
      tl.fromTo(`#${id}-sh`, { x: px, y: py }, { x: dx, y: dy }, drop + j * f(2), f(2), "none");
    });
    tl.fromTo(`#${id}-tick`, { scaleY: 0 }, { scaleY: 1 }, drop, 0.2, "back.out(2)");
    const stampAt = ctx.cues["stamp"]?.[0];
    if (props.stamp && stampAt !== undefined) {
      tl.fromTo(`#${id}-st`, { opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1 }, Math.max(0, stampAt - f(3)), f(3), "power4.in");
    }

    const bar = theme.mode === "light" ? p.ink : "#fff";
    const css = `${BASE_CSS}
.cp-sh,.cp-bg,.cp-ain,.cp-bin{position:absolute;left:0;top:0;width:100%;height:100%}
.cp-bg{background:${theme.shape.gloss ? `radial-gradient(circle at 75% 30%,color-mix(in srgb,${p.loss} 18%,transparent),transparent 50%),` : ""}${theme.versus}}
.cp-lab{position:absolute;top:0;font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};line-height:1;${caps(theme, false)}text-align:center;white-space:nowrap}
.cp-ain .cp-lab{left:0;width:${WIDTH}px;color:${p.concept}}
.cp-bin .cp-lab{left:${HALF}px;width:${HALF}px;color:${p.loss}}
.cp-blk{position:absolute;width:150px;height:150px;border-radius:${round(theme, 18)}px;background:${paint(theme, p.concept, 70)};box-shadow:${theme.shape.cast?.(0.3) ?? `0 10px 24px color-mix(in srgb,${p.concept} 25%,transparent)`}}
.cp-base{position:absolute;top:1090px;height:6px;border-radius:3px;background:${p.edge}}
.cp-ticks i{position:absolute;top:1000px;width:12px;height:80px;border-radius:${round(theme, 6)}px;background:${p.concept}}
.cp-big{position:absolute;left:${HALF + 42}px;top:100px;width:300px;height:900px;border-radius:${round(theme, 24)}px;background:${paint(theme, p.loss, 75)};box-shadow:${theme.shape.cast?.(0.5) ?? `inset 0 -20px 0 rgba(0,0,0,.25),0 30px 70px color-mix(in srgb,${p.loss} 45%,transparent)`}}
.cp-st{position:absolute;left:${HALF}px;top:290px;width:${HALF}px;height:100px;display:flex;align-items:center;justify-content:center}
.cp-stamp{font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};line-height:1;${caps(theme, false)}color:${theme.on.stamp};border:6px solid ${theme.on.stamp};border-radius:${round(theme, 14)}px;padding:12px 18px;${theme.shape.gloss ? "background:rgba(11,15,23,.35);" : ""}transform:rotate(${-8 * Math.min(1, theme.shape.tilt)}deg);white-space:nowrap}
.cp-tick{position:absolute;left:${WIDTH - 30}px;top:830px;width:24px;height:250px;border-radius:${round(theme, 12)}px;background:${p.loss}}
.cp-dv{position:absolute;left:0;top:0;width:6px;height:1920px;background:${bar}${theme.shape.glow ? `;box-shadow:0 0 24px ${theme.mode === "light" ? "rgba(32,38,50,.2)" : "rgba(255,255,255,.5)"}` : ""}}
.cp-dv b{position:absolute;left:-45px;width:96px;height:96px;border-radius:${theme.shape.disc};background:${bar};color:${theme.ground};${theme.set.body ? "white-space:nowrap;" : ""}font:800 ${theme.set.body ? 44 : 54}px/96px "${theme.type.body}";text-align:center}`;
    const stamp = props.stamp
      ? `<div class="cp-st" id="${id}-st"><div class="cp-stamp" style="font-size:${stampSize}px">${escapeHtml(props.stamp)}</div></div>`
      : "";
    const body = `<div class="cp-ain" id="${id}-ain"><div class="cp-lab" style="font-size:${leftSize}px">${escapeHtml(props.left.label)}</div>${blocks}<div class="cp-base" style="left:${HALF - 160}px;width:320px"></div><div class="cp-ticks">${ticks}</div></div><div class="cp-bin" id="${id}-bin"><div class="cp-lab" style="font-size:${rightSize}px">${escapeHtml(props.right.label)}</div><div class="cp-big" id="${id}-big"></div>${stamp}<div class="cp-base" style="left:${HALF + 42}px;width:300px"></div><i class="cp-tick" id="${id}-tick"></i></div>`;
    const knob = Math.round(y + KNOB * scale);
    const html = `<div id="${id}-s"><div class="cp-sh" id="${id}-sh"><div class="cp-bg" id="${id}-bg"></div>${framed(ctx, body)}<div class="cp-dv" id="${id}-dv" data-layout-ignore><b style="top:${knob}px">‹ ›</b></div></div></div>`;
    return { css, html, script: tl.script() };
  },
});
