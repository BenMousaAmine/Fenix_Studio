"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Scissors, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { wordKept, type Span } from "@/lib/cut";
import { useI18n } from "@/lib/i18n/client";
import type { WordInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface Selection {
  readonly from: number;
  readonly to: number;
}

export function Transcript({
  words,
  keeps,
  current,
  playing,
  selection,
  onSelect,
  onSeek,
  onToggle,
}: {
  words: readonly WordInfo[];
  keeps: readonly Span[];
  current: number;
  playing: boolean;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  onSeek: (time: number) => void;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const [anchor, setAnchor] = useState<number | null>(null);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);

  const paragraphs = useMemo(() => {
    const groups: number[][] = [];
    words.forEach((word, index) => {
      const last = groups.at(-1);
      const previous = words[index - 1];
      if (last && previous && previous.chunk === word.chunk) last.push(index);
      else groups.push([index]);
    });
    return groups;
  }, [words]);

  useEffect(() => {
    if (!playing || current < 0) return;
    refs.current[current]?.scrollIntoView({ block: "nearest" });
  }, [current, playing]);

  useEffect(() => {
    const stop = (): void => setAnchor(null);
    window.addEventListener("pointerup", stop);
    return () => window.removeEventListener("pointerup", stop);
  }, []);

  const selected = (index: number): boolean => selection !== null && index >= selection.from && index <= selection.to;
  const selectionKept =
    selection !== null && words.slice(selection.from, selection.to + 1).every((word) => wordKept(keeps, word));

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-body-sm font-semibold">{t.editor.transcript}</h2>
        {selection && (
          <Button size="xs" variant={selectionKept ? "destructive-soft" : "secondary"} onClick={onToggle}>
            {selectionKept ? <Scissors /> : <Undo2 />}
            {selectionKept ? t.editor.cutWords : t.editor.restoreWords}
          </Button>
        )}
      </div>
      <p className="px-4 pt-3 text-caption text-muted-foreground">{t.editor.transcriptHint}</p>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 select-none">
        {paragraphs.map((group) => (
          <p key={group[0]} className="mb-3 text-body-sm leading-7">
            {group.map((index) => {
              const word = words[index];
              if (!word) return null;
              const isKept = wordKept(keeps, word);
              return (
                <span key={index}>
                  <span
                    ref={(element) => {
                      refs.current[index] = element;
                    }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      setAnchor(index);
                      onSelect({ from: index, to: index });
                      onSeek(word.start);
                    }}
                    onPointerEnter={() => {
                      if (anchor !== null) onSelect({ from: Math.min(anchor, index), to: Math.max(anchor, index) });
                    }}
                    className={cn(
                      "cursor-text rounded px-0.5 py-0.5 transition-colors",
                      !isKept && "text-muted-foreground/60 line-through decoration-fenix-red-9",
                      word.uncertain && isKept && "underline decoration-dotted decoration-muted-foreground underline-offset-4",
                      index === current && "bg-primary/20 text-foreground",
                      selected(index) && "bg-primary/35 text-foreground",
                    )}
                  >
                    {word.text}
                  </span>{" "}
                </span>
              );
            })}
          </p>
        ))}
      </div>
    </section>
  );
}
