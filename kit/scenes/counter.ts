import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, cue, cueList, fitFont, frames, framed, heavy, round, strong, tooMany, track } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WHEEL = 400;
const PITCH = 78;

const Props = z
  .strictObject({
    from: z.int().min(0).max(98),
    to: z.int().min(1).max(99),
    label: z.array(text).min(1).max(2),
    items: z.array(text).max(10).default([]),
    resting: z.int().min(0).default(4),
  })
  .superRefine((props, ctx) => {
    if (props.to <= props.from) ctx.addIssue({ code: "custom", path: ["to"], message: `must be above "from" (${props.from})` });
    if (props.resting > props.items.length && props.items.length > 0) {
      ctx.addIssue({ code: "custom", path: ["resting"], message: `is more than the ${props.items.length} items` });
    }
  });

function size(props: z.output<typeof Props>): { width: number; height: number } {
  return { width: props.items.length > 0 ? 744 : WHEEL, height: Math.max(530, props.items.length * PITCH) };
}

export const counter = defineScene({
  name: "counter",
  slots: ["panel"],
  props: Props,
  cues: {
    land: { many: false, required: true },
    start: { many: false, required: false },
    labels: { many: true, required: false },
    items: { many: false, required: false },
  },
  check: (props, counts) => tooMany("labels", counts["labels"] ?? 0, props.label.length, "label lines"),
  box: (props) => {
    const { width, height } = size(props);
    return { width, height, textHeight: height };
  },
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const f = (n: number): number => frames(ctx, n);
    const { height } = size(props);
    const start = cue(ctx, "start", 0);
    const land = cue(ctx, "land", start + 0.5);
    const values = Array.from({ length: props.to - props.from + 1 }, (_, k) => props.from + k);
    const tens = values.map((v) => Math.floor(v / 10)).filter((v, k, all) => k === 0 || all[k - 1] !== v);
    const twoColumns = props.to >= 10;
    const digit = (value: string): string => `<div>${value}</div>`;
    const onesStrip = values.map((v) => digit(String(v % 10))).join("");
    const tensStrip = tens.map((v) => digit(v === 0 ? "&nbsp;" : String(v))).join("");
    const labelLines = props.label.map((line, k) => `<div id="${id}-l${k}">${escapeHtml(line)}</div>`).join("");
    const pills = props.items
      .map((item, k) => `<div class="ct-p" id="${id}-p${k}" style="top:${height - 68 - k * PITCH}px"><i></i><span>${escapeHtml(item)}</span><b>✓</b></div>`)
      .join("");

    const tl = animator(theme.motion);
    tl.set(`#${id}-ones`, { yPercent: 0 }, 0);
    tl.fromTo(`#${id}-ones`, { yPercent: 0 }, { yPercent: (-(values.length - 1) * 100) / values.length }, start, land - start, "power2.out");
    if (twoColumns && tens.length === 2) {
      tl.set(`#${id}-tens`, { yPercent: 0 }, 0);
      tl.fromTo(`#${id}-tens`, { yPercent: 0 }, { yPercent: -50 }, land - f(4), f(4), "power2.out");
    } else if (twoColumns && tens.length > 2) {
      tl.set(`#${id}-tens`, { yPercent: 0 }, 0);
      tl.fromTo(`#${id}-tens`, { yPercent: 0 }, { yPercent: (-(tens.length - 1) * 100) / tens.length }, start, land - start, "power2.out");
    }
    tl.fromTo(`#${id}-num`, { scale: 1 }, { scale: 1.07 }, land, 0.08, "power2.out");
    tl.fromTo(`#${id}-num`, { scale: 1.07 }, { scale: 1 }, land + 0.08, 0.2, "power2.inOut");
    tl.set(`#${id}-g`, { scale: 0.5, opacity: 0 }, 0);
    tl.fromTo(`#${id}-g`, { scale: 0.5, opacity: 0 }, { scale: 1.35, opacity: 0.9 }, land, 0.18, "power2.out");
    tl.fromTo(`#${id}-g`, { scale: 1.35, opacity: 0.9 }, { scale: 1.6, opacity: 0 }, land + 0.18, 0.4, "power2.in");
    cueList(ctx, "labels").forEach((at, k) => {
      tl.fromTo(`#${id}-l${k}`, { y: 24, opacity: 0 }, { y: 0, opacity: 1 }, Math.max(0, at - f(2)), 0.2, "power3.out");
    });
    const itemsAt = cue(ctx, "items", start);
    props.items.forEach((_, k) => {
      if (k < props.resting) return;
      tl.fromTo(`#${id}-p${k}`, { y: -120, opacity: 0 }, { y: 0, opacity: 1 }, itemsAt + (k - props.resting) * f(1), 0.1, "power3.out");
    });

    const css = `${BASE_CSS}
.ct-num{position:absolute;left:0;top:0;width:${WHEEL}px;height:400px;display:flex;justify-content:center}
.ct-col{width:200px;height:400px;overflow:hidden}
.ct-strip div{height:400px;font:${heavy(theme, 800)} ${theme.set.display ? Math.min(360, ...values.flatMap((v) => [...String(v)].map((char) => Math.floor(194 / (theme.set.display![char] ?? 0.7))))) : 300}px/400px "${theme.type.display}";color:${p.concept};text-align:center;letter-spacing:${track(theme, "-.04em")}}
.ct-g{position:absolute;left:0;top:0;width:400px;height:400px;border-radius:50%;background:${theme.shape.glow ? `radial-gradient(circle,color-mix(in srgb,${p.concept} 55%,transparent),transparent 65%)` : `radial-gradient(circle,transparent 60%,${p.concept} 61%,${p.concept} 65%,transparent 66%)`}}
.ct-l{position:absolute;left:0;top:410px;width:${WHEEL}px;text-align:center;font:${strong(theme, 800)} ${theme.set.body ? Math.min(...props.label.map((line) => fitFont(line, WHEEL, 52, 0, theme.set.body))) : 52}px/1.15 "${theme.type.body}";color:${p.ink}}
.ct-p{position:absolute;left:420px;width:324px;height:68px;border-radius:${round(theme, 34)}px;box-sizing:border-box;background:${p.surface};border:2px solid ${p.edge};display:flex;align-items:center;gap:14px;padding:0 20px}
.ct-p i{width:22px;height:22px;border-radius:${theme.shape.disc};background:${p.success};flex:none}
.ct-p span{font:${strong(theme, 700)} 44px/1 "${theme.type.mono}";white-space:nowrap;overflow:hidden;color:${p.ink};flex:1}
.ct-p b{font:${strong(theme, 800)} 44px/1 "${theme.type.body}";color:${p.concept}}`;
    const columns = `${twoColumns ? `<div class="ct-col"><div class="ct-strip" id="${id}-tens">${tensStrip}</div></div>` : ""}<div class="ct-col"><div class="ct-strip" id="${id}-ones">${onesStrip}</div></div>`;
    const body = `<div class="ct-g" id="${id}-g"></div><div class="ct-num" id="${id}-num">${columns}</div><div class="ct-l">${labelLines}</div>${pills}`;
    return { css, html: `<div id="${id}-s">${framed(ctx, body)}</div>`, script: tl.script() };
  },
});
