"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { LIQUID_GLASS_KEY } from "@/components/theme-script";
import { applyLiquidGlass, LIQUID_GLASS_EVENT, parseLiquidGlass, type LiquidGlassSettings } from "@/lib/liquid-glass";

function subscribe(callback: () => void) {
  window.addEventListener(LIQUID_GLASS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LIQUID_GLASS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readRaw(): string {
  try {
    return window.localStorage.getItem(LIQUID_GLASS_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveLiquidGlass(settings: LiquidGlassSettings): void {
  applyLiquidGlass(document.documentElement, settings);
  try {
    window.localStorage.setItem(LIQUID_GLASS_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(LIQUID_GLASS_EVENT));
}

function useLiquidGlass() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => "");
  const settings = useMemo(() => parseLiquidGlass(raw), [raw]);
  const update = useCallback((patch: Partial<LiquidGlassSettings>) => saveLiquidGlass({ ...settings, ...patch }), [settings]);
  return [settings, update] as const;
}

export { saveLiquidGlass, useLiquidGlass };
