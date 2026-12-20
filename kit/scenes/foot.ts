import type { Area } from "../compile/safe.ts";
import { escapeHtml } from "../compile/html.ts";
import { mix } from "../theme/colour.ts";
import { CHROME, textWidth } from "./kit.ts";
import type { SceneContext } from "./types.ts";

export interface Foot {
  readonly id: string;
  readonly css: string;
  readonly html: string;
  readonly around: Area;
}

type Draw = (ctx: SceneContext, id: string, color: string, words: string) => { readonly top: number; readonly css: string; readonly html: string };

const under = (ctx: SceneContext): number => ctx.content.y + ctx.box.height * ctx.content.scale;
const between = (value: number, least: number, most: number): number => Math.round(Math.min(most, Math.max(least, value)));

const horizon: Draw = (ctx, id, color) => {
  const top = between(under(ctx) + 300, 1000, 1400);
  const size = 2600;
  const ground = ctx.theme.ground;
  return {
    top: top + 60,
    css: `.fx-hz{position:absolute;left:${(ctx.width - size) / 2}px;top:${top}px;width:${size}px;height:${size}px;border-radius:50%;background:linear-gradient(180deg,color-mix(in srgb,${color} 62%,${ground}) 0%,color-mix(in srgb,${color} 46%,${ground}) 6%,color-mix(in srgb,${color} 34%,${ground}) 22%,color-mix(in srgb,${color} 22%,${ground}) 36%);box-shadow:0 -10px 90px color-mix(in srgb,${color} 45%,transparent),inset 0 4px 0 color-mix(in srgb,${color} 70%,#ffffff)}`,
    html: `<div class="fx-hz" id="${id}" ${CHROME}></div>`,
  };
};

const window: Draw = (ctx, id, color) => {
  const top = between(under(ctx) + 190, 980, 1360);
  const { theme } = ctx;
  const row = (wide: number, fade: number): string => `<div class="fx-wr" style="opacity:${fade}"><i></i><b style="width:${wide}px"></b><b style="width:${Math.round(wide * 0.62)}px"></b></div>`;
  return {
    top,
    css: `.fx-wn{position:absolute;left:56px;top:${top}px;width:${ctx.width - 112}px;height:${ctx.height - top + 120}px;border-radius:76px;overflow:hidden;box-shadow:0 -6px 60px color-mix(in srgb,${color} 30%,transparent);background:radial-gradient(70% 60% at 12% 6%,color-mix(in srgb,${color} 46%,#ffffff),transparent 72%),radial-gradient(80% 70% at 92% 24%,color-mix(in srgb,${color} 74%,#8ff0ff),transparent 70%),radial-gradient(90% 60% at 40% 90%,color-mix(in srgb,${color} 82%,#12062e),transparent 78%),${color}}
.fx-wr{position:relative;margin:56px 56px 0;height:212px;border-radius:52px;background:rgba(255,255,255,.34);border:3px solid rgba(255,255,255,.6);box-shadow:0 18px 50px rgba(8,14,40,.2)}
.fx-wr+.fx-wr{margin-top:30px}
.fx-wr i{position:absolute;left:40px;top:50px;width:106px;height:106px;border-radius:32px;background:${theme.palette.surface}}
.fx-wr b{position:absolute;left:184px;top:64px;height:30px;border-radius:15px;background:rgba(255,255,255,.95)}
.fx-wr b+b{top:118px;background:rgba(255,255,255,.62)}`,
    html: `<div class="fx-wn" id="${id}" ${CHROME}>${row(470, 1)}${row(380, 0.8)}${row(430, 0.55)}</div>`,
  };
};

const masthead: Draw = (ctx, id, color, words) => {
  const top = between(under(ctx) + 120, 940, 1330);
  const { theme } = ctx;
  const longest = words.split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).reduce((best, word) => ([...word].length > [...best].length ? word : best), "");
  const word = longest.charAt(0).toUpperCase() + longest.slice(1);
  const opening = [...word].slice(0, 3).length < 3 || [...word].length === 3 ? word : [...word].slice(0, 2).join("");
  const size = Math.round(Math.min((ctx.height - top) * 1.12, (ctx.width - 120) / (theme.set.display ? textWidth(opening, theme.set.display) : 1.4)));
  return {
    top,
    css: `.fx-mh{position:absolute;left:0;top:${top}px;width:${ctx.width}px;height:${ctx.height - top}px;overflow:hidden;background:${color}}
.fx-mh b{position:absolute;left:84px;bottom:${-Math.round(size * 0.2)}px;white-space:nowrap;font:${theme.set.displayWeight ?? 800} ${size}px/1 "${theme.type.display}";letter-spacing:-.03em;color:${theme.ground}}`,
    html: `<div class="fx-mh" id="${id}" aria-hidden="true" ${CHROME} data-layout-ignore><b>${escapeHtml(word)}</b></div>`,
  };
};

const section: Draw = (ctx, id, color) => {
  const top = between(under(ctx) + 130, 960, 1300);
  const { ink, ground } = { ink: ctx.theme.palette.ink, ground: ctx.theme.ground };
  const tall = ctx.height - top;
  const [left, right] = [132, 948];
  const profile = `M-10 ${tall + 10}V330H${left}V210H330V330H430V270H650V330H750V210H${right}V330H${ctx.width + 10}V${tall + 10}Z`;
  const ticks = Array.from({ length: 25 }, (_, i) => `<path d="M${left + ((right - left) * i) / 24} ${i % 6 === 0 ? 84 : 98}V118"/>`).join("");
  const faint = mix(ground, ink, 0.42);
  return {
    top: top + 60,
    css: `.fx-sc{position:absolute;left:0;top:${top}px;width:${ctx.width}px;height:${tall}px;overflow:hidden}
.fx-sc svg{position:absolute;left:0;top:0}`,
    html: `<div class="fx-sc" id="${id}" ${CHROME}><svg width="${ctx.width}" height="${tall}" viewBox="0 0 ${ctx.width} ${tall}" fill="none"><defs><pattern id="${id}-h" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V30" stroke="${color}" stroke-width="7"/></pattern></defs><g stroke="${faint}" stroke-width="3">${ticks}</g><g stroke="${color}" stroke-width="4"><path d="M${left} 40H${right}"/><path d="M${left} 10V196M${right} 10V196"/></g><g fill="${color}"><path d="M${left} 40l34 -11v22z"/><path d="M${right} 40l-34 -11v22z"/></g><path d="${profile}" fill="${mix(ground, color, 0.1)}"/><path d="${profile}" fill="url(#${id}-h)" fill-opacity=".62"/><path d="${profile}" stroke="${ink}" stroke-width="6" stroke-linejoin="miter"/><path d="M540 150V${tall}" stroke="${ink}" stroke-width="4" stroke-dasharray="46 14 8 14"/></svg></div>`,
  };
};

const cutouts: Draw = (ctx, id, color) => {
  const top = between(under(ctx) + 170, 980, 1330);
  const { theme } = ctx;
  const tall = ctx.height - top;
  const sheets = [
    { fill: theme.palette.surface, d: `M-60 150L70 96 190 118 318 52 452 30 566 74 700 60 842 118 958 92 1140 160V${tall + 80}H-60Z` },
    { fill: mix(color, theme.palette.surface, 0.34), d: `M-60 330L96 262 214 276 372 330 498 306 640 226 774 204 902 238 1012 204 1140 226V${tall + 80}H-60Z` },
    { fill: color, d: `M-60 432L60 420 208 468 344 452 486 504 622 486 768 420 914 436 1140 372V${tall + 80}H-60Z` },
  ];
  return {
    top: top + 80,
    css: `.fx-cu{position:absolute;left:0;top:${top}px;width:${ctx.width}px;height:${tall}px;overflow:hidden}
.fx-cu path{filter:drop-shadow(0 -8px 0 rgba(43,23,16,.26)) drop-shadow(0 -14px 22px rgba(43,23,16,.2))}`,
    html: `<div class="fx-cu" id="${id}" ${CHROME}><svg width="${ctx.width}" height="${tall}" viewBox="0 0 ${ctx.width} ${tall}">${sheets.map((sheet) => `<path d="${sheet.d}" fill="${sheet.fill}"/>`).join("")}</svg></div>`,
  };
};

const FEET: Readonly<Record<SceneContext["theme"]["foot"], Draw>> = { horizon, window, masthead, section, cutouts };

export function foot(ctx: SceneContext, color: string, words: string): Foot {
  const id = `${ctx.id}-hz`;
  if (ctx.behind && ctx.theme.foot !== "horizon") return { id, css: "", html: `<i id="${id}"></i>`, around: { left: 0, top: ctx.height, right: ctx.width, bottom: ctx.height } };
  const { top, css, html } = FEET[ctx.theme.foot](ctx, id, color, words);
  return { id, css, html, around: { left: 0, top, right: ctx.width, bottom: ctx.height } };
}
