import { z } from "zod";
import { escapeHtml } from "../compile/html.ts";
import { animator, BASE_CSS, cast, cueList, framed, frames, round, strong, tooMany, fitFont } from "./kit.ts";
import { defineScene } from "./types.ts";

const text = z.string().min(1);
const WIDTH = 820;
const HEIGHT = 582;
const ROOM = 550;

const slotY = (slot: number): number => 94 + slot * 168;
const slotOpacity = (slot: number): number => (slot < 3 ? 1 : 0);

export const notificationStack = defineScene({
  name: "notification-stack",
  slots: ["panel"],
  props: z
    .strictObject({
      title: text,
      badge: text.optional(),
      cards: z
        .array(z.strictObject({ title: text, detail: z.string().default(""), accent: text.optional() }))
        .min(2)
        .max(8),
      resting: z.int().min(1).default(2),
    })
    .superRefine((props, ctx) => {
      if (props.resting >= props.cards.length) {
        ctx.addIssue({ code: "custom", path: ["resting"], message: `leaves no card to drop (${props.cards.length} cards)` });
      }
    }),
  cues: { drops: { many: true, required: true } },
  check: (props, counts) => tooMany("drops", counts["drops"] ?? 0, props.cards.length - props.resting, "cards left to drop"),
  box: () => ({ width: WIDTH, height: HEIGHT, textHeight: HEIGHT }),
  render: (props, ctx) => {
    const { id, theme } = ctx;
    const p = theme.palette;
    const f = (n: number): number => frames(ctx, n);
    const cards = props.cards
      .map(
        (card, i) =>
          `<div class="ns-c" id="${id}-c${i}" style="z-index:${i + 1}"><div class="ns-i"><svg viewBox="0 0 64 64"><path d="M14 33 L27 46 L51 18"/></svg></div><div><div class="ns-t" style="font-size:${Math.max(49, fitFont(card.title, ROOM, 50, 0.6, theme.set.body))}px">${escapeHtml(card.title)}</div><div class="ns-d" style="font-size:${Math.max(49, fitFont(`${card.accent ?? ""} ${card.detail}`, ROOM, 50, 0.62, theme.set.body))}px">${card.accent ? `<span>${escapeHtml(card.accent)}</span> ` : ""}${escapeHtml(card.detail)}</div></div></div>`,
      )
      .join("");

    const tl = animator(theme.motion);
    const above = { y: slotY(0) - 200, opacity: 0, scale: 0.94, rotation: -1.2 };
    props.cards.forEach((_, i) => {
      const slot = props.resting - 1 - i;
      tl.set(`#${id}-c${i}`, i < props.resting ? { y: slotY(slot), opacity: slotOpacity(slot), scale: 1, rotation: 0 } : above, 0);
    });
    cueList(ctx, "drops").forEach((at, k) => {
      const start = Math.max(0, at - f(2));
      const newest = props.resting + k;
      tl.fromTo(`#${id}-c${newest}`, above, { y: slotY(0), opacity: 1, scale: 1, rotation: 0 }, start, 0.32, "back.out(1.7)");
      for (let j = 0; j < newest; j++) {
        const from = newest - 1 - j;
        if (from > 3) continue;
        tl.fromTo(
          `#${id}-c${j}`,
          { y: slotY(from), opacity: slotOpacity(from) },
          { y: slotY(from + 1), opacity: slotOpacity(from + 1) },
          start,
          0.28,
        );
      }
    });

    const css = `${BASE_CSS}
.ns-h{position:absolute;left:0;right:0;top:0;height:70px;display:flex;align-items:center;justify-content:space-between}
.ns-h span{font:${strong(theme, 800)} 50px/1 "${theme.type.body}";color:${p.ink}}
.ns-h b{font:${strong(theme, 700)} 50px/1 "${theme.type.body}";color:${p.concept};border:3px solid color-mix(in srgb,${p.concept} 70%,transparent);border-radius:${round(theme, 40)}px;padding:10px 24px}
.ns-c{position:absolute;left:0;top:0;width:${WIDTH}px;height:152px;border-radius:${round(theme, 34)}px;background:${p.surface};border:2px solid ${p.edge};box-shadow:${cast(theme, "0 18px 40px", 0.42)};display:flex;align-items:center;gap:28px;padding:0 32px}
.ns-i{flex:none;width:92px;height:92px;border-radius:${round(theme, 24)}px;background:${p.success};display:flex;align-items:center;justify-content:center}
.ns-i svg{width:54px;height:54px}
.ns-i path{fill:none;stroke:${theme.on.success};stroke-width:8;stroke-linecap:round;stroke-linejoin:round}
.ns-t{font:${strong(theme, 800)} 50px/1.1 "${theme.type.body}";color:${p.ink};white-space:nowrap}
.ns-d{font:${strong(theme, 600)} 50px/1.1 "${theme.type.mono}";color:${p.muted};margin-top:4px;white-space:nowrap}
.ns-d span{color:${p.concept}}`;
    const body = `<div class="ns-h"><span>${escapeHtml(props.title)}</span>${props.badge ? `<b>${escapeHtml(props.badge)}</b>` : ""}</div>${cards}`;
    return { css, html: `<div id="${id}-s">${framed(ctx, body)}</div>`, script: tl.script() };
  },
});
