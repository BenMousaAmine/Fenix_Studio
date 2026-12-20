import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { mix } from "../theme/colour.ts";
import type { Theme } from "../theme/theme.ts";
import { foot } from "./foot.ts";
import { animator, BASE_CSS, caps, cased, cue, fitFont, frames, framed, heavy, lines, round, strong, track, TYPE } from "./kit.ts";
import { defineScene } from "./types.ts";

const WIDTH = 636;

const Props = z
  .strictObject({
    kicker: z.string().min(1).optional(),
    number: z.string().min(1).max(3),
    title: z.string().min(1),
    step: z.int().positive().optional(),
    steps: z.int().min(2).max(6).optional(),
  })
  .superRefine((props, ctx) => {
    if ((props.step === undefined) !== (props.steps === undefined)) {
      ctx.addIssue({ code: "custom", path: ["step"], message: '"step" and "steps" go together' });
    } else if (props.step !== undefined && props.steps !== undefined && props.step > props.steps) {
      ctx.addIssue({ code: "custom", path: ["step"], message: `step ${props.step} is past steps ${props.steps}` });
    }
  });

function geometry(props: z.output<typeof Props>, theme: Theme) {
  const titleSize = fitFont(cased(theme, props.title, false), WIDTH, Math.round(96 * theme.set.scale), 0.6, theme.set.display);
  const titleTop = props.kicker ? 88 : 0;
  const titleHeight = props.title.split("\n").length * Math.ceil(titleSize * 1.08);
  const numberSize = fitFont(props.number, WIDTH, 380, 0.62, theme.set.display);
  const numberTop = titleTop + titleHeight + 36;
  const pillsTop = numberTop + numberSize + 28;
  const height = props.steps !== undefined ? pillsTop + 16 : numberTop + numberSize;
  return { titleSize, titleTop, numberSize, numberTop, pillsTop, height };
}

export const sectionCard = defineScene({
  name: "section-card",
  slots: ["full"],
  props: Props,
  cues: { in: { many: false, required: false } },
  box: (props, _slot, theme) => {
    const { height } = geometry(props, theme);
    return { width: WIDTH, height, textHeight: height };
  },
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const g = geometry(props, theme);
    const at = cue(ctx, "in", 0);
    const f = (n: number): number => frames(ctx, n);
    const pills =
      props.steps !== undefined
        ? `<div class="sc-p" id="${id}-p" style="top:${g.pillsTop}px">${Array.from({ length: props.steps }, (_, k) => `<i class="${k + 1 === props.step ? "on" : ""}"></i>`).join("")}</div>`
        : "";

    const base = foot(ctx, p.concept, props.title);
    const tl = animator(theme.motion);
    tl.fromTo(`#${base.id}`, { y: 180, opacity: 0 }, { y: 0, opacity: 1 }, at, 0.6, "power3.out");
    tl.fromTo(`#${id}-n`, { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1 }, at, 0.22, "power3.out");
    if (props.kicker) tl.fromTo(`#${id}-k`, { y: 20, opacity: 0 }, { y: 0, opacity: 1 }, at, 0.2);
    tl.fromTo(`#${id}-t`, { y: 44, opacity: 0 }, { y: 0, opacity: 1 }, at + f(3), 0.26, "power3.out");
    if (pills) tl.fromTo(`#${id}-p`, { y: 16, opacity: 0 }, { y: 0, opacity: 1 }, at + f(4), 0.22);

    const color = theme.set.body ? mix(theme.ground, p.ink, 0.2) : p.edge;
    const css = `${BASE_CSS}
.sc-k{position:absolute;left:0;top:0;width:${WIDTH}px;text-align:${theme.set.align};font:${strong(theme, 800)} ${TYPE.body}px/1 "${theme.type.body}";letter-spacing:${theme.set.body ? "0" : ".18em"};white-space:nowrap;color:${p.muted}}
.sc-t{position:absolute;left:0;width:${WIDTH}px;text-align:${theme.set.align};font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};line-height:1.08;${caps(theme, false)}${theme.set.tracking ? `letter-spacing:${theme.set.tracking};` : ""}color:${p.ink}}
.sc-n{position:absolute;left:0;width:${WIDTH}px;text-align:${theme.set.align};font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};line-height:1;letter-spacing:${track(theme, "-.04em")};color:${p.concept}${theme.shape.glow ? `;text-shadow:0 0 70px color-mix(in srgb,${p.concept} 35%,transparent)` : ""}}
.sc-p{position:absolute;left:0;width:${WIDTH}px;display:flex;justify-content:${theme.set.align === "left" ? "flex-start" : "center"};gap:22px}
.sc-p i{display:block;width:140px;height:16px;border-radius:${round(theme, 8)}px;background:${theme.mode === "light" || theme.set.body ? color : p.surface}}
.sc-p i.on{background:${p.concept}}
${base.css}`;
    const body = `${props.kicker ? `<div class="sc-k" id="${id}-k">${escapeHtml(props.kicker)}</div>` : ""}<div class="sc-t" id="${id}-t" style="top:${g.titleTop}px;font-size:${g.titleSize}px">${lines(props.title)}</div><div class="sc-n" id="${id}-n" style="top:${g.numberTop}px;font-size:${g.numberSize}px">${escapeHtml(props.number)}</div>${pills}`;
    return { css, html: `<div id="${id}-s">${base.html}${framed(ctx, body)}</div>`, script: tl.script(), around: [base.around] };
  },
});
