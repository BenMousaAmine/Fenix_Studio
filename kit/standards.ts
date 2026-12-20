export const STANDARDS = {
  margin: 0.2,
  composition: {
    emptyBand: 0.25,
    subjectHeight: 0.55,
    subjectWidth: 0.8,
    offset: 0.08,
  },
  text: {
    label: 44,
    caption: 64,
    title: 96,
    estimate: 0.08,
    families: 2,
    colours: 3,
  },
  motion: {
    shotsPer15: 3,
    closeShare: 0.4,
    closeHidden: 0.25,
  },
  face: {
    least: 0.25,
    most: 0.45,
    eyesTop: 0.3,
    eyesBottom: 0.42,
  },
  intake: {
    edge: 0.005,
    distance: [0.8, 0.5],
    framing: [0, 0.15],
    eyes: [0, 0.08],
    highlights: [0.02, 0.1],
    shadows: [0.05, 0.15],
    skinHue: 54,
    skin: [10, 18],
    backdrop: [14, 28],
    sharpness: [150, 60],
    resolution: [1.5, 1],
    noise: [-55, -45],
    echo: [0.18, 0.3],
    clipping: [0, 20],
  },
} as const;

export type Level = "block" | "warn";

export const OWNERS = ["director", "cinematographer", "modeller", "colorist", "art-director", "sound-designer"] as const;
export type Owner = (typeof OWNERS)[number];

export function above(value: number, limit: number): Level | null {
  if (value <= limit) return null;
  return value > limit * (1 + STANDARDS.margin) ? "block" : "warn";
}

export function below(value: number, limit: number): Level | null {
  if (value >= limit) return null;
  return value < limit * (1 - STANDARDS.margin) ? "block" : "warn";
}
