import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, caps, cased, cast, center, CHECK_SVG, cueList, fitFont, framed, frames, heavy, round, strong, tooMany } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);

const ELLIPSE = "M92 14 C 36 6, 10 52, 16 98 C 22 142, 70 166, 108 150 C 146 132, 146 64, 118 30 C 106 16, 84 10, 66 14";
const UNDERLINE = "M6 20 C 90 8, 210 28, 334 12";
const WIDTH = 824;
const PAD = { top: 16, right: 58, bottom: 34, left: 58 };
const HEAD_ROOM = 28;

const Props = z
  .strictObject({
    title: z.array(text).min(1).max(2),
    circle: text.optional(),
    underline: text.optional(),
    rows: z.array(text).min(1).max(4),
    swap: z.array(text).min(1).max(2).optional(),
  })
  .superRefine((props, ctx) => {
    for (const key of ["circle", "underline"] as const) {
      const part = props[key];
      if (part !== undefined && !props.title.some((line) => line.includes(part))) {
        ctx.addIssue({ code: "custom", path: [key], message: `"${part}" does not appear in the title` });
      }
    }
  });

function geometry(props: z.output<typeof Props>): { gap: number; rowHeight: number; rowsTop: number; height: number } {
  const many = props.rows.length > 3;
  const gap = many ? 100 : 118;
  const rowHeight = many ? 92 : 106;
  const titleHeight = Math.max(props.title.length > 1 ? 208 : 112, props.swap ? (props.swap.length > 1 ? 200 : 112) : 0);
  const rowsTop = HEAD_ROOM + titleHeight + 28;
  return { gap, rowHeight, rowsTop, height: rowsTop + (props.rows.length - 1) * gap + rowHeight };
}

export const checklistCard = defineScene({
  name: "checklist-card",
  slots: ["panel"],
  props: Props,
  cues: {
    circle: { many: false, required: false },
    underline: { many: false, required: false },
    reveal: { many: false, required: false },
    checks: { many: true, required: false },
    swap: { many: false, required: false },
    highlight: { many: true, required: false },
  },
  check: (props, counts) => [
    ...tooMany("checks", counts["checks"] ?? 0, props.rows.length, "rows"),
    ...tooMany("highlight", counts["highlight"] ?? 0, props.rows.length, "rows"),
    ...((counts["swap"] ?? 0) > 0 && !props.swap ? ['cue "swap" needs the "swap" prop'] : []),
    ...((counts["circle"] ?? 0) > 0 && !props.circle ? ['cue "circle" needs the "circle" prop'] : []),
    ...((counts["underline"] ?? 0) > 0 && !props.underline ? ['cue "underline" needs the "underline" prop'] : []),
  ],
  box: (props) => {
    const { height } = geometry(props);
    return { width: WIDTH, height, textHeight: height };
  },
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const { gap, rowHeight, rowsTop } = geometry(props);
    const marked = { circle: false, underline: false };

    const titleLine = (line: string): string => {
      let html = escapeHtml(line);
      if (props.circle && !marked.circle && line.includes(props.circle)) {
        marked.circle = true;
        html = html.replace(
          escapeHtml(props.circle),
          `<span class="ck-circle">${escapeHtml(props.circle)}<svg class="ck-ell" viewBox="0 0 150 170" preserveAspectRatio="none"><path id="${id}-ell" d="${ELLIPSE}" pathLength="100" vector-effect="non-scaling-stroke"/></svg></span>`,
        );
      }
      if (props.underline && !marked.underline && line.includes(props.underline)) {
        marked.underline = true;
        html = html.replace(
          escapeHtml(props.underline),
          `<span class="ck-u">${escapeHtml(props.underline)}<svg class="ck-ul" viewBox="0 0 340 30" preserveAspectRatio="none"><path id="${id}-ul" d="${UNDERLINE}" pathLength="100" vector-effect="non-scaling-stroke"/></svg></span>`,
        );
      }
      return html;
    };

    const title = props.title.map((line, i) => `<div class="${i === 0 ? "ck-l1" : "ck-l2"}">${titleLine(line)}</div>`).join("");
    const swap = props.swap
      ? `<div class="ck-h" id="${id}-b">${props.swap.map((line, i) => `<div class="${i === 0 ? "ck-l1" : "ck-s2"}">${escapeHtml(line)}</div>`).join("")}</div>`
      : "";
    const rows = props.rows
      .map(
        (row, i) =>
          `<div class="ck-row" style="top:${PAD.top + rowsTop + i * gap}px;height:${rowHeight}px"><div class="ck-hl" id="${id}-hl${i}"></div><div class="ck-num">${String(i + 1).padStart(2, "0")}</div><div class="ck-val" id="${id}-v${i}">${escapeHtml(row)}</div><div class="ck-box">${CHECK_SVG.replace("<path", `<path id="${id}-c${i}"`)}</div><div class="ck-rule"></div></div>`,
      )
      .join("");

    const tl = animator(theme.motion);
    const f = (n: number): number => frames(ctx, n);
    tl.set(`#${id}-w`, { transformOrigin: center(ctx) }, 0);
    tl.fromTo(`#${id}-w`, { scale: 1.035 }, { scale: 1 }, 0, 0.5);
    tl.set(`#${id}-s .ck-hl`, { scaleX: 0, opacity: 1 }, 0);
    if (props.swap) tl.set(`#${id}-b`, { autoAlpha: 0, y: 18, filter: "blur(8px)" }, 0);

    const circleAt = ctx.cues["circle"]?.[0];
    if (circleAt !== undefined) {
      tl.set(`#${id}-ell`, { opacity: 1 }, circleAt);
      tl.fromTo(`#${id}-ell`, { strokeDashoffset: 100 }, { strokeDashoffset: 0 }, circleAt, 0.36, "power1.inOut");
    }
    const underlineAt = ctx.cues["underline"]?.[0];
    if (underlineAt !== undefined) {
      const at = Math.max(0, underlineAt - f(2));
      tl.set(`#${id}-ul`, { opacity: 1 }, at);
      tl.fromTo(`#${id}-ul`, { strokeDashoffset: 100 }, { strokeDashoffset: 0 }, at, 0.3, "power1.inOut");
    }
    const revealAt = ctx.cues["reveal"]?.[0];
    if (revealAt !== undefined) {
      props.rows.forEach((_, i) => {
        tl.set(`#${id}-v${i}`, { filter: "blur(13px)", opacity: 0.8, y: 0 }, 0);
        tl.fromTo(
          `#${id}-v${i}`,
          { filter: "blur(13px)", opacity: 0.8, y: 12 },
          { filter: "blur(0px)", opacity: 1, y: 0 },
          revealAt + i * f(2),
          0.26,
        );
      });
    }
    cueList(ctx, "checks").forEach((at, i) => {
      const start = Math.max(0, at - f(2));
      tl.set(`#${id}-c${i}`, { opacity: 1 }, start);
      tl.fromTo(`#${id}-c${i}`, { strokeDashoffset: 100 }, { strokeDashoffset: 0 }, start, 0.2, "power1.in");
    });
    const swapAt = ctx.cues["swap"]?.[0];
    if (swapAt !== undefined && props.swap) {
      tl.fromTo(`#${id}-a`, { autoAlpha: 1, y: 0, filter: "blur(0px)" }, { autoAlpha: 0, y: -18, filter: "blur(8px)" }, swapAt, 0.18, "power2.in");
      tl.fromTo(`#${id}-b`, { autoAlpha: 0, y: 18, filter: "blur(8px)" }, { autoAlpha: 1, y: 0, filter: "blur(0px)" }, swapAt + 0.12, 0.26);
    }
    const lit = cueList(ctx, "highlight");
    lit.forEach((at, i) => {
      tl.fromTo(`#${id}-hl${i}`, { scaleX: 0 }, { scaleX: 1 }, Math.max(0, at - f(1)), 0.16, "power3.out");
      const next = lit[i + 1];
      if (next !== undefined) {
        tl.fromTo(`#${id}-hl${i}`, { scaleX: 1, opacity: 1 }, { scaleX: 1, opacity: 0 }, Math.max(0, next - f(1)), 0.1, "none");
      }
    });

    const face = theme.set.display;
    const fitted = (texts: readonly (string | undefined)[], size: number, room: number): number => (face ? Math.min(...texts.map((item) => fitFont(cased(theme, item || " ", false), room, size, 0, face))) : size);
    const big = fitted([props.title[0], props.swap?.[0]], 104, WIDTH);
    const small = fitted([props.title[1]], 64, props.underline ? WIDTH * 0.84 : WIDTH);
    const swapped = fitted([props.swap?.[1]], 84, WIDTH);
    const written = fitted(props.rows, 64, WIDTH - 108 - 84);
    const css = `${BASE_CSS}
.ck-w{position:absolute;left:0;top:0;width:100%;height:100%}
.ck-card{position:absolute;left:0;top:0;width:100%;height:100%;background:${p.paper};border-radius:${round(theme, 12)}px;box-shadow:${cast(theme, "0 30px 70px", 0.5)};transform:rotate(${-1.6 * theme.shape.tilt}deg)}
.ck-h{position:absolute;left:${PAD.left}px;top:${PAD.top + HEAD_ROOM}px;color:${p.paperInk};${theme.set.display ? `font-weight:${heavy(theme, 800)};letter-spacing:${theme.set.tracking};${caps(theme, false)}` : ""}font-family:"${theme.type.hand}",cursive;white-space:nowrap}
.ck-l1{font-size:${big}px;line-height:1}
.ck-l2{font-size:${small}px;line-height:1;margin-top:16px}
.ck-s2{font-size:${swapped}px;line-height:1;margin-top:12px}
.ck-circle{position:relative;display:inline-block}
.ck-ell{position:absolute;left:-.34em;top:-.25em;width:calc(100% + .68em);height:calc(100% + .45em);overflow:visible}
.ck-ell path,.ck-ul path{fill:none;stroke:${p.marker};stroke-width:7;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;opacity:0}
.ck-u{position:relative;display:inline-block;font-size:1.22em}
.ck-ul{position:absolute;left:-8px;bottom:-22px;width:108%;height:30px;overflow:visible}
.ck-row{position:absolute;left:${PAD.left}px;right:${PAD.right}px}
.ck-hl{position:absolute;left:-18px;right:-18px;top:4px;bottom:10px;background:color-mix(in srgb,${p.concept} ${theme.set.body ? 22 : 38}%,transparent);border-radius:${round(theme, 14)}px;transform-origin:0 50%}
.ck-num{position:absolute;left:0;top:22px;font:${strong(theme, 700)} 56px/1 "${theme.type.typewriter}",monospace;color:${p.paperInk}}
.ck-val{position:absolute;left:108px;top:12px;font:${theme.set.display ? `${heavy(theme, 800)} ${written}px/${Math.round(70.4)}px` : "64px/1.1"} "${theme.type.hand}",cursive;${caps(theme, false)}color:${p.paperInk};white-space:nowrap}
.ck-box{position:absolute;right:0;top:12px;width:60px;height:60px;border:5px solid ${p.paperInk};border-radius:${round(theme, 12)}px}
.ck-box svg{position:absolute;left:-4px;top:-8px;width:68px;height:68px;overflow:visible}
.ck-box path{fill:none;stroke:${p.success};stroke-width:10;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:100;stroke-dashoffset:100;opacity:0}
.ck-rule{position:absolute;left:0;right:0;bottom:0;height:3px;background:repeating-linear-gradient(90deg,color-mix(in srgb,${p.paperInk} 32%,transparent) 0 16px,transparent 16px 28px)}`;

    const card = `<div class="ck-card"></div><div class="ck-h" id="${id}-a">${title}</div>${swap}${rows}`;
    const html = `<div id="${id}-s"><div class="ck-w" id="${id}-w">${framed(ctx, card, PAD)}</div></div>`;
    return { css, html, script: tl.script() };
  },
});
