"use client";

import { useCallback, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { moveLight } from "./light";
import { player, useAtTime, useTimeEffect } from "./player";

export const at = (time: number, duration: number): string => `${(time / duration) * 100}%`;

const spanOf = (start: number, end: number, duration: number) => ({ left: at(start, duration), width: `calc(${at(end - start, duration)} - 3px)` });

const RULER_STEPS = [1, 2, 5, 10, 30, 60];

export function Ruler({ duration }: { duration: number }) {
  const step = RULER_STEPS.find((candidate) => duration / candidate <= 24) ?? 120;
  const marks = Array.from({ length: Math.ceil(duration / step) }, (_, index) => index * step);
  return (
    <>
      {marks.map((mark) => (
        <span key={mark} className="absolute bottom-0 border-l border-foreground/15 pl-1 font-mono text-[11px] leading-4 text-muted-foreground tabular-nums" style={{ left: at(mark, duration) }}>
          {mark}
        </span>
      ))}
    </>
  );
}

function Playhead({ duration }: { duration: number }) {
  const line = useRef<HTMLSpanElement>(null);
  const move = useCallback(
    (time: number) => {
      if (line.current) line.current.style.left = at(Math.min(time, duration), duration);
      moveLight(time / duration);
    },
    [duration],
  );
  useTimeEffect(move);
  return (
    <span ref={line} className="pointer-events-none absolute inset-y-0 z-20 w-0.5 -translate-x-1/2 rounded-full bg-primary">
      <PlayheadGrip />
    </span>
  );
}

export function PlayheadGrip() {
  return <span className="absolute -top-px -left-[5px] h-3.5 w-3 rounded-t-[3px] rounded-b-[6px] bg-primary shadow-sm" />;
}

const KEYS: Readonly<Record<string, number>> = { ArrowLeft: -1 / 30, ArrowRight: 1 / 30, PageUp: 1, PageDown: -1 };

function SeekLayer({ duration }: { duration: number }) {
  const { t } = useI18n();
  const value = useAtTime((time) => Math.round(time * 10) / 10);
  const seek = (time: number): void => {
    player.seek(Math.min(duration - 0.01, Math.max(0, time)));
  };
  const seekAt = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    seek(((event.clientX - box.left) / box.width) * duration);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = KEYS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    seek(player.time() + step);
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t.player.position}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={value}
      aria-valuetext={`${value} s`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        player.pause();
        seekAt(event);
      }}
      onPointerMove={(event) => event.buttons === 1 && seekAt(event)}
      className="absolute inset-0 z-10 cursor-ew-resize touch-pan-x rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

export function Row({ name, height, children }: { name: string; height: number; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] pb-1.5">
      <span title={name} className="self-center truncate pr-3 text-right text-caption text-muted-foreground">
        {name}
      </span>
      <div className="relative" style={{ height }}>
        {children}
      </div>
    </div>
  );
}

export function StripFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} data-material="frosted-thick" className="relative z-10 mx-2.5 mb-2.5 shrink-0 overflow-hidden rounded-2xl">
      {children}
    </section>
  );
}

export function Strip({ duration, label, live = true, children }: { duration: number; label: string; live?: boolean; children: ReactNode }) {
  return (
    <StripFrame label={label}>
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <div className="relative min-w-[58rem] px-3 pt-1.5 pb-1">
          <div className="relative ml-24 h-5">
            <Ruler duration={duration} />
          </div>
          <div className="mt-1">{children}</div>
          {live && (
            <div className="pointer-events-none absolute inset-y-1.5 right-3 left-27 *:pointer-events-auto">
              <SeekLayer duration={duration} />
              <Playhead duration={duration} />
            </div>
          )}
        </div>
      </div>
    </StripFrame>
  );
}

const SLOTS = [0.14, 0.2, 0.12, 0.18, 0.16, 0.2];

export function EmptyStrip({ duration, label, row }: { duration: number; label: string; row: string }) {
  return (
    <Strip duration={duration} label={label} live={false}>
      <Row name={row} height={60}>
        <div className="flex h-full gap-[3px]">
          {SLOTS.map((share, index) => (
            <span key={index} className="rounded-md border border-dashed border-foreground/20" style={{ width: `${share * 100}%` }} />
          ))}
        </div>
      </Row>
    </Strip>
  );
}

export function Blocks({ items, duration, className }: { items: readonly { readonly start: number; readonly end: number; readonly text: string }[]; duration: number; className?: string }) {
  const current = useAtTime((time) => items.findIndex((item) => time >= item.start && time < item.end));
  return (
    <>
      {items.map((item, index) => (
        <span key={index} title={item.text} className={cn("absolute inset-y-0 truncate rounded-md bg-foreground/10 px-1.5 text-[12px] leading-6 text-foreground/75 transition-colors", index === current && "bg-foreground/20 text-foreground", className)} style={spanOf(item.start, item.end, duration)}>
          {item.text}
        </span>
      ))}
    </>
  );
}

export interface Mark {
  readonly at: number;
  readonly title: string;
  readonly tone: "block" | "warn" | "note";
}

const MARKS: Readonly<Record<Mark["tone"], string>> = { block: "bg-destructive", warn: "bg-warning", note: "bg-fenix-white" };

export function Marks({ marks, duration }: { marks: readonly Mark[]; duration: number }) {
  return (
    <>
      {marks.map((mark, index) => (
        <span key={index} title={mark.title} className={cn("pointer-events-none absolute -top-1 z-20 size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] ring-2 ring-card", MARKS[mark.tone])} style={{ left: at(mark.at, duration) }} />
      ))}
    </>
  );
}
