import { alpha, mix } from "../colour.ts";
import { RIGS } from "../rigs.ts";
import { advances, dressed, edgeOf, house, stageInk, type LookPreset } from "./preset.ts";

const FAMILY = "Fenix Bricolage";
const FILE = "bricolage-grotesque-latin.woff2";

export const warm: LookPreset = {
  name: "warm",
  title: { en: "Warm paper", it: "Carta calda", fr: "Papier chaud" },
  intent: {
    en: "Cut paper on a work table: ochre sheet with visible fibres, cream cards with hard paper shadows, slightly crooked strips, chunky letters. Things are laid down by hand. For food, plants, crafts, home and people.",
    it: "Carta ritagliata su un tavolo da lavoro: foglio ocra con le fibre a vista, card color crema con ombre nette da carta, strisce un po' storte, lettere cicciotte. Le cose vengono posate a mano. Per cibo, piante, artigianato, casa e persone.",
    fr: "Du papier découpé sur une table de travail : feuille ocre aux fibres visibles, cartes crème aux ombres nettes, bandes un peu de travers, lettres rondes et épaisses. Les choses sont posées à la main. Pour la cuisine, les plantes, l'artisanat, la maison et les gens.",
  },
  reference: "recipe tactile-paper of ghost-editor (printed paper, pieces laid down by hand) with the ochre, petrol and brick of 1970s cut-paper posters",
  home: "light",
  palettes: {
    light: { ground: "#E3A94A", surface: "#FBF1DE", ink: "#2B1710", muted: "#573417", edge: "#C98F35", concept: "#0F4550", loss: "#86190C", payoff: "#1D4A29" },
    dark: { ground: "#2B1710", surface: "#40261A", ink: "#FBF1DE", muted: "#DFC59B", edge: "#6B452E", concept: "#F2B84B", loss: "#FF9C7E", payoff: "#B4D796" },
  },
  dress(c) {
    const light = c.mode === "light";
    const shadow = light ? "74,38,10" : "0,0,0";
    const background = `radial-gradient(80% 50% at 30% 10%,${alpha("#FFFFFF", light ? 0.2 : 0.05)},transparent 70%),radial-gradient(90% 60% at 80% 100%,rgba(${shadow},.2),transparent 70%),${c.ground}`;
    return {
      ...house,
      name: "warm",
      ...dressed(c),
      fonts: [{ family: FAMILY, file: FILE, weight: "400 800" }],
      type: { display: FAMILY, body: FAMILY, mono: FAMILY, hand: FAMILY, typewriter: FAMILY },
      set: { display: advances(FILE, 800), body: advances(FILE, 800), displayWeight: 800, lighten: 0, caps: "none", tracking: "-.03em", scale: 1.12, align: "center" },
      shape: { round: 0.35, disc: "50%", tilt: 1.3, gloss: false, glow: false, side: edgeOf(c, c.ground, 0.12), depth: 0.8, cast: (value) => `7px 11px 0 rgba(${shadow},${Math.round(value * 62) / 100}),0 22px 34px rgba(${shadow},${Math.round(value * 40) / 100})` },
      tag: { background: c.surface, color: c.ink },
      foot: "cutouts",
      motion: { arrive: "settle", tempo: 1.2, ease: { "power3.out": "back.out(1.2)", "power2.inOut": "power3.inOut" } },
      cutting: { transition: "push", captions: "kinetic" },
      stage: {
        rigs: {
          ...RIGS,
          base: {
            environment: 0.72,
            world: 0.42,
            areas: [
              { color: "#ffdca6", intensity: 8, size: [1.3, 1.3], at: [-1.2, 1.4, 1.3] },
              { color: "#ffe9cc", intensity: 5, size: [0.8, 1.4], at: [1.5, 0.9, -1.2] },
            ],
            sun: { color: "#ffd9a0", intensity: 3.6, at: [-1.3, 1.7, 1.0] },
          },
          light: {
            environment: 0.56,
            world: 0.46,
            areas: [
              { color: "#ffdfae", intensity: 5, size: [1.3, 1.3], at: [-1.2, 1.4, 1.3] },
              { color: "#fff0d8", intensity: 8, size: [0.8, 1.4], at: [1.5, 0.9, -1.2] },
              { color: "#ffe6c2", intensity: 2.4, size: [1.6, 1.2], at: [1.6, 0.4, 1.2] },
            ],
            sun: { color: "#ffd9a0", intensity: 3.2, at: [-1.3, 1.7, 1.0] },
          },
        },
        follows: "look",
        backdrop: {
          light: `radial-gradient(70% 42% at 50% 44%,${alpha("#FFF3D6", 0.55)} 0%,${alpha("#FFF3D6", 0)} 100%)`,
          dark: `radial-gradient(70% 42% at 50% 44%,${alpha("#F2B84B", 0.2)} 0%,${alpha("#F2B84B", 0)} 100%)`,
        },
        ...stageInk(c),
        shadow: { light: 0.4, dark: 0.55 },
        floor: "disc",
        floorColor: light ? "#F3E2C2" : "#5A3826",
        plinth: light ? "#F3E2C2" : "#5A3826",
        plain: mix(c.ink, c.surface, 0.45),
        surface: { metalness: 0, roughness: 0.86, clearcoat: 0, clearcoatRoughness: 0 },
      },
      panel: { ...house.panel, background, edge: c.surface, shadow: `0 8px 0 rgba(${shadow},.35)` },
      full: { background },
      finish: { texture: "paper.png", opacity: 0.6, blend: "soft-light", shade: "none" },
      caption: {
        ...house.caption,
        font: FAMILY,
        size: 80,
        weight: 800,
        lineHeight: 1,
        letterSpacing: "-.025em",
        uppercase: false,
        color: "#2B1710",
        box: "#FBF1DE",
        border: "0 solid #FBF1DE",
        radius: 5,
        padding: "12px 32px 20px",
        shadow: "6px 9px 0 rgba(43,23,16,.5)",
        tones: { plain: "#2B1710", concept: "#FBF1DE", loss: "#FBF1DE", payoff: "#FBF1DE" },
        fills: { plain: "#FBF1DE", concept: light ? c.concept : "#0F4550", loss: "#86190C", payoff: "#1D4A29" },
        extra: "rotate:-1.6deg;",
        height: 126,
        y: { ...house.caption.y, full: 382, speaker: 382 },
        wide: 0.53,
        enter: { from: { scale: 1.1, rotation: -3 }, seconds: 0.2, ease: "back.out(1.6)" },
      },
    };
  },
};
