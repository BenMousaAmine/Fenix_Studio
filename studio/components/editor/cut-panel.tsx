"use client";

import { useMemo, type ReactNode } from "react";
import { CheckCircle2, Scissors } from "lucide-react";
import { Panel, Subheading } from "@/components/studio/parts";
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
  screen,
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
  screen: ReactNode;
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
    <Panel label={t.editor.summary} side="right" className="flex flex-col p-0">
      <div className="grid shrink-0 grid-cols-[7rem_minmax(0,1fr)] items-end gap-4 p-4">
        {screen}
        <div className="flex flex-col gap-1.5">
          <Subheading>{t.editor.final}</Subheading>
          <p className="font-mono text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">{clock(keptSeconds(keeps))}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-footnote">
            <dt className="text-muted-foreground">{t.editor.original}</dt>
            <dd className="font-mono tabular-nums">{clock(cut.duration)}</dd>
            <dt className="text-muted-foreground">{t.editor.pieces}</dt>
            <dd className="font-mono tabular-nums">{keeps.length}</dd>
          </dl>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-1 [scrollbar-width:thin]">
        <Words id={id} cut={cut} keeps={keeps} chosen={chosen} disabled={applying} onSeek={onSeek} onChanged={onChanged} />
        <Takes advice={takes} />
        <div className="flex flex-col gap-1.5">
          <Subheading>{t.editor.removed}</Subheading>
          {spoken.length === 0 && pauses.length === 0 && <p className="text-footnote">{t.editor.nothingRemoved}</p>}
          <ul className="-mx-2 flex flex-col">
            {spoken.map(({ gap, reason, text }) => (
              <li key={`${gap[0]}`}>
                <button type="button" onClick={() => onSeek(gap[0])} className="flex w-full flex-col items-start gap-1 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex w-full items-center justify-between gap-2">
                    <Badge variant={REASON_BADGE[reason]}>{t.editor.reasons[reason]}</Badge>
                    <span className="font-mono text-caption text-muted-foreground tabular-nums">{clock(gap[0])}</span>
                  </span>
                  <span className="text-footnote text-foreground/80 line-through decoration-fenix-red-9">{text}</span>
                </button>
              </li>
            ))}
          </ul>
          {pauses.length > 0 && (
            <p className="flex items-center justify-between text-footnote">
              <Badge variant="secondary">{t.editor.reasons.pause}</Badge>
              <span className="font-mono text-caption text-muted-foreground tabular-nums">
                {pauses.length} × · {pauseSeconds.toFixed(1)} s
              </span>
            </p>
          )}
        </div>
        <p className="text-footnote leading-relaxed text-muted-foreground">{t.editor.transcriptHint}</p>
      </div>
      <div className="flex shrink-0 flex-col gap-2.5 p-4">
        {dirty && !applying && <span className="text-footnote text-warning-text">{t.editor.unsaved}</span>}
        {!dirty && !applying && (
          <span className="flex items-center gap-1.5 text-footnote text-success-text">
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
    </Panel>
  );
}
