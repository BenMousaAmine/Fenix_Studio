"use client";

import type { RefObject } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/lib/i18n/client";
import { clock } from "./time";

export function Player({
  id,
  ready,
  thumb,
  videoRef,
  playing,
  position,
  length,
  onToggle,
  onPrevious,
  onNext,
  onStopped,
}: {
  id: string;
  ready: boolean;
  thumb: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  playing: boolean;
  position: number;
  length: number;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onStopped: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className="flex min-h-0 flex-col items-center gap-3 rounded-2xl border border-border bg-card p-3">
      <div className="flex min-h-0 w-full flex-1 justify-center">
        <div className="relative aspect-[9/16] h-full max-w-full overflow-hidden rounded-xl bg-black shadow-lg">
          {ready ? (
            <video
              ref={videoRef}
              src={`/api/projects/${id}/files/preview/proxy.mp4`}
              playsInline
              preload="auto"
              onClick={onToggle}
              onPause={onStopped}
              onEnded={onStopped}
              className="size-full cursor-pointer object-contain"
            />
          ) : (
            <>
              {thumb && <img src={`/api/projects/${id}/files/thumb.jpg`} alt="" className="absolute inset-0 size-full object-cover opacity-40" />}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-body-sm text-white">
                <Spinner className="size-6" />
                {t.editor.previewPending}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" onClick={onPrevious} aria-label={t.editor.previous} disabled={!ready}>
          <SkipBack />
        </Button>
        <Button size="icon" shape="pill" onClick={onToggle} aria-label={playing ? t.editor.pause : t.editor.play} disabled={!ready}>
          {playing ? <Pause /> : <Play />}
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onNext} aria-label={t.editor.next} disabled={!ready}>
          <SkipForward />
        </Button>
        <span className="ml-2 font-mono text-caption tabular-nums text-muted-foreground">
          <span className="text-foreground">{clock(position)}</span> / {clock(length)}
        </span>
      </div>
    </section>
  );
}
