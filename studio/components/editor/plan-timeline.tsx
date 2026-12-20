"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { ShotLayout, Timeline } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clock } from "./time";

const COLORS: Record<ShotLayout, string> = {
  split: "bg-fenix-blue-9",
  card: "bg-fenix-cyan-9",
  full: "bg-fenix-purple-9",
  inset: "bg-fenix-pink-9",
  speaker: "bg-fenix-gray-8",
  lower: "bg-fenix-amber-9",
  behind: "bg-fenix-teal-9",
};

export function PlanTimeline({
  timeline,
  time,
  selected,
  onSeek,
  onSelect,
  markers = [],
}: {
  timeline: Timeline;
  time: number;
  selected: number | null;
  onSeek: (time: number) => void;
  onSelect: (shot: number) => void;
  markers?: readonly number[];
}) {
  const { t } = useI18n();
  const area = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const pps = width / Math.max(timeline.duration, 0.1);
  const step = [1, 2, 5, 10, 30].find((candidate) => candidate * pps >= 60) ?? 60;
  const ticks = Array.from({ length: Math.floor(timeline.duration / step) + 1 }, (_, i) => i * step);
  const seekAt = (event: PointerEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    const at = Math.min(timeline.duration, Math.max(0, (event.clientX - rect.left) / pps));
    onSeek(at);
    const shot = timeline.shots.find((candidate) => at >= candidate.start && at < candidate.end);
    if (shot) onSelect(shot.index);
  };

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card px-3 pt-2 pb-3">
      <div className="flex items-center gap-4 text-caption text-muted-foreground">
        <span className="font-mono tabular-nums">
          {clock(time)} / {clock(timeline.duration)}
        </span>
        {(Object.keys(COLORS) as ShotLayout[]).filter((layout) => timeline.shots.some((shot) => shot.layout === layout)).map((layout) => (
          <span key={layout} className="flex items-center gap-1.5">
            <i className={cn("size-2.5 rounded-sm", COLORS[layout])} />
            {t.montage.layouts[layout]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2 gap-y-1.5">
        <span />
        <div className="relative h-4">
          {ticks.map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2 font-mono text-[10px] text-muted-foreground" style={{ left: tick * pps }}>
              {clock(tick).replace(/\.\d+$/, "")}
            </span>
          ))}
        </div>
        <span className="self-center text-caption text-muted-foreground">{t.montage.tracks.shots}</span>
        <div ref={area} className="relative h-14 cursor-pointer touch-none" onPointerDown={seekAt}>
          {timeline.shots.map((shot) => (
            <div
              key={shot.index}
              title={`${t.montage.layouts[shot.layout]}${shot.kind ? ` · ${shot.kind}` : ""}`}
              className={cn(
                "absolute inset-y-0 overflow-hidden rounded-md border border-black/20 px-1.5 py-1 text-[11px] leading-tight text-white",
                COLORS[shot.layout],
                selected === shot.index && "ring-2 ring-ring ring-offset-1 ring-offset-background",
              )}
              style={{ left: shot.start * pps + 1, width: Math.max(3, (shot.end - shot.start) * pps - 2) }}
            >
              <span className="block truncate font-medium">{shot.scene ?? t.montage.layouts[shot.layout]}</span>
              {shot.kind && <span className="block truncate opacity-75">{shot.kind}</span>}
            </div>
          ))}
          {markers.map((at, i) => (
            <span key={i} className="pointer-events-none absolute -top-2 size-3 -translate-x-1/2 rotate-45 rounded-sm bg-fenix-amber-9 ring-2 ring-background" style={{ left: at * pps }} />
          ))}
          <div className="pointer-events-none absolute -inset-y-1 w-0.5 bg-fenix-red-9" style={{ left: time * pps }} />
        </div>
        <span className="self-center text-caption text-muted-foreground">{t.montage.tracks.captions}</span>
        <div className="relative h-6 cursor-pointer touch-none" onPointerDown={seekAt}>
          {timeline.captions.map((caption, i) => (
            <div
              key={i}
              title={caption.text}
              className="absolute inset-y-0 overflow-hidden rounded bg-muted px-1 text-[10px] leading-6 text-foreground"
              style={{ left: caption.start * pps, width: Math.max(2, (caption.end - caption.start) * pps - 1) }}
            >
              <span className="block truncate">{caption.text}</span>
            </div>
          ))}
          <div className="pointer-events-none absolute -inset-y-1 w-0.5 bg-fenix-red-9" style={{ left: time * pps }} />
        </div>
        <span className="self-center text-caption text-muted-foreground">{t.montage.tracks.sounds}</span>
        <div className="relative h-4 cursor-pointer touch-none" onPointerDown={seekAt}>
          {timeline.sfx.map((effect, i) => (
            <span key={i} title={effect.sound} className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fenix-amber-9" style={{ left: effect.at * pps }} />
          ))}
          <div className="pointer-events-none absolute -inset-y-1 w-0.5 bg-fenix-red-9" style={{ left: time * pps }} />
        </div>
      </div>
    </section>
  );
}
