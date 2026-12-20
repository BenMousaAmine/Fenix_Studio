import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { foot } from "./foot.ts";
import { animator, BASE_CSS, caps, cased, cue, framed, heavy, lines, round, strong, textWidth, track } from "./kit.ts";
import { defineScene } from "./types.ts";

const WIDTH = 780;
const HEIGHT = 440;
const TEXT_WIDTH = 640;
const TEXT_HEIGHT = 284;
const SIZE = 130;
const LINE = 1.08;
const MAX_LINES = 3;
const MAX_CHARS = 18;
const SMALL = 0.58;
const DRAW = 0.42;
const RESIZE = 0.45;

const CURSOR =
  '<svg viewBox="0 0 24 24"><path d="M5 3 L5 19 L9 15 L12 22 L15 20.5 L11.5 14 L18 14 Z" fill="#ffffff" stroke="#141414" stroke-width="1.4" stroke-linejoin="round"/></svg>';

const HANDLES: readonly (readonly [number, number])[] = [
  [0, 0],
  [50, 0],
  [100, 0],
  [100, 50],
  [100, 100],
  [50, 100],
  [0, 100],
  [0, 50],
];

function widthInEm(line: string): number {
  return [...line].reduce((sum, c) => sum + (/[\p{Lu}mw@%&]/u.test(c) ? 0.86 : 0.58), 0);
}

export const designSelect = defineScene({
  name: "design-select",
  slots: ["panel", "full"],
  props: z.strictObject({
    text: z
      .string()
      .min(1)
      .refine((value) => value.split("\n").length <= MAX_LINES, { message: `needs at most ${MAX_LINES} lines` })
      .refine((value) => value.split("\n").every((line) => [...line].length <= MAX_CHARS), {
        message: `needs at most ${MAX_CHARS} characters per line (use \\n to break lines)`,
      }),
    label: z.string().min(1).max(20),
  }),
  cues: {
    select: { many: false, required: false },
    resize: { many: false, required: true },
  },
  box: () => ({ width: WIDTH, height: HEIGHT, textHeight: HEIGHT }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const resizeCue = cue(ctx, "resize", 1.4);
    const select = Math.max(cue(ctx, "select", Math.min(0.5, resizeCue - DRAW - 0.2)), 0.2);
    const drawn = select + DRAW;
    const resize = Math.max(resizeCue, drawn + 0.1);
    const enter = Math.max(0, select - 0.6);
    const rows = props.text.split("\n");
    const size = Math.floor(Math.min(Math.round(SIZE * theme.set.scale), TEXT_WIDTH / (theme.set.display ? textWidth(cased(theme, props.text, false), theme.set.display) : Math.max(...rows.map(widthInEm))), TEXT_HEIGHT / (rows.length * LINE)));

    const base = ctx.height >= 1920 ? foot(ctx, p.select, props.text) : null;
    const tl = animator(theme.motion);
    if (base) tl.fromTo(`#${base.id}`, { y: 180, opacity: 0 }, { y: 0, opacity: 1 }, 0, 0.7, "power3.out");
    tl.set(`#${id}-g`, { "--s": SMALL }, 0);
    tl.set(`#${id}-f`, { width: "0%", height: "0%" }, 0);
    tl.set(`#${id}-b`, { opacity: 0 }, 0);
    tl.set(`#${id}-l`, { opacity: 0, y: 10 }, 0);
    tl.set(`#${id}-cur`, { x: 380, y: 330, scale: 1, opacity: 0 }, 0);
    HANDLES.forEach((_, i) => tl.set(`#${id}-k${i}`, { scale: 0 }, 0));
    tl.fromTo(`#${id}-t`, { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, 0, 0.3);
    tl.fromTo(`#${id}-cur`, { opacity: 0 }, { opacity: 1 }, enter, 0.12);
    tl.fromTo(`#${id}-cur`, { x: 380, y: 330 }, { x: 0, y: 0 }, enter, select - enter, "power3.out");
    tl.fromTo(`#${id}-cur`, { scale: 1 }, { scale: 0.84 }, select, 0.08);
    tl.set(`#${id}-b`, { opacity: 1 }, select);
    tl.fromTo(`#${id}-f`, { width: "0%", height: "0%" }, { width: "100%", height: "100%" }, select, DRAW, "power2.inOut");
    tl.fromTo(`#${id}-cur`, { scale: 0.84 }, { scale: 1 }, drawn, 0.08);
    HANDLES.forEach((_, i) => tl.fromTo(`#${id}-k${i}`, { scale: 0 }, { scale: 1 }, drawn + i * 0.015, 0.2, "back.out(2.4)"));
    tl.fromTo(`#${id}-l`, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, drawn, 0.2);
    tl.fromTo(`#${id}-cur`, { scale: 1 }, { scale: 0.84 }, resize - 0.02, 0.06);
    tl.fromTo(`#${id}-g`, { "--s": SMALL }, { "--s": 1 }, resize, RESIZE, "back.out(1.3)");
    tl.fromTo(`#${id}-cur`, { scale: 0.84 }, { scale: 1 }, resize + RESIZE, 0.1);

    const css = `${BASE_CSS}
.ds-c{position:absolute;left:0;top:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center}
.ds-g{--s:${SMALL};position:relative;flex:none;transform:scale(var(--s))}
.ds-t{font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};font-size:${size}px;line-height:${LINE};${caps(theme, false)}letter-spacing:${track(theme, "-.02em")};white-space:nowrap;text-align:center;color:${p.ink}}
.ds-w{position:absolute;inset:calc(-28px / var(--s))}
.ds-f{position:absolute;left:0;top:0}
.ds-b{position:absolute;inset:0;border:calc(5px / var(--s)) solid ${p.select};background:color-mix(in srgb,${p.select} 8%,transparent)}
.ds-k{position:absolute;width:0;height:0;transform:scale(calc(1 / var(--s)))}
.ds-k i{position:absolute;left:-12px;top:-12px;width:24px;height:24px;box-sizing:border-box;border-radius:${round(theme, 5)}px;background:${theme.sheet.send};border:5px solid ${p.select}}
.ds-l{position:absolute;left:0;bottom:100%;transform-origin:0 100%;transform:scale(calc(1 / var(--s)))}
.ds-l span{display:block;margin-bottom:14px;padding:8px 14px;border-radius:${round(theme, 10)}px;background:${p.select};color:${theme.on.select};font:${strong(theme, 700)} 48px/1 "${theme.type.body}";white-space:nowrap}
.ds-p{position:absolute;left:100%;top:100%;width:0;height:0;transform:scale(calc(1 / var(--s)))}
.ds-cur{position:absolute;left:-15px;top:-9px;width:72px;height:72px;transform-origin:15px 9px}
.ds-cur svg{display:block;width:72px;height:72px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}`;
    const handles = HANDLES.map(([x, y], i) => `<div class="ds-k" style="left:${x}%;top:${y}%"><i id="${id}-k${i}"></i></div>`).join("");
    const frame = `<div class="ds-w"><div class="ds-f" id="${id}-f"><div class="ds-b" id="${id}-b"></div>${handles}<div class="ds-l"><span id="${id}-l">${escapeHtml(props.label)}</span></div><div class="ds-p"><div class="ds-cur" id="${id}-cur">${CURSOR}</div></div></div></div>`;
    const body = `<div class="ds-c"><div class="ds-g" id="${id}-g"><div class="ds-t" id="${id}-t">${lines(props.text)}</div>${frame}</div></div>`;
    return { css: `${css}\n${base?.css ?? ""}`, html: `<div id="${id}-s">${base?.html ?? ""}${framed(ctx, body)}</div>`, script: tl.script(), ...(base ? { around: [base.around] } : {}) };
  },
});
