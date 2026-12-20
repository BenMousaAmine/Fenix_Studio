"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { FilmInfo, Timeline, TimelineShot } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAtTime } from "./player";
import { at, Blocks, Row } from "./strip";

function Clip({ shot, duration, film, named, active }: { shot: TimelineShot; duration: number; film: FilmInfo | null; named: boolean; active: boolean }) {
  const { t } = useI18n();
  const length = shot.end - shot.start;
  const layout = t.montage.layouts[shot.layout];
  return (
    <div
      title={[shot.scene, layout, shot.kind].filter(Boolean).join(", ")}
      className={cn("absolute inset-y-0 overflow-hidden rounded-md bg-fenix-gray-5 transition-[box-shadow,filter] duration-200", active ? "z-[1] shadow-[0_0_0_2px_var(--primary)]" : "brightness-[0.72]")}
      style={{ left: at(shot.start, duration), width: `calc(${at(length, duration)} - 3px)` }}
    >
      {film && (
        <img src={film.src} alt="" draggable={false} className="absolute inset-y-0 h-full max-w-none object-cover object-[50%_40%]" style={{ width: `${(duration / length) * 100}%`, left: `${(-shot.start / length) * 100}%` }} />
      )}
      {named && <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/95 via-black/75 to-transparent px-1.5 pt-4 pb-0.5 text-[11px] leading-4 font-medium text-white">{shot.scene ?? layout}</span>}
    </div>
  );
}

export function ClipsRow({ timeline, film, named = true, height = 64, children }: { timeline: Timeline; film: FilmInfo | null; named?: boolean; height?: number; children?: ReactNode }) {
  const { t } = useI18n();
  const current = useAtTime((time) => timeline.shots.find((shot) => time >= shot.start && time < shot.end)?.index ?? -1);
  return (
    <Row name={t.montage.tracks.shots} height={height}>
      {children}
      {timeline.shots.map((shot) => (
        <Clip key={shot.index} shot={shot} duration={timeline.duration} film={film} named={named} active={shot.index === current} />
      ))}
    </Row>
  );
}

export function CaptionsRow({ timeline }: { timeline: Timeline }) {
  const { t } = useI18n();
  if (timeline.captions.length === 0) return null;
  return (
    <Row name={t.montage.tracks.captions} height={24}>
      <Blocks items={timeline.captions} duration={timeline.duration} />
    </Row>
  );
}

export function SoundsRow({ timeline }: { timeline: Timeline }) {
  const { t } = useI18n();
  if (timeline.sfx.length === 0) return null;
  return (
    <Row name={t.montage.tracks.sounds} height={18}>
      <span className="absolute inset-0 rounded-md bg-[color-mix(in_oklab,var(--fenix-teal-9)_14%,transparent)]" />
      {timeline.sfx.map((effect, index) => (
        <span key={index} title={effect.sound} className="absolute inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-fenix-teal-9" style={{ left: at(effect.at, timeline.duration) }} />
      ))}
    </Row>
  );
}
