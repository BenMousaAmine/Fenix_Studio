import { alpha, mix, over, readable } from "../colour.ts";
import { RIGS } from "../rigs.ts";
import { advances, dressed, edgeOf, house, stageInk, type LookPreset } from "./preset.ts";

const FAMILY = "Fenix Geist";
const FILE = "geist-latin.woff2";

export const fenix: LookPreset = {
  name: "fenix",
  title: { en: "Fenix", it: "Fenix", fr: "Fenix" },
  intent: {
    en: "The house look: a clean product interface in daylight. White rounded cards with soft shadows, one blue, a fine grid, springy moves. For software, services and how-to videos.",
    it: "Il look di casa: un'interfaccia pulita, in piena luce. Card bianche arrotondate con ombre morbide, un solo blu, una griglia sottile, movimenti a molla. Per software, servizi e video che spiegano come si fa.",
    fr: "Le look maison : une interface nette, en pleine lumière. Cartes blanches arrondies aux ombres douces, un seul bleu, une grille fine, des mouvements à ressort. Pour les logiciels, les services et les tutoriels.",
  },
  reference: "FenixUI tokens (colour, elevation, motion, Geist) and the hero and glass panel of its landing page",
  home: "light",
  palettes: {
    light: { ground: "#F8F9FB", surface: "#FFFFFF", ink: "#171B22", muted: "#535861", edge: "#DADEE5", concept: "#226CFF", loss: "#CE222C", payoff: "#007136" },
    dark: { ground: "#0C0E12", surface: "#1A1D23", ink: "#EAEDF2", muted: "#A9AEB7", edge: "#2E333C", concept: "#8AB4FF", loss: "#FF9C98", payoff: "#7BDCA0" },
  },
  dress(c) {
    const light = c.mode === "light";
    const line = alpha(c.ink, light ? 0.075 : 0.09);
    const background = `radial-gradient(90% 46% at 50% 4%,${alpha(c.concept, light ? 0.17 : 0.26)},transparent 72%),radial-gradient(82% 58% at 50% 34%,transparent 20%,${c.ground} 92%),linear-gradient(${line} 2px,transparent 2px) 0 0/90px 90px,linear-gradient(90deg,${line} 2px,transparent 2px) 0 0/90px 90px,${c.ground}`;
    const tint = light ? "23,27,34" : "0,0,0";
    return {
      ...house,
      name: "fenix",
      ...dressed(c),
      fonts: [{ family: FAMILY, file: FILE, weight: "400 800" }],
      type: { display: FAMILY, body: FAMILY, mono: FAMILY, hand: FAMILY, typewriter: FAMILY },
      set: { display: advances(FILE, 700), body: advances(FILE, 700), displayWeight: 700, lighten: 100, caps: "none", tracking: "-.04em", scale: 1.06, align: "center" },
      shape: {
        round: 0.9,
        disc: "50%",
        tilt: 0,
        gloss: false,
        glow: false,
        side: edgeOf(c, c.concept, 0.35),
        depth: 0.35,
        cast: (value) => `0 4px 10px rgba(${tint},${Math.round(value * 14) / 100}),0 26px 60px rgba(${tint},${Math.round(value * 36) / 100}),0 60px 110px rgba(${tint},${Math.round(value * 20) / 100})`,
      },
      tag: { background: mix(c.ground, c.concept, 0.14), color: readable(c.concept, mix(c.ground, c.concept, 0.14), 4.6) },
      foot: "window",
      motion: { arrive: "spring", tempo: 1.25, ease: { "power3.out": "expo.out", "power2.inOut": "power4.inOut", "power3.inOut": "power4.inOut" } },
      cutting: { transition: "push", captions: "active" },
      stage: {
        rigs: {
          ...RIGS,
          base: { ...RIGS.light, environment: 0.62 },
          light: {
            environment: 0.66,
            world: 0.52,
            areas: [
              { color: "#ffffff", intensity: 4.4, size: [1.5, 1.5], at: [-1.1, 1.6, 1.4] },
              { color: "#cfe0ff", intensity: 9, size: [0.6, 1.5], at: [1.5, 0.9, -1.3] },
              { color: "#e6eeff", intensity: 3.2, size: [1.6, 1.2], at: [1.6, 0.4, 1.2] },
            ],
            sun: { color: "#ffffff", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
          },
        },
        follows: "look",
        backdrop: {
          light: `radial-gradient(64% 36% at 50% 46%,rgba(255,255,255,.95) 0%,rgba(255,255,255,0) 100%)`,
          dark: `radial-gradient(64% 36% at 50% 46%,${alpha(c.concept, 0.2)} 0%,${alpha(c.concept, 0)} 100%)`,
        },
        ...stageInk(c),
        shadow: { light: 0.24, dark: 0.5 },
        floor: "none",
        floorColor: c.edge,
        plinth: mix(c.surface, c.concept, 0.42),
        plain: mix(c.ink, c.surface, 0.5),
        surface: null,
      },
      panel: { ...house.panel, background, edge: c.edge, shadow: `0 10px 40px rgba(${tint},.16)` },
      full: { background },
      caption: {
        ...house.caption,
        font: FAMILY,
        size: 66,
        weight: 700,
        letterSpacing: "-.025em",
        uppercase: false,
        color: "#171B22",
        box: "#FFFFFF",
        border: "2px solid #DADEE5",
        radius: 30,
        padding: "13px 32px 17px",
        shadow: "0 4px 10px rgba(23,27,34,.12),0 18px 44px rgba(23,27,34,.22)",
        tones: { plain: "#171B22", concept: over(readable(c.concept, "#FFFFFF", 4.6)), loss: "#FFFFFF", payoff: "#FFFFFF" },
        fills: { plain: "#FFFFFF", concept: readable(c.concept, "#FFFFFF", 4.6), loss: "#CE222C", payoff: "#007136" },
        height: 108,
        y: { ...house.caption.y, full: 350, speaker: 350 },
        wide: 0.54,
        enter: { from: { scale: 0.9, y: 14 }, seconds: 0.22, ease: "back.out(1.8)" },
      },
    };
  },
};
