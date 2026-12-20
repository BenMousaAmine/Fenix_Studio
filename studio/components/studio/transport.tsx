"use client";

import { useEffect, type ReactNode } from "react";
import { Maximize, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { clock } from "@/components/editor/time";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@/components/ui/toolbar";
import { useI18n } from "@/lib/i18n/client";
import type { Timeline } from "@/lib/types";
import { Tool } from "./parts";
import { player, useAtTime, usePlayer } from "./player";

const RATES = [0.25, 0.5, 1, 1.5, 2, 4];

export function Timecode({ position, duration }: { position: string; duration: number }) {
  return (
    <span className="shrink-0 px-2 font-mono text-body-sm whitespace-nowrap tabular-nums">
      {position} <span className="hidden text-muted-foreground sm:inline lg:max-xl:hidden">/ {clock(duration)}</span>
    </span>
  );
}

function PlayerTimecode({ duration }: { duration: number }) {
  const position = useAtTime(clock);
  return <Timecode position={position} duration={duration} />;
}

function Sound() {
  const { t } = useI18n();
  const { muted, volume } = usePlayer();
  const silent = muted || volume === 0;
  return (
    <>
      <Tool label={silent ? t.player.unmute : t.player.mute} onClick={() => player.sound({ muted: !silent, ...(volume === 0 ? { volume: 1 } : {}) })}>
        {silent ? <VolumeX /> : <Volume2 />}
      </Tool>
      <span className="hidden w-20 shrink-0 px-2 sm:block lg:max-xl:hidden">
        <Slider
          aria-label={t.player.volume}
          value={[silent ? 0 : volume]}
          min={0}
          max={1}
          step={0.05}
          onValueChange={(next: number | readonly number[]) => player.sound({ muted: false, volume: typeof next === "number" ? next : (next[0] ?? 1) })}
        />
      </span>
    </>
  );
}

function Speed() {
  const { t } = useI18n();
  const { rate } = usePlayer();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<ToolbarButton aria-label={`${t.player.speed} ${rate}x`} className="font-mono tabular-nums" />}>{rate}x</DropdownMenuTrigger>
      <DropdownMenuContent align="center" side="top" className="min-w-24">
        <DropdownMenuRadioGroup value={String(rate)} onValueChange={(next) => player.speed(Number(next))}>
          {RATES.map((item) => (
            <DropdownMenuRadioItem closeOnClick key={item} value={String(item)}>
              {item}x
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useSpace(): void {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      const target = event.target as HTMLElement;
      if (event.code !== "Space" || event.metaKey || event.ctrlKey || event.altKey || target.closest("input, textarea, select, summary, a, button, [role=button], [role=radio], [role=dialog], [role=menu]")) return;
      event.preventDefault();
      player.toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

export function Transport({ timeline, children }: { timeline: Timeline; children?: ReactNode }) {
  const { t } = useI18n();
  const { playing } = usePlayer();
  useSpace();
  const jump = (step: 1 | -1): void => {
    const index = timeline.shots.findLastIndex((shot) => shot.start <= player.time() + 0.01);
    const next = timeline.shots[Math.min(timeline.shots.length - 1, Math.max(0, index + step))];
    if (next) player.seek(next.start);
  };
  return (
    <Toolbar material="liquid" aria-label={t.player.controls} className="shrink-0 rounded-full px-2">
      <Tool label={t.player.previous} onClick={() => jump(-1)}>
        <SkipBack />
      </Tool>
      <ToolbarButton aria-label={playing ? t.editor.pause : t.editor.play} onClick={player.toggle} className="text-foreground">
        {playing ? <Pause /> : <Play />}
      </ToolbarButton>
      <Tool label={t.player.next} onClick={() => jump(1)}>
        <SkipForward />
      </Tool>
      <PlayerTimecode duration={timeline.duration} />
      <Sound />
      <Speed />
      <Tool label={t.player.fullscreen} onClick={player.fullscreen}>
        <Maximize />
      </Tool>
      {children && <ToolbarSeparator orientation="vertical" className="data-[orientation=vertical]:mx-1 data-[orientation=vertical]:h-5 data-[orientation=vertical]:w-px" />}
      {children}
    </Toolbar>
  );
}
