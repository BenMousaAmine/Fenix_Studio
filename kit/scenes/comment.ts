import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, cast, chars, CHROME, cue, fitFont, framed, frames, heavy, round, strong } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 820;
const HEIGHT = 372;
const PAD = { top: 128, right: 44, bottom: 144, left: 44 };

export const comment = defineScene({
  name: "comment",
  slots: ["panel"],
  props: z.strictObject({
    header: text,
    author: text,
    avatar: z.string().min(1).max(3),
    meta: z.string().default(""),
    text,
    chips: z.array(text).max(4).default([]),
    reply: z.string().default(""),
    placeholder: z.string().default(""),
  }),
  cues: {
    in: { many: false, required: false },
    typed: { many: false, required: true },
    chips: { many: false, required: false },
  },
  box: () => ({ width: WIDTH, height: HEIGHT, textHeight: HEIGHT }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const s = theme.sheet;
    const f = (n: number): number => frames(ctx, n);
    const enter = cue(ctx, "in", 0);
    const typed = Math.max(cue(ctx, "typed", enter + 1), enter + f(4));
    const chipsAt = cue(ctx, "chips", typed - 0.02);

    const tl = animator(theme.motion);
    tl.fromTo(`#${id}-w`, { y: 90, opacity: 0 }, { y: 0, opacity: 1 }, enter, 0.24, "power3.out");
    tl.set(`#${id}-cr`, { autoAlpha: 0 }, 0);
    tl.set(`#${id}-cr`, { autoAlpha: 1 }, enter + f(2));
    tl.typeOn(`${id}-x`, props.text, enter + f(3), typed - 0.05);
    props.chips.forEach((_, i) => {
      tl.fromTo(`#${id}-q${i}`, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1 }, chipsAt + i * f(2), 0.22, "back.out(2.2)");
    });

    const left = PAD.left;
    const top = PAD.top;
    const chipsHtml =
      props.chips.length > 0
        ? `<div class="cm-q" style="left:${left + 126}px;top:${top + 284}px">${props.chips.map((chip, i) => `<div class="cm-chip" id="${id}-q${i}">${escapeHtml(chip)}</div>`).join("")}</div>`
        : "";
    const css = `${BASE_CSS}
.cm-w{position:absolute;left:0;top:0;width:100%;height:100%}
.cm-sheet{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:${round(theme, 44)}px;background:${s.page};box-shadow:${cast(theme, "0 30px 70px", 0.5)}}
.cm-h{position:absolute;left:${left}px;right:${PAD.right}px;top:28px;height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid ${s.line}}
.cm-h span{font:${strong(theme, 800)} 50px/1 "${theme.type.body}";color:${s.ink}}
.cm-h b{font:${strong(theme, 500)} 60px/1 "${theme.type.body}";color:${s.soft}}
.cm-av{position:absolute;width:96px;height:96px;border-radius:${theme.shape.disc};background:${p.concept};color:${theme.on.concept};font:${heavy(theme, 800)} 48px/96px "${theme.type.display}";text-align:center;letter-spacing:-.03em}
.cm-col{position:absolute;width:${WIDTH - 126}px}
.cm-n{font:${strong(theme, 700)} 50px/1.2 "${theme.type.body}";color:${s.ink}}
.cm-n span{color:${s.soft};font-weight:${strong(theme, 500)}}
.cm-x{font:${strong(theme, 700)} 54px/1.16 "${theme.type.body}";color:${s.ink};margin-top:10px;min-height:126px}
.cm-a{font:${strong(theme, 600)} 50px/1 "${theme.type.body}";color:${s.soft};margin-top:14px}
.cm-q{position:absolute;display:flex;gap:24px}
.cm-chip{min-width:130px;height:84px;padding:0 24px;border-radius:${round(theme, 24)}px;border:4px solid ${p.concept};background:color-mix(in srgb,${p.concept} 12%,transparent);color:${s.chip};font:${heavy(theme, 800)} 54px/76px "${theme.type.display}";text-align:center}
.cm-in{position:absolute;left:${left}px;right:${PAD.right}px;bottom:24px;height:96px;border-radius:${round(theme, 48)}px;background:${s.field};display:flex;align-items:center;gap:22px;padding:0 16px}
.cm-in i{flex:none;width:76px;height:76px;border-radius:${theme.shape.disc};background:${p.concept};color:${theme.on.concept};font:${heavy(theme, 800)} 48px/76px "${theme.type.display}";text-align:center;font-style:normal}
.cm-in span{flex:1;font:${strong(theme, 500)} ${theme.set.body ? fitFont(props.placeholder || " ", WIDTH - 228, 50, 0, theme.set.body) : 50}px/1 "${theme.type.body}";color:${s.faint}}
.cm-in b{width:76px;height:76px;border-radius:${theme.shape.disc};background:${s.ink};color:${s.send};font:${strong(theme, 800)} 50px/76px "${theme.type.body}";text-align:center}
.cm-caret{background:${s.caret}}`;
    const avatar = escapeHtml(props.avatar);
    const meta = props.meta ? ` <span>· ${escapeHtml(props.meta)}</span>` : "";
    const reply = props.reply ? `<div class="cm-a">♡&nbsp;&nbsp;&nbsp;${escapeHtml(props.reply)}</div>` : "";
    const sheet = `<div class="cm-sheet"></div><div class="cm-h" ${CHROME}><span>${escapeHtml(props.header)}</span><b>×</b></div><div class="cm-av" style="left:${left}px;top:${top}px">${avatar}</div><div class="cm-col" style="left:${left + 126}px;top:${top}px"><div class="cm-n">${escapeHtml(props.author)}${meta}</div><div class="cm-x">${chars(`${id}-x`, props.text)}<span class="fx-caret cm-caret" id="${id}-cr"></span></div>${reply}</div>${chipsHtml}<div class="cm-in" ${CHROME}><i>${avatar}</i><span>${escapeHtml(props.placeholder)}</span><b>↑</b></div>`;
    return { css, html: `<div id="${id}-s"><div class="cm-w" id="${id}-w">${framed(ctx, sheet, PAD)}</div></div>`, script: tl.script() };
  },
});
