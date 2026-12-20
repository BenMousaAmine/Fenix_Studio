import { z } from "zod";
import { Tone } from "../plan/schema.ts";
import { escapeHtml } from "../compile/html.ts";
import type { Theme } from "../theme/theme.ts";
import { foot } from "./foot.ts";
import { animator, BASE_CSS, caps, cased, cueList, fitFont, fitWide, framed, heavy, lines, toneColor, tooMany, track } from "./kit.ts";
import { defineScene } from "./types.ts";

const PANEL = { width: 760, height: 380, size: 104 };
const FULL = { width: 636, size: 200, leading: 1.04 };

function rows(state: string, most: number, theme: Theme): { text: string; size: number }[] {
  return state.split("\n").map((line) => ({ text: line, size: fitWide(cased(theme, line), FULL.width, Math.round(most * theme.set.scale), 0.72, theme.set.display) }));
}

const tall = (state: string, most: number, theme: Theme): number => Math.ceil(rows(state, most, theme).reduce((sum, row) => sum + row.size * FULL.leading, 0));

export const headline = defineScene({
  name: "headline",
  slots: ["panel", "full"],
  props: z
    .strictObject({
      states: z.array(z.string().min(1)).min(1).max(6),
      tones: z.array(Tone).optional(),
      size: z.int().min(40).max(240).optional(),
    })
    .superRefine((props, ctx) => {
      if (props.tones && props.tones.length !== props.states.length) {
        ctx.addIssue({ code: "custom", path: ["tones"], message: `needs one tone per state (${props.states.length})` });
      }
    }),
  cues: { swaps: { many: true, required: false } },
  check: (props, counts) => tooMany("swaps", counts["swaps"] ?? 0, props.states.length - 1, "states to swap to"),
  box: (props, slot, theme) => {
    if (slot === "panel") return { width: PANEL.width, height: PANEL.height, textHeight: PANEL.height };
    const height = Math.max(...props.states.map((state) => tall(state, props.size ?? FULL.size, theme)));
    return { width: FULL.width, height, textHeight: height };
  },
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const full = ctx.box.width !== PANEL.width;
    const left = theme.set.align === "left";
    const states = props.states
      .map((state, i) => {
        const color = toneColor(theme, props.tones?.[i] ?? "plain");
        if (full) {
          const body = rows(state, props.size ?? FULL.size, theme).map((row) => `<div style="font-size:${row.size}px">${escapeHtml(row.text)}</div>`).join("");
          return `<div class="hd-s hd-f" id="${id}-h${i}" style="color:${color}">${body}</div>`;
        }
        const size = fitFont(cased(theme, state), PANEL.width, props.size ?? Math.round(PANEL.size * theme.set.scale), 0.7, theme.set.display);
        return `<div class="hd-s" id="${id}-h${i}" style="color:${color};font-size:${size}px">${lines(state)}</div>`;
      })
      .join("");
    const accent = props.tones?.find((tone) => tone !== "plain");
    const base = full ? foot(ctx, toneColor(theme, accent ?? "concept"), props.states.at(-1) ?? "") : null;

    const tl = animator(theme.motion);
    props.states.forEach((_, i) => {
      if (i > 0) tl.set(`#${id}-h${i}`, { autoAlpha: 0, y: 18, filter: "blur(8px)" }, 0);
    });
    if (base) tl.fromTo(`#${base.id}`, { y: 180, opacity: 0 }, { y: 0, opacity: 1 }, 0, 0.7, "power3.out");
    tl.fromTo(`#${id}-h0`, { autoAlpha: 0, y: 24, filter: "blur(8px)" }, { autoAlpha: 1, y: 0, filter: "blur(0px)" }, 0, 0.3);
    cueList(ctx, "swaps").forEach((at, k) => {
      tl.fromTo(`#${id}-h${k}`, { autoAlpha: 1, y: 0, filter: "blur(0px)" }, { autoAlpha: 0, y: -18, filter: "blur(8px)" }, at, 0.18, "power2.in");
      tl.fromTo(`#${id}-h${k + 1}`, { autoAlpha: 0, y: 18, filter: "blur(8px)" }, { autoAlpha: 1, y: 0, filter: "blur(0px)" }, at + 0.12, 0.26);
    });

    const css = `${BASE_CSS}
.hd-s{position:absolute;left:0;top:0;width:100%;height:100%;display:flex;align-items:center;justify-content:${left ? "flex-start" : "center"};text-align:${theme.set.align};font-family:"${theme.type.display}";font-weight:${heavy(theme, 800)};line-height:1.05;${caps(theme)}letter-spacing:${track(theme, "-.01em")}}
.hd-f{flex-direction:column;${left ? "align-items:flex-start;justify-content:center;" : ""}line-height:${FULL.leading};white-space:nowrap}
${base?.css ?? ""}`;
    return { css, html: `<div id="${id}-s">${base?.html ?? ""}${framed(ctx, states)}</div>`, script: tl.script(), ...(base ? { around: [base.around] } : {}) };
  },
});
