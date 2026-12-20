"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { buildGlassMap, defaultOptics, type GlassMap, type GlassOptics } from "@/lib/glass-optics";
import { canRefract, REFRACTION_BLOCKING_QUERIES, REFRACTION_MAX_AREA } from "@/lib/refraction";

function subscribe(onChange: () => void): () => void {
  const root = document.documentElement;
  const queries = [...REFRACTION_BLOCKING_QUERIES, "(prefers-reduced-transparency: reduce)"].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener("change", onChange));
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ["data-transparency", "class"] });
  return () => {
    queries.forEach((query) => query.removeEventListener("change", onChange));
    observer.disconnect();
  };
}

function reducedTransparency(): boolean {
  return document.documentElement.dataset.transparency === "reduced" || window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
}

export function useRefractionSupport(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => canRefract(document.documentElement),
    () => false,
  );
}

export function useReducedTransparency(): boolean {
  return useSyncExternalStore(subscribe, reducedTransparency, () => false);
}

export function useDarkTheme(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

export function useElementSize<T extends HTMLElement>(ref: RefObject<T | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const width = Math.round(entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width);
      const height = Math.round(entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height);
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function useGlassFilter<T extends HTMLElement>(ref: RefObject<T | null>, radius: number, optics: GlassOptics): { map: GlassMap | null; size: { width: number; height: number } } {
  const supported = useRefractionSupport();
  const size = useElementSize(ref);
  const area = size.width * size.height;
  const enabled = supported && area > 0 && area <= REFRACTION_MAX_AREA;
  const { refraction, thickness, bevel, zoom } = optics;
  const width = Math.max(8, Math.round(size.width / 8) * 8);
  const height = Math.max(8, Math.round(size.height / 8) * 8);
  const map = useMemo(
    () => (enabled ? buildGlassMap(width, height, radius, { ...defaultOptics, refraction, thickness, bevel, zoom }) : null),
    [enabled, width, height, radius, refraction, thickness, bevel, zoom],
  );
  return { map: map && map.href ? map : null, size };
}
