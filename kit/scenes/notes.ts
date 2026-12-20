import { z } from "zod";
import { Tone } from "../plan/schema.ts";
import { animator, BASE_CSS, cast, center, chars, CHROME, cue, cueList, fitFont, framed, frames, round, strong, toneColor, tooMany } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 820;
const PAD = { top: 136, right: 52, bottom: 40, left: 52 };

const Props = z.strictObject({
  title: text,
  sections: z
    .array(z.strictObject({ heading: text, tone: Tone.default("concept") }))
    .min(1)
    .max(3),
});

const height = (props: z.output<typeof Props>): number => 108 + props.sections.length * 128 - 2;

export const notes = defineScene({
  name: "notes",
  slots: ["panel"],
  props: Props,
  cues: {
    type: { many: false, required: false },
    mark: { many: false, required: true },
    sections: { many: true, required: false },
  },
  check: (props, counts) => tooMany("sections", counts["sections"] ?? 0, props.sections.length, "sections"),
  box: (props) => ({ width: WIDTH, height: height(props), textHeight: height(props) }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const f = (n: number): number => frames(ctx, n);
    const typeAt = cue(ctx, "type", 0);
    const markAt = Math.max(cue(ctx, "mark", typeAt + 0.6), typeAt + f(2));
    const sections = props.sections
      .map(
        (section, k) =>
          `<div class="nt-s" style="top:${PAD.top + 108 + k * 128}px"><div class="nt-h"><i id="${id}-b${k}" style="background:${toneColor(theme, section.tone)}"></i><span>${chars(`${id}-h${k}-`, section.heading)}<span class="fx-caret nt-caret" id="${id}-cr${k + 1}"></span></span></div><div class="nt-l" id="${id}-l${k}a" style="width:78%"></div><div class="nt-l" id="${id}-l${k}b" style="width:52%"></div></div>`,
      )
      .join("");

    const tl = animator(theme.motion);
    tl.set(`#${id}-s .nt-caret`, { autoAlpha: 0 }, 0);
    tl.set(`#${id}-s .nt-h i`, { scale: 0 }, 0);
    tl.set(`#${id}-s .nt-l`, { scaleX: 0 }, 0);
    tl.set(`#${id}-hl`, { scaleX: 0 }, 0);
    tl.set(`#${id}-w`, { transformOrigin: center(ctx) }, 0);
    tl.fromTo(`#${id}-w`, { y: 40, scale: 0.985 }, { y: 0, scale: 1 }, 0, 0.2);
    tl.set(`#${id}-cr0`, { autoAlpha: 1 }, typeAt);
    tl.typeOn(`${id}-t`, props.title, typeAt + f(1), markAt - 0.03);
    tl.fromTo(`#${id}-hl`, { scaleX: 0 }, { scaleX: 1 }, markAt, 0.16);
    cueList(ctx, "sections").forEach((at, k) => {
      const t0 = Math.max(0, at - f(1));
      const t1 = t0 + 0.2;
      tl.set(`#${id}-cr${k}`, { autoAlpha: 0 }, t0);
      tl.set(`#${id}-cr${k + 1}`, { autoAlpha: 1 }, t0);
      tl.typeOn(`${id}-h${k}-`, props.sections[k]?.heading ?? "", t0, t1);
      tl.fromTo(`#${id}-b${k}`, { scale: 0 }, { scale: 1 }, t0, 0.16, "back.out(2.5)");
      tl.fromTo(`#${id}-l${k}a`, { scaleX: 0 }, { scaleX: 1 }, t1 + 0.04, 0.22);
      tl.fromTo(`#${id}-l${k}b`, { scaleX: 0 }, { scaleX: 1 }, t1 + 0.1, 0.2);
    });

    const css = `${BASE_CSS}
.nt-w{position:absolute;left:0;top:0;width:100%;height:100%}
.nt-pg{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:${round(theme, 44)}px;background:${theme.sheet.note};box-shadow:${cast(theme, "0 30px 70px", 0.5)}}
.nt-btn{position:absolute;top:30px;width:80px;height:80px;border-radius:${theme.shape.disc};background:${theme.sheet.button};${theme.shape.cast ? "" : "box-shadow:0 4px 16px rgba(0,0,0,.12);"}display:flex;align-items:center;justify-content:center}
.nt-btn.l{left:32px}
.nt-btn.r{right:32px;background:${theme.palette.highlight}}
.nt-btn svg{width:42px;height:42px}
.nt-btn path{fill:none;stroke:${theme.sheet.noteInk};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.nt-t{position:absolute;left:${PAD.left}px;top:${PAD.top}px;font:${strong(theme, 800)} ${theme.set.body ? fitFont(props.title, WIDTH - 20, 72, 0, theme.set.body) : 72}px/1.1 "${theme.type.body}";color:${theme.sheet.noteInk};white-space:nowrap}
.nt-tx{position:relative}
.nt-hl{position:absolute;left:-12px;right:-12px;top:40px;height:42px;border-radius:${round(theme, 10)}px;background:color-mix(in srgb,${theme.palette.highlight} 60%,transparent);transform-origin:0 50%}
.nt-t .fx-ch,.nt-t .fx-caret{position:relative}
.nt-s{position:absolute;left:${PAD.left}px;right:${PAD.right}px;height:126px}
.nt-h{font:${strong(theme, 800)} 56px/1.1 "${theme.type.body}";color:${theme.sheet.noteInk};white-space:nowrap;display:flex;align-items:center;gap:20px}
.nt-h i{display:block;width:28px;height:28px;border-radius:${round(theme, 8)}px;flex:none}
.nt-l{height:20px;border-radius:${round(theme, 10)}px;background:${theme.sheet.line};margin-top:12px;transform-origin:0 50%}
.nt-caret{background:${theme.palette.highlight}}`;
    const page = `<div class="nt-pg"></div><div class="nt-btn l" ${CHROME}><svg viewBox="0 0 24 24"><path d="M15 5 L8 12 L15 19"/></svg></div><div class="nt-btn r" ${CHROME}><svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17 L19 7"/></svg></div><div class="nt-t"><span class="nt-tx"><span class="nt-hl" id="${id}-hl"></span>${chars(`${id}-t`, props.title)}<span class="fx-caret nt-caret" id="${id}-cr0"></span></span></div>${sections}`;
    return { css, html: `<div id="${id}-s"><div class="nt-w" id="${id}-w">${framed(ctx, page, PAD)}</div></div>`, script: tl.script() };
  },
});
