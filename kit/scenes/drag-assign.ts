import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, cast, CHECK_SVG, cue, framed, lines, round, strong, fitFont, fitLines, heavy } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 780;
const HEIGHT = 560;
const COLUMN = 380;
const SHIFT = WIDTH - COLUMN;

const CURSOR =
  '<svg viewBox="0 0 24 24"><path d="M5 3 L5 19 L9 15 L12 22 L15 20.5 L11.5 14 L18 14 Z" fill="#ffffff" stroke="#141414" stroke-width="1.4" stroke-linejoin="round"/></svg>';

export const dragAssign = defineScene({
  name: "drag-assign",
  slots: ["panel"],
  props: z.strictObject({
    from: z.strictObject({ label: text, people: z.int().min(1).max(6).default(5) }),
    to: z.strictObject({ label: text }),
    card: z.strictObject({ tag: text, title: text }),
  }),
  cues: {
    grab: { many: false, required: true },
    drop: { many: false, required: true },
  },
  box: () => ({ width: WIDTH, height: HEIGHT, textHeight: HEIGHT }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const grab = cue(ctx, "grab", 0.4);
    const drop = Math.max(cue(ctx, "drop", grab + 0.7), grab + 0.3);
    const people = Array.from({ length: Math.min(3, props.from.people) }, (_, i) => `<i style="background:${p.people[i % p.people.length] ?? p.concept}"></i>`).join("");

    const tl = animator(theme.motion);
    tl.set(`#${id}-bug`, { x: 0, y: 0, rotation: 0, scale: 1 }, 0);
    tl.set(`#${id}-ok`, { scale: 0, opacity: 0 }, 0);
    tl.set(`#${id}-on`, { opacity: 0 }, 0);
    tl.set(`#${id}-sk`, { y: 0 }, 0);
    tl.fromTo(`#${id}-cur`, { x: WIDTH - 20, y: HEIGHT, scale: 1 }, { x: 250, y: 200 }, 0, grab, "power3.out");
    tl.fromTo(`#${id}-cur`, { scale: 1 }, { scale: 0.84 }, grab, 0.08);
    tl.fromTo(`#${id}-bug`, { scale: 1, rotation: 0 }, { scale: 1.06, rotation: 4 }, grab + 0.06, 0.16);
    const carry = grab + 0.12;
    const mid = carry + (drop - carry) / 2;
    tl.fromTo(`#${id}-bug`, { x: 0 }, { x: SHIFT }, carry, drop - carry, "power3.inOut");
    tl.fromTo(`#${id}-cur`, { x: 250 }, { x: 250 + SHIFT }, carry, drop - carry, "power3.inOut");
    tl.fromTo(`#${id}-bug`, { y: 0 }, { y: -60 }, carry, mid - carry);
    tl.fromTo(`#${id}-bug`, { y: -60 }, { y: 0 }, mid, drop - mid, "power2.in");
    tl.fromTo(`#${id}-cur`, { y: 200 }, { y: 140 }, carry, mid - carry);
    tl.fromTo(`#${id}-cur`, { y: 140 }, { y: 200 }, mid, drop - mid, "power2.in");
    tl.fromTo(`#${id}-bug`, { rotation: 4, scale: 1.06 }, { rotation: 0, scale: 1 }, drop, 0.28, "back.out(2.2)");
    tl.fromTo(`#${id}-cur`, { scale: 0.84 }, { scale: 1 }, drop, 0.1);
    tl.fromTo(`#${id}-cur`, { x: 250 + SHIFT, y: 200 }, { x: WIDTH - 20, y: HEIGHT - 90 }, drop + 0.2, 0.4, "power2.inOut");
    tl.fromTo(`#${id}-on`, { opacity: 0 }, { opacity: 1 }, drop, 0.16);
    tl.fromTo(`#${id}-ok`, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1 }, drop + 1 / ctx.fps, 0.26, "back.out(2.4)");
    tl.fromTo(`#${id}-sk`, { y: 0 }, { y: -214 }, drop + 0.1, 0.32);

    const css = `${BASE_CSS}
.da-h{position:absolute;z-index:4;top:0;width:${COLUMN}px;height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 14px}
.da-h span{font:${strong(theme, 800)} 48px/1 "${theme.type.body}";color:${p.ink};white-space:nowrap}
.da-av{display:flex}
.da-av i{display:block;width:40px;height:40px;border-radius:${theme.shape.disc};border:4px solid ${theme.ground};margin-left:-24px}
.da-col{position:absolute;top:80px;width:${COLUMN}px;height:${HEIGHT - 80}px;border-radius:${round(theme, 30)}px;background:color-mix(in srgb,${p.surface} 55%,transparent);border:2px solid ${p.edge}}
.da-col.dz{border:3px dashed color-mix(in srgb,${p.muted} 45%,transparent);background:color-mix(in srgb,${p.surface} 30%,transparent)}
.da-col.on{border:4px solid ${p.concept};background:color-mix(in srgb,${p.concept} 8%,transparent)${theme.shape.glow ? `;box-shadow:0 0 40px color-mix(in srgb,${p.concept} 25%,transparent)` : ""}}
.da-sks{position:absolute;left:0;top:0;width:${COLUMN}px;height:${HEIGHT}px}
.da-sk{position:absolute;left:20px;width:340px;height:112px;border-radius:${round(theme, 24)}px;background:${p.surface};border:2px solid ${p.edge}}
.da-sk b{position:absolute;left:26px;height:20px;border-radius:${round(theme, 10)}px;background:${p.edge}}
.da-sk b:nth-child(1){top:28px;width:220px}
.da-sk b:nth-child(2){top:64px;width:150px}
.da-sk i{position:absolute;right:24px;top:28px;width:38px;height:38px;border-radius:${theme.shape.disc};background:color-mix(in srgb,${p.muted} 60%,${p.edge})}
.da-bug{position:absolute;left:20px;top:104px;width:340px;height:236px;border-radius:${round(theme, 24)}px;background:${p.ink};box-shadow:${cast(theme, "0 24px 50px", 0.45)};padding:24px 26px}
.da-tag{display:inline-block;font:${strong(theme, 700)} 46px/1 "${theme.type.mono}";color:${theme.on.tag};background:${p.loss};border-radius:${round(theme, 10)}px;padding:7px 12px}
.da-t{font:${theme.set.display ? heavy(theme, 800) : 800} ${theme.set.display ? fitLines(props.card.title, 284, Math.round(46 * Math.min(1.12, theme.set.scale)), 2, theme.set.display) : 46}px/1.1 "${theme.set.display ? theme.type.display : theme.type.body}";color:${theme.ground};margin-top:16px}
.da-ok{position:absolute;right:-18px;top:-18px;width:64px;height:64px;border-radius:${theme.shape.disc};background:${p.concept};box-shadow:0 8px 20px rgba(0,0,0,.35)}
.da-ok svg{position:absolute;left:9px;top:9px;width:46px;height:46px}
.da-ok path{fill:none;stroke:${theme.on.concept};stroke-width:9;stroke-linecap:round;stroke-linejoin:round}
.da-cur{position:absolute;left:0;top:0;width:72px;height:72px;z-index:3}
.da-cur svg{width:72px;height:72px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}`;
    const body = `<div class="da-h" style="left:0"><span style="font-size:${fitFont(props.from.label, COLUMN - 150, 48, 0.62, theme.set.body)}px">${escapeHtml(props.from.label)}</span><div class="da-av">${people}</div></div><div class="da-h" style="left:${SHIFT}px"><span style="font-size:${fitFont(props.to.label, COLUMN - 100, 48, 0.62, theme.set.body)}px">${escapeHtml(props.to.label)}</span><div class="da-av"><i style="background:${p.concept}"></i></div></div><div class="da-col" style="left:0"></div><div class="da-col dz" style="left:${SHIFT}px"></div><div class="da-col on" id="${id}-on" style="left:${SHIFT}px"></div><div class="da-sks" id="${id}-sk"><div class="da-sk" style="top:318px"><b></b><b></b><i></i></div><div class="da-sk" style="top:446px"><b></b><b></b><i></i></div></div><div class="da-bug" id="${id}-bug"><div class="da-tag">${escapeHtml(props.card.tag)}</div><div class="da-t">${lines(props.card.title)}</div><div class="da-ok" id="${id}-ok">${CHECK_SVG}</div></div><div class="da-cur" id="${id}-cur">${CURSOR}</div>`;
    return { css, html: `<div id="${id}-s">${framed(ctx, body)}</div>`, script: tl.script() };
  },
});
