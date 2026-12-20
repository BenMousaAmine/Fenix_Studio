"use client";

import { useEffect } from "react";
import type { FilmInfo } from "@/lib/types";

export interface Light {
  readonly film: FilmInfo | null;
  readonly share: number;
  readonly dim: boolean;
}

type Listener = (light: Light) => void;

const listeners = new Set<Listener>();

let light: Light = { film: null, share: 0, dim: true };

function change(patch: Partial<Light>): void {
  light = { ...light, ...patch };
  listeners.forEach((listener) => listener(light));
}

export function watchLight(listener: Listener): () => void {
  listeners.add(listener);
  listener(light);
  return () => {
    listeners.delete(listener);
  };
}

export function startLight(film: FilmInfo): void {
  if (!light.film) change({ film });
}

export const moveLight = (share: number): void => change({ share });

export function useRoomLight(film: FilmInfo | null, dim = false): void {
  const src = film?.src ?? null;
  const count = film?.count ?? 1;
  useEffect(() => change({ dim, ...(src === null ? {} : { film: { src, count } }) }), [src, count, dim]);
}
