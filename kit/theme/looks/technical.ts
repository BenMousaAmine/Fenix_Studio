import { alpha, over } from "../colour.ts";
import { RIGS } from "../rigs.ts";
import { advances, dressed, house, stageInk, type LookPreset } from "./preset.ts";

const TITLE = "Fenix Barlow";
const TITLE_FILE = "barlow-condensed-600.woff2";
const TEXT = "Fenix Mono";
const TEXT_FILE = "jetbrains-mono-latin.woff2";

export const technical: LookPreset = {
  name: "technical",
  title: { en: "Technical", it: "Tecnico", fr: "Technique" },
  intent: {
    en: "A product sheet drawn by an engineer: graphite, measured grid, tall condensed capitals, monospaced notes, dimension lines and section hatching in signal amber. Precise and dry, things switch on. For products, electronics and how things are made.",
    it: "Una scheda prodotto disegnata da un progettista: grafite, griglia quotata, maiuscole alte e strette, note a spaziatura fissa, linee di quota e tratteggi di sezione in ambra. Preciso e asciutto, le cose si accendono. Per prodotti, elettronica e come sono fatte le cose.",
    fr: "Une fiche produit dessinée par un ingénieur : graphite, grille cotée, capitales hautes et étroites, notes à chasse fixe, lignes de cote et hachures de coupe en ambre. Précis et sec, les choses s'allument. Pour les produits, l'électronique et la fabrication.",
  },
  reference: "engineering drawing conventions (ISO 128 section hatching, dimension lines with arrows) as seen on component data sheets",
  home: "dark",
  palettes: {
    dark: { ground: "#131517", surface: "#1E2124", ink: "#ECEFF1", muted: "#A3ABB2", edge: "#50575D", concept: "#FFB224", loss: "#FF7A5C", payoff: "#6FDB95" },
    light: { ground: "#E8EBED", surface: "#F8F9FA", ink: "#131517", muted: "#4A5258", edge: "#9AA3AA", concept: "#8A4F00", loss: "#B3240E", payoff: "#0E6735" },
  },
  dress(c) {
    const light = c.mode === "light";
    const fine = alpha(c.ink, light ? 0.07 : 0.05);
    const bold = alpha(c.ink, light ? 0.14 : 0.1);
    const grid = (size: number, color: string): string => `linear-gradient(${color} 2px,transparent 2px) 0 0/${size}px ${size}px,linear-gradient(90deg,${color} 2px,transparent 2px) 0 0/${size}px ${size}px`;
    const background = `${grid(216, bold)},${grid(54, fine)},${c.ground}`;
    return {
      ...house,
      name: "technical",
      ...dressed(c),
      fonts: [
        { family: TITLE, file: TITLE_FILE, weight: "600" },
        { family: TEXT, file: TEXT_FILE, weight: "100 800" },
      ],
      type: { display: TITLE, body: TEXT, mono: TEXT, hand: TITLE, typewriter: TEXT },
      set: { display: advances(TITLE_FILE, 600), body: advances(TEXT_FILE, 700), displayWeight: 600, lighten: 100, caps: "all", tracking: "0", scale: 1.6, align: "left" },
      shape: { round: 0.12, disc: "6px", tilt: 0, gloss: false, glow: false, side: "#05070c", depth: 0.7, cast: () => `0 0 0 2px ${c.edge}` },
      tag: { background: c.concept, color: over(c.concept) },
      foot: "section",
      motion: { arrive: "snap", tempo: 0.8, ease: { "back.out": "power4.out", "power3.out": "power4.out", "power2.inOut": "power4.inOut", "sine.inOut": "power2.inOut" } },
      cutting: { transition: "whip", captions: "active" },
      stage: {
        rigs: {
          ...RIGS,
          base: {
            environment: 0.34,
            world: 0.3,
            areas: [
              { color: "#fff4e2", intensity: 1.8, size: [1.2, 1.2], at: [-1.1, 1.6, 1.4] },
              { color: "#ffd596", intensity: 7, size: [0.4, 1.6], at: [1.6, 0.8, -1.2] },
              { color: "#ffffff", intensity: 5, size: [0.4, 1.6], at: [-1.6, 0.7, -1.2] },
            ],
            sun: { color: "#fff4e6", intensity: 1.5, at: [-0.7, 2.2, 1.0] },
          },
          dark: {
            environment: 0.62,
            world: 0.42,
            areas: [
              { color: "#fff4e2", intensity: 4.4, size: [1.1, 1.1], at: [-1.1, 1.6, 1.4] },
              { color: "#ffd596", intensity: 22, size: [0.4, 1.8], at: [1.6, 0.8, -1.2] },
              { color: "#dfe8f0", intensity: 18, size: [0.4, 1.8], at: [-1.6, 0.7, -1.2] },
              { color: "#ffffff", intensity: 13, size: [2.2, 0.4], at: [0, 1.7, -1.5] },
              { color: "#ffffff", intensity: 3.4, size: [1.6, 1.0], at: [1.6, 0.3, 1.2] },
            ],
            sun: { color: "#fff4e6", intensity: 2.4, at: [-0.7, 2.2, 1.0] },
          },
        },
        follows: "look",
        backdrop: {
          dark: "radial-gradient(70% 40% at 50% 46%,rgba(236,239,241,.2) 0%,rgba(236,239,241,0) 100%)",
          light: "radial-gradient(70% 40% at 50% 46%,rgba(255,255,255,.8) 0%,rgba(255,255,255,0) 100%)",
        },
        ...stageInk(c),
        shadow: { light: 0.26, dark: 0.5 },
        floor: "grid",
        floorColor: c.concept,
        plinth: c.edge,
        plain: c.edge,
        surface: { metalness: 0.35, roughness: 0.5, clearcoat: 0, clearcoatRoughness: 0 },
      },
      panel: { ...house.panel, background, edge: c.concept, shadow: "none" },
      full: { background },
      finish: { texture: "film.png", opacity: 0.12, blend: "soft-light", shade: "radial-gradient(90% 70% at 50% 46%,transparent 60%,rgba(0,0,0,.34) 100%)" },
      caption: {
        ...house.caption,
        font: TITLE,
        size: 78,
        weight: 600,
        lineHeight: 1,
        letterSpacing: ".01em",
        uppercase: true,
        color: "#ECEFF1",
        box: "#131517",
        border: "3px solid #FFB224",
        radius: 4,
        padding: "8px 26px 12px",
        shadow: "none",
        tones: { plain: "#ECEFF1", concept: "#131517", loss: "#131517", payoff: "#131517" },
        fills: { plain: "#131517", concept: c.mode === "dark" ? c.concept : "#FFB224", loss: "#FF7A5C", payoff: "#6FDB95" },
        height: 106,
        y: { ...house.caption.y, full: 348, speaker: 348 },
        wide: 0.44,
        enter: { from: { x: -26, opacity: 0 }, seconds: 0.1, ease: "steps(3)" },
      },
    };
  },
};
