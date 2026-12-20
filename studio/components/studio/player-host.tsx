"use client";

import { useEffect, useRef } from "react";
import { player, usePlayer, type Slot } from "./player";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const MOVE_MS = 420;

const ease = (share: number): number => 1 - (1 - share) ** 4;

const mix = (from: Box, to: Box, share: number): Box => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
  width: from.width + (to.width - from.width) * share,
  height: from.height + (to.height - from.height) * share,
});

const same = (a: Box | null, b: Box): boolean => a !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

function place(host: HTMLElement, box: Box): void {
  host.style.transform = `translate(${box.x}px, ${box.y}px)`;
  host.style.width = `${box.width}px`;
  host.style.height = `${box.height}px`;
}

function followSlots(host: HTMLElement): () => void {
  let frame = 0;
  let drawn: Box | null = null;
  const run = (slot: Slot, from: Box | null, since: number): void => {
    const target = slot.node.getBoundingClientRect();
    const share = from ? Math.min(1, (performance.now() - since) / MOVE_MS) : 1;
    const next = from && share < 1 ? mix(from, target, ease(share)) : { x: target.x, y: target.y, width: target.width, height: target.height };
    if (!same(drawn, next)) place(host, next);
    drawn = next;
    frame = requestAnimationFrame(() => run(slot, share < 1 ? from : null, since));
  };
  const stop = player.follow((slot) => {
    cancelAnimationFrame(frame);
    host.dataset["shown"] = String(slot !== null);
    host.inert = !slot || slot.quiet;
    if (!slot) {
      drawn = null;
      return;
    }
    host.style.borderRadius = getComputedStyle(slot.node).borderTopLeftRadius;
    const moves = drawn !== null && player.ready() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    run(slot, moves ? drawn : null, performance.now());
  });
  return () => {
    stop();
    cancelAnimationFrame(frame);
  };
}

export function PlayerHost() {
  const host = useRef<HTMLDivElement>(null);
  const { ready } = usePlayer();
  useEffect(() => {
    if (!host.current) return;
    void player.attach(host.current).catch((error: unknown) => console.error(error));
    return followSlots(host.current);
  }, []);
  return (
    <div
      ref={host}
      data-ready={ready}
      data-shown="false"
      className="invisible fixed top-0 left-0 z-[5] cursor-pointer overflow-hidden bg-fenix-black opacity-0 transition-opacity duration-300 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring data-[ready=true]:data-[shown=true]:visible data-[ready=true]:data-[shown=true]:opacity-100"
    />
  );
}
