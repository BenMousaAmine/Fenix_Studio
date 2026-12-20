"use client";

import { useEffect, useSyncExternalStore } from "react";

type PlayerElement = HTMLElement & {
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  muted: boolean;
  volume: number;
  playbackRate: number;
  play(): void;
  pause(): void;
};

interface PlayerState {
  readonly src: string;
  readonly ready: boolean;
  readonly playing: boolean;
  readonly muted: boolean;
  readonly volume: number;
  readonly rate: number;
}

export interface Slot {
  readonly node: HTMLElement;
  readonly quiet: boolean;
}

type Listener = () => void;

const START: PlayerState = { src: "", ready: false, playing: false, muted: false, volume: 1, rate: 1 };

const watchers = new Set<Listener>();
const clocks = new Set<Listener>();
const slots = new Set<(slot: Slot | null) => void>();

let element: PlayerElement | null = null;
let script: Promise<void> | null = null;
let state = START;
let slot: Slot | null = null;
let now = 0;

function change(patch: Partial<PlayerState>): void {
  state = { ...state, ...patch };
  watchers.forEach((listener) => listener());
}

function tick(time: number): void {
  now = time;
  clocks.forEach((listener) => listener());
}

function loadScript(): Promise<void> {
  if (customElements.get("hyperframes-player")) return Promise.resolve();
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "/api/player";
    tag.onload = () => resolve();
    tag.onerror = () => reject(new Error("the HyperFrames player did not load"));
    document.head.appendChild(tag);
  });
  return script;
}

const still = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function preview(): void {
  if (!element || !state.ready) return;
  element.muted = true;
  if (still()) element.currentTime = element.duration / 2;
  else element.play();
}

function onReady(): void {
  change({ ready: true });
  if (slot?.quiet) preview();
}

function onEnded(): void {
  change({ playing: false });
  if (!slot?.quiet || !element) return;
  element.currentTime = 0;
  element.play();
}

function create(): PlayerElement {
  const made = document.createElement("hyperframes-player") as PlayerElement;
  made.style.cssText = "display:block;width:100%;height:100%";
  made.addEventListener("ready", onReady);
  made.addEventListener("ended", onEnded);
  made.addEventListener("play", () => change({ playing: true }));
  made.addEventListener("pause", () => change({ playing: false }));
  made.addEventListener("timeupdate", () => tick(made.currentTime));
  return made;
}

export const player = {
  async attach(box: HTMLElement): Promise<void> {
    await loadScript();
    element ??= create();
    if (element.parentElement !== box) box.replaceChildren(element);
    if (state.src) element.setAttribute("src", state.src);
  },
  open(src: string): void {
    if (state.src === src) return;
    change({ src, ready: false, playing: false });
    tick(0);
    element?.setAttribute("src", src);
  },
  place(next: Slot): void {
    slot = next;
    slots.forEach((listener) => listener(slot));
    if (next.quiet) preview();
    else if (element) {
      element.pause();
      element.muted = state.muted;
    }
  },
  leave(node: HTMLElement): void {
    if (slot?.node !== node) return;
    slot = null;
    queueMicrotask(() => {
      if (slot) return;
      element?.pause();
      slots.forEach((listener) => listener(null));
    });
  },
  follow(listener: (slot: Slot | null) => void): () => void {
    slots.add(listener);
    listener(slot);
    return () => {
      slots.delete(listener);
    };
  },
  time: (): number => now,
  ready: (): boolean => state.ready,
  seek(time: number): void {
    if (element) element.currentTime = time;
    tick(time);
  },
  pause(): void {
    element?.pause();
  },
  toggle(): void {
    if (!element) return;
    if (state.playing) element.pause();
    else element.play();
  },
  sound(patch: { readonly muted?: boolean; readonly volume?: number }): void {
    change(patch);
    if (!element) return;
    element.muted = state.muted;
    element.volume = state.volume;
  },
  speed(rate: number): void {
    change({ rate });
    if (element) element.playbackRate = rate;
  },
  fullscreen(): void {
    void element?.parentElement?.requestFullscreen().catch(() => undefined);
  },
};

function watch(listener: Listener): () => void {
  watchers.add(listener);
  return () => {
    watchers.delete(listener);
  };
}

function listen(listener: Listener): () => void {
  clocks.add(listener);
  return () => {
    clocks.delete(listener);
  };
}

export const usePlayer = (): PlayerState =>
  useSyncExternalStore(
    watch,
    () => state,
    () => START,
  );

export const useAtTime = <Value extends number | string | boolean>(read: (time: number) => Value): Value =>
  useSyncExternalStore(
    listen,
    () => read(now),
    () => read(0),
  );

export function useTimeEffect(run: (time: number) => void): void {
  useEffect(() => {
    const update = (): void => run(now);
    update();
    return listen(update);
  }, [run]);
}
