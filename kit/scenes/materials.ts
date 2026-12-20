export interface Finish {
  readonly color: string;
  readonly metalness: number;
  readonly roughness: number;
  readonly clearcoat?: number;
  readonly clearcoatRoughness?: number;
  readonly transmission?: number;
  readonly ior?: number;
}

export const MATERIALS: Readonly<Record<string, Finish>> = {
  carbon: { color: "#17191c", metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 },
  anodized_red: { color: "#c4262e", metalness: 1, roughness: 0.32 },
  anodized_blue: { color: "#2a5bd7", metalness: 1, roughness: 0.32 },
  anodized_black: { color: "#1c1d21", metalness: 1, roughness: 0.38 },
  aluminum: { color: "#c9ced4", metalness: 1, roughness: 0.24 },
  steel: { color: "#9aa1a9", metalness: 1, roughness: 0.3 },
  brass: { color: "#c9a35a", metalness: 1, roughness: 0.28 },
  copper: { color: "#c27a4f", metalness: 1, roughness: 0.3 },
  plastic_black: { color: "#141518", metalness: 0, roughness: 0.55 },
  plastic_grey: { color: "#3b3f45", metalness: 0, roughness: 0.6 },
  plastic_white: { color: "#e8eaed", metalness: 0, roughness: 0.45 },
  gloss_white: { color: "#f2f3f5", metalness: 0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 },
  rubber_black: { color: "#101113", metalness: 0, roughness: 0.85 },
  rubber_orange: { color: "#ff6a13", metalness: 0, roughness: 0.6 },
  pcb_green: { color: "#1f6b3a", metalness: 0, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 },
  glass: { color: "#dfe8f0", metalness: 0, roughness: 0.03, transmission: 1, ior: 1.5 },
};

export const FALLBACK_MATERIAL: Finish = { color: "#8a9099", metalness: 0, roughness: 0.5 };

const SURFACES: Readonly<Record<string, Omit<Finish, "color">>> = {
  matte: { metalness: 0, roughness: 0.75 },
  satin: { metalness: 0, roughness: 0.45 },
  gloss: { metalness: 0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 },
  metal: { metalness: 1, roughness: 0.3 },
};

function painted(name: string): Finish | null {
  const match = /^(matte|satin|gloss|metal):(#[0-9a-fA-F]{6})$/.exec(name);
  return match ? { color: match[2]!, ...SURFACES[match[1]!]! } : null;
}

export function knownMaterial(name: string): boolean {
  return name in MATERIALS || painted(name) !== null;
}

export function finishOf(name: string): Finish {
  return MATERIALS[name] ?? painted(name) ?? FALLBACK_MATERIAL;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export interface Surface {
  readonly material: string;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export function stageFor(parts: readonly Surface[]): "dark" | "light" {
  let light = 0;
  let total = 0;
  for (const part of parts) {
    const [a, b, c] = [0, 1, 2].map((axis) => part.max[axis]! - part.min[axis]!);
    const area = a! * b! + b! * c! + a! * c!;
    light += luminance(finishOf(part.material).color) * area;
    total += area;
  }
  return total > 0 && light / total < 0.15 ? "light" : "dark";
}
