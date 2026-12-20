export type GlassOptics = {
  refraction: number;
  thickness: number;
  bevel: number;
  dispersion: number;
  frost: number;
  specular: number;
  tint: number;
  saturation: number;
  zoom: number;
};

export const defaultOptics: GlassOptics = {
  refraction: 1.5,
  thickness: 30,
  bevel: 22,
  dispersion: 0.35,
  frost: 1.5,
  specular: 0.55,
  tint: 0.1,
  saturation: 1.5,
  zoom: 0,
};

export const opticsPresets = {
  water: { refraction: 1.33, thickness: 22, bevel: 26, dispersion: 0.15, frost: 0.5, specular: 0.45, tint: 0.06, saturation: 1.3, zoom: 0 },
  crystal: { refraction: 1.6, thickness: 40, bevel: 18, dispersion: 0.55, frost: 0, specular: 0.75, tint: 0.04, saturation: 1.6, zoom: 0 },
  ice: { refraction: 1.31, thickness: 26, bevel: 30, dispersion: 0.1, frost: 6, specular: 0.4, tint: 0.22, saturation: 1.2, zoom: 0 },
  prism: { refraction: 1.9, thickness: 48, bevel: 34, dispersion: 1, frost: 0, specular: 0.6, tint: 0.02, saturation: 1.8, zoom: 0 },
} satisfies Record<string, GlassOptics>;

export type OpticsPreset = keyof typeof opticsPresets;

export const opticsLimits: Record<keyof GlassOptics, { min: number; max: number; step: number }> = {
  refraction: { min: 1, max: 2.4, step: 0.01 },
  thickness: { min: 0, max: 80, step: 1 },
  bevel: { min: 4, max: 80, step: 1 },
  dispersion: { min: 0, max: 1, step: 0.01 },
  frost: { min: 0, max: 12, step: 0.1 },
  specular: { min: 0, max: 1, step: 0.01 },
  tint: { min: 0, max: 0.6, step: 0.01 },
  saturation: { min: 1, max: 2, step: 0.01 },
  zoom: { min: 0, max: 0.6, step: 0.01 },
};

export function surfaceHeight(inside: number, optics: Pick<GlassOptics, "bevel" | "thickness">): number {
  const t = Math.min(1, Math.max(0, inside / Math.max(optics.bevel, 0.001)));
  return optics.thickness * Math.pow(1 - Math.pow(1 - t, 4), 0.25);
}

export function edgeDisplacement(inside: number, optics: Pick<GlassOptics, "bevel" | "thickness" | "refraction">): number {
  if (inside <= 0 || inside >= optics.bevel || optics.thickness <= 0) return 0;
  const step = 0.5;
  const before = Math.max(inside - step, 0);
  const slope = (surfaceHeight(inside + step, optics) - surfaceHeight(before, optics)) / (inside + step - before);
  const incidence = Math.atan(slope);
  const refracted = Math.asin(Math.min(1, Math.max(-1, Math.sin(incidence) / Math.max(optics.refraction, 1))));
  return surfaceHeight(inside, optics) * Math.tan(incidence - refracted);
}

function roundedRect(x: number, y: number, halfWidth: number, halfHeight: number, radius: number): { distance: number; nx: number; ny: number } {
  const r = Math.min(radius, halfWidth, halfHeight);
  const qx = Math.abs(x) - halfWidth + r;
  const qy = Math.abs(y) - halfHeight + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const distance = Math.min(Math.max(qx, qy), 0) + outside - r;
  const sx = x < 0 ? -1 : 1;
  const sy = y < 0 ? -1 : 1;
  if (qx > 0 && qy > 0) return { distance, nx: (qx / outside) * sx, ny: (qy / outside) * sy };
  return qx > qy ? { distance, nx: sx, ny: 0 } : { distance, nx: 0, ny: sy };
}

export type GlassMap = { href: string; scale: number };

const cache = new Map<string, GlassMap>();
const light = { x: -0.6, y: -0.8 };

export function buildGlassMap(width: number, height: number, radius: number, optics: GlassOptics): GlassMap {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const key = [w, h, Math.round(radius), optics.refraction, optics.thickness, optics.bevel, optics.zoom].join("|");
  const cached = cache.get(key);
  if (cached) return cached;

  const factor = Math.max(1, Math.max(w, h) / 360);
  const mapWidth = Math.ceil(w / factor);
  const mapHeight = Math.ceil(h / factor);
  const profile = Array.from({ length: Math.ceil(optics.bevel) + 2 }, (_, index) => edgeDisplacement(index, optics));
  const edgeMax = profile.reduce((max, value) => Math.max(max, value), 0);
  const zoomMax = Math.max(w, h) * 0.5 * optics.zoom * 0.5;
  const max = Math.max(edgeMax + zoomMax, 0.001);
  const sample = (inside: number) => {
    const index = Math.floor(inside);
    const fraction = inside - index;
    return (profile[index] ?? 0) * (1 - fraction) + (profile[index + 1] ?? 0) * fraction;
  };

  const canvas = document.createElement("canvas");
  canvas.width = mapWidth;
  canvas.height = mapHeight;
  const context = canvas.getContext("2d");
  if (!context) return { href: "", scale: 0 };
  const image = context.createImageData(mapWidth, mapHeight);
  const rim = optics.bevel * 0.3 + 0.5;

  for (let row = 0; row < mapHeight; row += 1) {
    for (let column = 0; column < mapWidth; column += 1) {
      const x = (column + 0.5) * factor - w / 2;
      const y = (row + 0.5) * factor - h / 2;
      const shape = roundedRect(x, y, w / 2, h / 2, radius);
      const inside = -shape.distance;
      const offset = (row * mapWidth + column) * 4;
      if (inside <= 0) {
        image.data[offset] = 128;
        image.data[offset + 1] = 128;
        image.data[offset + 2] = 0;
        image.data[offset + 3] = 255;
        continue;
      }
      const amount = sample(inside);
      const dx = -shape.nx * amount - x * optics.zoom * 0.5;
      const dy = -shape.ny * amount - y * optics.zoom * 0.5;
      const facing = shape.nx * light.x + shape.ny * light.y;
      const glow = (Math.pow(Math.max(facing, 0), 2) + 0.45 * Math.pow(Math.max(-facing, 0), 2)) * Math.exp(-inside / rim);
      image.data[offset] = Math.round(128 + 127 * (dx / max));
      image.data[offset + 1] = Math.round(128 + 127 * (dy / max));
      image.data[offset + 2] = Math.round(255 * Math.min(1, glow));
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const result = { href: canvas.toDataURL("image/png"), scale: max * 2 };
  if (cache.size > 64) cache.clear();
  cache.set(key, result);
  return result;
}

export function opticsToProps(optics: GlassOptics): string {
  const entries = (Object.keys(defaultOptics) as Array<keyof GlassOptics>).filter((key) => optics[key] !== defaultOptics[key]);
  if (!entries.length) return "{}";
  return `{ ${entries.map((key) => `${key}: ${Number(optics[key].toFixed(2))}`).join(", ")} }`;
}
