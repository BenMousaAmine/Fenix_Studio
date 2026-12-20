type Rgb = readonly [number, number, number];

export const MIDDLE = 0.18;

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const hex = (value: Rgb): string => `#${value.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

export function mix(a: string, b: string, amount: number): string {
  const from = rgb(a);
  const to = rgb(b);
  return hex([0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * amount) as unknown as Rgb);
}

export function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function readable(color: string, on: string, least: number): string {
  const toward = luminance(on) > MIDDLE ? "#000000" : "#FFFFFF";
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, toward, step / 20);
    if (contrast(candidate, on) >= least) return candidate;
  }
  return toward;
}

export const alpha = (color: string, value: number): string => `rgba(${rgb(color).join(",")},${value})`;

export function over(color: string): string {
  return contrast("#FFFFFF", color) >= contrast("#0E0F12", color) ? "#FFFFFF" : "#0E0F12";
}
