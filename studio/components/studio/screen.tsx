"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { player } from "./player";

export const buildAddress = (id: string, built: number): string => `/api/projects/${id}/files/build/index.html?v=${built}`;

export const thumbAddress = (id: string): string => `/api/projects/${id}/files/thumb.jpg`;

export function Screen({ src, poster, quiet = false, className, children }: { src: string; poster: string | null; quiet?: boolean; className?: string; children?: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = slot.current;
    if (!node) return;
    player.open(src);
    player.place({ node, quiet });
    return () => player.leave(node);
  }, [src, quiet]);
  return (
    <div ref={slot} className={cn("relative aspect-[9/16] overflow-hidden bg-fenix-black", className)}>
      {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}
      {children}
    </div>
  );
}
