"use client";

import { useMemo } from "react";
import { CheckCircle2, Scissors } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { gaps, keptSeconds, type Span } from "@/lib/cut";
import { useI18n } from "@/lib/i18n/client";
import type { CutState, TakeAdvice } from "@/lib/types";
import { Takes } from "./takes";
import { Words } from "./words";
import { clock, reasonOf, spokenIn } from "./time";

const REASON_BADGE = { restart: "warning", noise: "danger", pause: "secondary", cut: "info" } as const;

export function CutPanel({
  id,
  chosen,
  onChanged,
  cut,
  keeps,
  dirty,
  applying,
  takes,
  onSeek,
  onApply,
}: {
  id: string;
  chosen: number | null;
  onChanged: () => Promise<void>;
  cut: CutState;
  keeps: readonly Span[];
  dirty: boolean;
  applying: boolean;
  takes: readonly TakeAdvice[];
  onSeek: (time: number) => void;
  onApply: () => void;
}) {
  const { t } = useI18n();
  const removed = useMemo(
    () => gaps(keeps, cut.duration).map((gap) => ({ gap, reason: reasonOf(gap, cut.words, cut.chunks), text: spokenIn(gap, cut.words) })),
    [keeps, cut],
  );
  const spoken = removed.filter((item) => item.reason !== "pause");
  const pauses = removed.filter((item) => item.reason === "pause");
  const pauseSeconds = pauses.reduce((sum, item) => sum + item.gap[1] - item.gap[0], 0);

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-body-sm font-semibold">{t.editor.summary}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2 px-4 py-3">
        {[
          [t.editor.original, clock(cut.duration)],
          [t.editor.final, clock(keptSeconds(keeps))],
          [t.editor.pieces, String(keeps.length)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 rounded-xl bg-muted/60 px-2.5 py-2">
            <span className="text-caption text-muted-foreground">{label}</span>
            <span className="font-mono text-body-sm font-semibold tabular-nums">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-3">
        <div className="-mx-4">
          <Words id={id} cut={cut} keeps={keeps} chosen={chosen} disabled={applying} onSeek={onSeek} onChanged={onChanged} />
          <Takes advice={takes} />
        </div>
        <h3 className="text-caption font-medium text-muted-foreground">{t.editor.removed}</h3>
        {spoken.length === 0 && pauses.length === 0 && <p className="text-caption text-muted-foreground">{t.editor.nothingRemoved}</p>}
        {spoken.map(({ gap, reason, text }) => (
          <button
            key={`${gap[0]}`}
            type="button"
            onClick={() => onSeek(gap[0])}
            className="flex flex-col items-start gap-1 rounded-xl border border-border px-3 py-2 text-left transition-colors hover:bg-accent"
          >
            <span className="flex w-full items-center justify-between gap-2">
              <Badge variant={REASON_BADGE[reason]}>{t.editor.reasons[reason]}</Badge>
              <span className="font-mono text-caption text-muted-foreground tabular-nums">{clock(gap[0])}</span>
            </span>
            <span className="text-caption line-through decoration-fenix-red-9">{text}</span>
          </button>
        ))}
        {pauses.length > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-dashed border-border px-3 py-2">
            <Badge variant="secondary">{t.editor.reasons.pause}</Badge>
            <span className="font-mono text-caption text-muted-foreground tabular-nums">
              {pauses.length} × · {pauseSeconds.toFixed(1)} s
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-border px-4 py-3">
        {dirty && !applying && <span className="text-caption text-warning-text">{t.editor.unsaved}</span>}
        {!dirty && !applying && (
          <span className="flex items-center gap-1.5 text-caption text-success-text">
            <CheckCircle2 className="size-3.5" />
            {t.editor.saved}
          </span>
        )}
        <Button onClick={onApply} disabled={!dirty || applying} loading={applying} block>
          <Scissors />
          {applying ? t.editor.applying : t.editor.apply}
        </Button>
        <p className="text-caption text-muted-foreground">{t.editor.shortcuts}</p>
      </div>
    </section>
  );
}
