import { alpha, mix } from "../colour.ts";
import { RIGS } from "../rigs.ts";
import { advances, dressed, edgeOf, house, stageInk, type LookPreset } from "./preset.ts";

const TITLE = "Fenix Bodoni";
const TITLE_FILE = "bodoni-moda-latin.woff2";
const TEXT = "Fenix Franklin";
const TEXT_FILE = "libre-franklin-latin.woff2";

export const editorial: LookPreset = {
  name: "editorial",
  title: { en: "Editorial", it: "Editoriale", fr: "Éditorial" },
  intent: {
    en: "A printed magazine page: white paper, black ink, thin rules, large Bodoni titles set to the left and a cropped word as big as a cover. Flat, square, no shadows. For opinions, stories and people.",
    it: "Una pagina di rivista stampata: carta bianca, inchiostro nero, filetti sottili, grandi titoli in Bodoni allineati a sinistra e una parola tagliata, grande come in copertina. Piatto, squadrato, senza ombre. Per opinioni, storie e persone.",
    fr: "Une page de magazine imprimée : papier blanc, encre noire, filets fins, grands titres en Bodoni alignés à gauche et un mot coupé, grand comme en couverture. Plat, carré, sans ombres. Pour les opinions, les histoires et les gens.",
  },
  reference: "style sheet r02-clean-os (bright, almost black text, red kept for what is wrong, size instead of colour) set like a printed magazine",
  home: "light",
  palettes: {
    light: { ground: "#FAFAF8", surface: "#FFFFFF", ink: "#141210", muted: "#5E5A55", edge: "#141210", concept: "#6A1B5A", loss: "#C8201A", payoff: "#1F6A3D" },
    dark: { ground: "#141210", surface: "#221F1C", ink: "#FAFAF8", muted: "#B8B2AA", edge: "#8C867F", concept: "#E5ABD6", loss: "#FF8A80", payoff: "#93D3A8" },
  },
  dress(c) {
    const light = c.mode === "light";
    const base = dressed(c);
    const rule = alpha(c.ink, light ? 0.13 : 0.18);
    const column = `linear-gradient(90deg,transparent 0 98px,${rule} 98px 100px,transparent 100px 538px,${rule} 538px 540px,transparent 540px 978px,${rule} 978px 980px,transparent 980px)`;
    const background = `${column},${c.ground}`;
    return {
      ...house,
      name: "editorial",
      ...base,
      palette: { ...base.palette, select: c.loss },
      on: { ...base.on, select: base.on.tag },
      fonts: [
        { family: TITLE, file: TITLE_FILE, weight: "500 900" },
        { family: TEXT, file: TEXT_FILE, weight: "400 900" },
      ],
      type: { display: TITLE, body: TEXT, mono: TEXT, hand: TITLE, typewriter: TEXT },
      set: { display: advances(TITLE_FILE, 800), body: advances(TEXT_FILE, 800), displayWeight: 800, lighten: 0, caps: "none", tracking: "-.025em", scale: 1.15, align: "left" },
      shape: { round: 0, disc: "0", tilt: 0, gloss: false, glow: false, side: edgeOf(c, c.ground, 0.08), depth: 0.28, cast: () => `0 0 0 3px ${c.ink}` },
      tag: { background: c.ink, color: c.ground },
      foot: "masthead",
      motion: {
        arrive: "wipe",
        tempo: 1.5,
        ease: { "back.out": "power3.out", "power2.out": "power3.out", "sine.inOut": "power3.inOut" },
      },
      cutting: { transition: "wipe", captions: "subtitle" },
      stage: {
        rigs: {
          ...RIGS,
          base: { ...RIGS.light, environment: 0.7 },
          light: {
            environment: 0.78,
            world: 0.7,
            areas: [
              { color: "#ffffff", intensity: 3, size: [2, 2], at: [-1.1, 1.8, 1.4] },
              { color: "#ffffff", intensity: 4, size: [1, 1.6], at: [1.5, 1, -1.2] },
            ],
            sun: { color: "#ffffff", intensity: 3.4, at: [-1.5, 1.7, 1.1] },
          },
        },
        follows: "look",
        backdrop: { light: `linear-gradient(${c.mode === "light" ? c.ground : "#FAFAF8"},${c.mode === "light" ? c.ground : "#FAFAF8"})`, dark: `linear-gradient(${c.mode === "dark" ? c.ground : "#141210"},${c.mode === "dark" ? c.ground : "#141210"})` },
        ...stageInk(c),
        shadow: { light: 0.42, dark: 0.6 },
        floor: "none",
        floorColor: c.edge,
        plinth: light ? "#1C1917" : "#EDEBE6",
        plain: mix(c.ink, c.surface, 0.45),
        surface: { metalness: 0, roughness: 0.62, clearcoat: 0, clearcoatRoughness: 0 },
      },
      panel: { ...house.panel, background, edge: c.ink, shadow: "none" },
      full: { background },
      finish: { texture: "film.png", opacity: 0.045, blend: "multiply", shade: "none" },
      caption: {
        ...house.caption,
        font: TEXT,
        size: 64,
        weight: 800,
        letterSpacing: "-.015em",
        uppercase: false,
        color: "#141210",
        box: "#FFFFFF",
        border: "0 solid #FFFFFF",
        radius: 0,
        padding: "10px 24px 14px",
        shadow: "none",
        tones: { plain: "#141210", concept: c.mode === "light" ? c.concept : "#6A1B5A", loss: "#C8201A", payoff: "#1F6A3D" },
        extra: "border-bottom:10px solid currentColor;",
        height: 108,
        y: { ...house.caption.y, full: 348, speaker: 348 },
        wide: 0.56,
      },
    };
  },
};
