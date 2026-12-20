type LiquidGlassPreset = "water" | "crystal" | "ice" | "prism";

type LiquidGlassWallpaper = "dunes" | "waves" | "dusk" | "aurora" | "mesh" | "mono";

type LiquidGlassRefraction = "off" | "soft" | "strong";

type LiquidGlassScope = "bars" | "everything";

type LiquidGlassSettings = {
  enabled: boolean;
  preset: LiquidGlassPreset;
  tint: number;
  blur: number;
  specular: number;
  refraction: LiquidGlassRefraction;
  wallpaper: LiquidGlassWallpaper;
  scope: LiquidGlassScope;
  controls: boolean;
  floating: boolean;
  light: boolean;
};

type LiquidGlassLook = Pick<LiquidGlassSettings, "tint" | "blur" | "specular">;

const liquidGlassPresets: ReadonlyArray<{ id: LiquidGlassPreset; label: string; description: string } & LiquidGlassLook> = [
  { id: "water", label: "Water", description: "Balanced, like iOS", tint: 18, blur: 12, specular: 65 },
  { id: "crystal", label: "Crystal", description: "Almost clear", tint: 6, blur: 4, specular: 90 },
  { id: "ice", label: "Ice", description: "Frosted and calm", tint: 42, blur: 28, specular: 45 },
  { id: "prism", label: "Prism", description: "Colored edges", tint: 12, blur: 8, specular: 75 },
];

const liquidGlassWallpapers: ReadonlyArray<{ id: LiquidGlassWallpaper; label: string }> = [
  { id: "dunes", label: "Dunes" },
  { id: "waves", label: "Waves" },
  { id: "dusk", label: "Dusk" },
  { id: "aurora", label: "Aurora" },
  { id: "mesh", label: "Mesh" },
  { id: "mono", label: "Mono" },
];

const liquidGlassRefractions: ReadonlyArray<{ id: LiquidGlassRefraction; label: string }> = [
  { id: "off", label: "Off" },
  { id: "soft", label: "Soft" },
  { id: "strong", label: "Strong" },
];

const liquidGlassScopes: ReadonlyArray<{ id: LiquidGlassScope; label: string }> = [
  { id: "bars", label: "Bars and controls" },
  { id: "everything", label: "Everything" },
];

const liquidGlassLimits = {
  tint: { min: 0, max: 80, step: 1 },
  blur: { min: 0, max: 40, step: 1 },
  specular: { min: 0, max: 100, step: 1 },
} as const;

const defaultLiquidGlass: LiquidGlassSettings = {
  enabled: false,
  preset: "water",
  tint: 18,
  blur: 12,
  specular: 65,
  refraction: "soft",
  wallpaper: "dunes",
  scope: "bars",
  controls: true,
  floating: true,
  light: true,
};

const LIQUID_GLASS_EVENT = "fenix-liquid-glass-change";

function clampNumber(value: unknown, limits: { min: number; max: number }, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(limits.max, Math.max(limits.min, value)));
}

function parseRefraction(value: unknown): LiquidGlassRefraction {
  if (value === false) return "off";
  return liquidGlassRefractions.find((item) => item.id === value)?.id ?? defaultLiquidGlass.refraction;
}

function parseLiquidGlass(raw: string): LiquidGlassSettings {
  if (!raw) return defaultLiquidGlass;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof LiquidGlassSettings, unknown>>;
    return {
      enabled: value.enabled === true,
      preset: liquidGlassPresets.find((item) => item.id === value.preset)?.id ?? defaultLiquidGlass.preset,
      tint: clampNumber(value.tint, liquidGlassLimits.tint, defaultLiquidGlass.tint),
      blur: clampNumber(value.blur, liquidGlassLimits.blur, defaultLiquidGlass.blur),
      specular: clampNumber(value.specular, liquidGlassLimits.specular, defaultLiquidGlass.specular),
      refraction: parseRefraction(value.refraction),
      wallpaper: liquidGlassWallpapers.find((item) => item.id === value.wallpaper)?.id ?? defaultLiquidGlass.wallpaper,
      scope: liquidGlassScopes.find((item) => item.id === value.scope)?.id ?? defaultLiquidGlass.scope,
      controls: value.controls !== false,
      floating: value.floating !== false,
      light: value.light !== false,
    };
  } catch {
    return defaultLiquidGlass;
  }
}

function isDefaultLiquidGlass(settings: LiquidGlassSettings): boolean {
  return JSON.stringify(settings) === JSON.stringify(defaultLiquidGlass);
}

function toggleAttribute(root: HTMLElement, name: string, on: boolean): void {
  if (on) root.setAttribute(name, "");
  else root.removeAttribute(name);
}

function applyLiquidGlass(root: HTMLElement, settings: LiquidGlassSettings): void {
  const on = settings.enabled;
  if (on) {
    root.dataset.liquidGlass = settings.preset;
    root.dataset.glassWallpaper = settings.wallpaper;
    root.dataset.glassLens = settings.refraction;
    if (settings.scope === "everything") root.dataset.glassScope = "everything";
    else delete root.dataset.glassScope;
    root.style.setProperty("--lg-tint", `${settings.tint}%`);
    root.style.setProperty("--lg-blur", `${settings.blur}px`);
    root.style.setProperty("--lg-specular", String(settings.specular / 100));
  } else {
    delete root.dataset.liquidGlass;
    delete root.dataset.glassWallpaper;
    delete root.dataset.glassLens;
    delete root.dataset.glassScope;
    root.style.removeProperty("--lg-tint");
    root.style.removeProperty("--lg-blur");
    root.style.removeProperty("--lg-specular");
  }
  toggleAttribute(root, "data-glass-controls", on && settings.controls);
  toggleAttribute(root, "data-glass-floating", on && settings.floating);
  toggleAttribute(root, "data-glass-light", on && settings.light);
}

function liquidGlassAttributes(settings: LiquidGlassSettings): string {
  const flags = [settings.controls && "data-glass-controls", settings.floating && "data-glass-floating", settings.light && "data-glass-light"].filter(Boolean);
  const scope = settings.scope === "everything" ? ['data-glass-scope="everything"'] : [];
  return [`data-liquid-glass="${settings.preset}"`, `data-glass-wallpaper="${settings.wallpaper}"`, `data-glass-lens="${settings.refraction}"`, ...scope, ...flags].join(" ");
}

function buildLiquidGlassCss(settings: LiquidGlassSettings): string {
  return `:root[data-liquid-glass] {\n  --lg-tint: ${settings.tint}%;\n  --lg-blur: ${settings.blur}px;\n  --lg-specular: ${settings.specular / 100};\n}\n`;
}

export {
  applyLiquidGlass,
  buildLiquidGlassCss,
  defaultLiquidGlass,
  isDefaultLiquidGlass,
  LIQUID_GLASS_EVENT,
  liquidGlassAttributes,
  liquidGlassLimits,
  liquidGlassPresets,
  liquidGlassRefractions,
  liquidGlassScopes,
  liquidGlassWallpapers,
  parseLiquidGlass,
};
export type { LiquidGlassLook, LiquidGlassPreset, LiquidGlassRefraction, LiquidGlassScope, LiquidGlassSettings, LiquidGlassWallpaper };
