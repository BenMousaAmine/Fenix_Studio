"use client";

import type { ReactNode, RefObject } from "react";
import { Pause, Play, Scissors, SkipBack, SkipForward, Undo2 } from "lucide-react";
import { Tool } from "@/components/studio/parts";
import { Timecode } from "@/components/studio/transport";
import { Spinner } from "@/components/ui/spinner";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@/components/ui/toolbar";
import { useI18n } from "@/lib/i18n/client";
import { clock } from "./time";

export function CutScreen({ id, ready, thumb, videoRef, onToggle, onStopped }: { id: string; ready: boolean; thumb: boolean; videoRef: RefObject<HTMLVideoElement | null>; onToggle: () => void; onStopped: () => void }) {
  const { t } = useI18n();
  return (
    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-fenix-black ring-1 ring-white/15">
      {ready ? (
        <video ref={videoRef} src={`/api/projects/${id}/files/preview/proxy.mp4`} playsInline preload="auto" onClick={onToggle} onPause={onStopped} onEnded={onStopped} className="size-full cursor-pointer object-cover" />
      ) : (
        <>
          {thumb && <img src={`/api/projects/${id}/files/thumb.jpg`} alt="" className="absolute inset-0 size-full object-cover opacity-40" />}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-3 text-center text-footnote text-white">
            <Spinner className="size-5" />
            {t.editor.previewPending}
          </div>
        </>
      )}
    </div>
  );
}

export function CutWords({ kept, onToggle }: { kept: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return (
    <ToolbarButton onClick={onToggle} className="text-foreground">
      {kept ? <Scissors /> : <Undo2 />}
      {kept ? t.editor.cutWords : t.editor.restoreWords}
    </ToolbarButton>
  );
}

export function CutTransport({ ready, playing, position, length, onToggle, onPrevious, onNext, children }: { ready: boolean; playing: boolean; position: number; length: number; onToggle: () => void; onPrevious: () => void; onNext: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Toolbar material="liquid" aria-label={t.player.controls} className="shrink-0 rounded-full px-2">
      <Tool label={t.editor.previous} onClick={onPrevious} disabled={!ready}>
        <SkipBack />
      </Tool>
      <ToolbarButton onClick={onToggle} aria-label={playing ? t.editor.pause : t.editor.play} disabled={!ready} className="text-foreground">
        {playing ? <Pause /> : <Play />}
      </ToolbarButton>
      <Tool label={t.editor.next} onClick={onNext} disabled={!ready}>
        <SkipForward />
      </Tool>
      <Timecode position={clock(position)} duration={length} />
      {children && <ToolbarSeparator orientation="vertical" className="data-[orientation=vertical]:mx-1 data-[orientation=vertical]:h-5 data-[orientation=vertical]:w-px" />}
      {children}
    </Toolbar>
  );
}
