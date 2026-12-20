"use client";

import { useEffect, useRef, useState } from "react";
import type { FilmInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { startLight, watchLight, type Light } from "./light";

const WIDTH = 18;
const HEIGHT = 32;
const BLEND = 0.14;
const STEPS = 40;

interface Tone {
  readonly brightness: number;
  readonly saturation: number;
  readonly dim: boolean;
}

const images = new Map<string, Promise<HTMLImageElement>>();

function load(src: string): Promise<HTMLImageElement> {
  const known = images.get(src);
  if (known) return known;
  const image = new Image();
  image.src = src;
  const loaded = image.decode().then(() => image);
  loaded.catch(() => images.delete(src));
  images.set(src, loaded);
  return loaded;
}

function frameOf(image: HTMLImageElement, film: FilmInfo, share: number, desk: CanvasRenderingContext2D): void {
  const width = image.naturalWidth / film.count;
  const index = Math.min(film.count - 1, Math.max(0, Math.floor(share * film.count)));
  desk.drawImage(image, index * width, 0, width, image.naturalHeight, 0, 0, WIDTH, HEIGHT);
}

function brightnessOf(desk: CanvasRenderingContext2D): number {
  const { data } = desk.getImageData(0, 0, WIDTH, HEIGHT);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += (0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0)) / 255;
  return sum / (WIDTH * HEIGHT);
}

const toneOf = (level: number, dim: boolean): Tone => ({ brightness: Math.round(Math.min(1.35, Math.max(0.4, 0.3 / Math.max(level, 0.05))) * 20) / 20, saturation: level > 0.4 ? 2.2 : 1.8, dim });

function follow(canvas: HTMLCanvasElement, onTone: (tone: Tone) => void): () => void {
  const shown = canvas.getContext("2d");
  const board = document.createElement("canvas");
  board.width = WIDTH;
  board.height = HEIGHT;
  const desk = board.getContext("2d", { willReadFrequently: true });
  if (!shown || !desk) return () => undefined;
  let frame = 0;
  let left = 0;
  let last = "";
  const blend = (): void => {
    shown.globalAlpha = BLEND;
    shown.drawImage(board, 0, 0);
    left -= 1;
    frame = left > 0 ? requestAnimationFrame(blend) : 0;
  };
  const show = async ({ film, share, dim }: Light): Promise<void> => {
    if (!film) return onTone({ brightness: 1, saturation: 1, dim });
    const key = `${film.src} ${Math.floor(share * film.count)} ${dim}`;
    if (key === last) return;
    last = key;
    const image = await load(film.src).catch(() => null);
    if (!image || key !== last) return;
    frameOf(image, film, share, desk);
    onTone(toneOf(brightnessOf(desk), dim));
    left = STEPS;
    if (frame === 0) blend();
  };
  const stop = watchLight((light) => void show(light));
  return () => {
    stop();
    cancelAnimationFrame(frame);
  };
}

export function Ambient({ first }: { first: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tone, setTone] = useState<Tone>({ brightness: 1, saturation: 1, dim: true });
  useEffect(() => {
    if (!canvas.current) return;
    if (first) startLight({ src: first, count: 1 });
    return follow(canvas.current, (next) => setTone((before) => (before.brightness === next.brightness && before.saturation === next.saturation && before.dim === next.dim ? before : next)));
  }, [first]);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden bg-background">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        className={cn("absolute -inset-[12%] h-[124%] w-[124%] transition-[opacity,filter] duration-700", tone.dim ? "opacity-35" : "opacity-80")}
        style={{ filter: `blur(64px) brightness(${tone.brightness}) saturate(${tone.saturation})` }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_60%_35%,rgb(0_0_0/0.2),rgb(0_0_0/0.66))]" />
    </div>
  );
}
