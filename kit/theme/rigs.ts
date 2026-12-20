export interface Light {
  readonly color: string;
  readonly intensity: number;
  readonly size: readonly [number, number];
  readonly at: readonly [number, number, number];
}

export interface Rig {
  readonly environment: number;
  readonly world: number;
  readonly areas: readonly Light[];
  readonly sun: { readonly color: string; readonly intensity: number; readonly at: readonly [number, number, number] };
}

export type Rigs = Readonly<Record<"base" | "dark" | "light", Rig>>;

export const RIGS: Rigs = {
  base: {
    environment: 0.4,
    world: 0.32,
    areas: [
      { color: "#fff1e0", intensity: 3.5, size: [1.2, 1.2], at: [-1.1, 1.6, 1.4] },
      { color: "#9fd4ff", intensity: 6, size: [0.6, 1.4], at: [1.5, 0.9, -1.3] },
      { color: "#ffffff", intensity: 1.8, size: [1.6, 1.0], at: [1.6, 0.3, 1.2] },
    ],
    sun: { color: "#fff4e6", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
  dark: {
    environment: 0.5,
    world: 0.36,
    areas: [
      { color: "#fff1e0", intensity: 3.5, size: [1.2, 1.2], at: [-1.1, 1.6, 1.4] },
      { color: "#9fd4ff", intensity: 16, size: [0.5, 1.6], at: [1.6, 0.8, -1.2] },
      { color: "#cfe4ff", intensity: 12, size: [0.5, 1.6], at: [-1.6, 0.7, -1.2] },
      { color: "#ffffff", intensity: 9, size: [2.0, 0.5], at: [0, 1.7, -1.5] },
      { color: "#ffffff", intensity: 2.2, size: [1.6, 1.0], at: [1.6, 0.3, 1.2] },
    ],
    sun: { color: "#fff4e6", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
  light: {
    environment: 0.6,
    world: 0.5,
    areas: [
      { color: "#fff6ec", intensity: 4, size: [1.4, 1.4], at: [-1.1, 1.6, 1.4] },
      { color: "#eef4ff", intensity: 6, size: [0.6, 1.4], at: [1.5, 0.9, -1.3] },
      { color: "#ffffff", intensity: 3, size: [1.6, 1.2], at: [1.6, 0.4, 1.2] },
    ],
    sun: { color: "#fffaf3", intensity: 2.2, at: [-0.7, 2.2, 1.0] },
  },
};
