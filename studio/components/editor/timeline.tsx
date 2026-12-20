"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ZoomIn } from "lucide-react";
import { PlayheadGrip, StripFrame } from "@/components/studio/strip";
import { Slider } from "@/components/ui/slider";
import { gaps, kept, type Span } from "@/lib/cut";
import { useI18n } from "@/lib/i18n/client";
import type { PreviewInfo } from "@/lib/types";
import { clock } from "./time";

const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
const FILM = 56;
const WAVE = 40;

export function Timeline({
  id,
  duration,
  keeps,
  preview,
  time,
  playing,
  onSeek,
}: {
  id: string;
  duration: number;
  keeps: readonly Span[];
  preview: PreviewInfo | null;
  time: number;
  playing: boolean;
  onSeek: (time: number) => void;
}) {
  const { t } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const pps = (Math.max(200, width) / Math.max(duration, 0.1)) * zoom;
  const total = duration * pps;
  const step = STEPS.find((candidate) => candidate * pps >= 64) ?? 300;
  const ticks = useMemo(() => Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step), [duration, step]);
  const removed = useMemo(() => gaps(keeps, duration), [keeps, duration]);

  useEffect(() => {
    const element = scroller.current;
    if (!element || !playing) return;
    const x = time * pps;
    if (x < element.scrollLeft || x > element.scrollLeft + element.clientWidth - 48) element.scrollLeft = x - element.clientWidth * 0.25;
  }, [time, playing, pps]);

  const seekAt = (event: PointerEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    onSeek(Math.min(duration, Math.max(0, (event.clientX - rect.left) / pps)));
  };

  const tileScale = FILM / (preview?.tileHeight ?? 96);
  const tileWidth = (preview?.tileWidth ?? 54) * tileScale;

  return (
    <StripFrame label={t.player.timeline}>
      <div className="flex items-center gap-3 px-3 pt-2">
        <span className="w-21 shrink-0 text-right text-caption text-muted-foreground">{t.montage.tracks.footage}</span>
        <span className="font-mono text-footnote text-muted-foreground tabular-nums">
          <span className="text-foreground">{clock(time)}</span> / {clock(duration)}
        </span>
        <div className="ml-auto flex w-44 items-center gap-2">
          <ZoomIn className="size-4 text-muted-foreground" aria-hidden="true" />
          <Slider value={[zoom]} min={1} max={12} step={0.1} onValueChange={(value: number | readonly number[]) => setZoom(typeof value === "number" ? value : (value[0] ?? 1))} aria-label={t.editor.zoom} />
        </div>
      </div>
      <div ref={scroller} className="mx-3 overflow-x-auto overflow-y-hidden pt-1 pb-2 [scrollbar-width:thin]">
        <div
          className="relative cursor-ew-resize touch-none select-none"
          style={{ width: total }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            seekAt(event);
          }}
          onPointerMove={(event) => {
            if (event.buttons === 1) seekAt(event);
          }}
        >
          <div className="relative h-5">
            {ticks.map((tick) => (
              <span key={tick} className="absolute bottom-0 border-l border-foreground/15 pl-1 font-mono text-[11px] leading-4 text-muted-foreground tabular-nums" style={{ left: tick * pps }}>
                {clock(tick).replace(/\.\d+$/, "")}
              </span>
            ))}
          </div>
          <div className="relative mt-1 overflow-hidden rounded-md bg-fenix-gray-5" style={{ height: FILM }}>
            {preview &&
              Array.from({ length: preview.count }, (_, i) => (
                <div
                  key={i}
                  className="absolute top-0 h-full"
                  style={{
                    left: i * preview.interval * pps,
                    width: preview.interval * pps,
                    backgroundImage: `url(/api/projects/${id}/files/preview/filmstrip.jpg)`,
                    backgroundSize: `${preview.count * tileWidth}px ${FILM}px`,
                    backgroundPosition: `-${i * tileWidth}px 0`,
                    backgroundRepeat: "no-repeat",
                  }}
                />
              ))}
            {removed.map(([a, b]) => (
              <div
                key={`${a}-${b}`}
                className="absolute top-0 h-full bg-[repeating-linear-gradient(135deg,var(--card)_0_5px,color-mix(in_oklab,var(--foreground)_16%,var(--card))_5px_7px)] opacity-90"
                style={{ left: a * pps, width: (b - a) * pps }}
              />
            ))}
          </div>
          <svg className="mt-1.5 block" width={total} height={WAVE} aria-hidden="true">
            {preview?.peaks.map((peak, i) => {
              const at = i * preview.peakStep;
              const height = Math.max(1, peak * WAVE);
              return (
                <rect
                  key={i}
                  x={at * pps}
                  y={(WAVE - height) / 2}
                  width={Math.max(1, preview.peakStep * pps - 1)}
                  height={height}
                  rx={1}
                  className={kept(keeps, at) ? "fill-fenix-teal-9" : "fill-muted-foreground/30"}
                />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-primary" style={{ left: time * pps }}>
            <PlayheadGrip />
          </div>
        </div>
      </div>
    </StripFrame>
  );
}
