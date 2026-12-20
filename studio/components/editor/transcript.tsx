"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
}: {
  words: readonly WordInfo[];
  keeps: readonly Span[];
  current: number;
  playing: boolean;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  onSeek: (time: number) => void;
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

  return (
    <section aria-label={t.editor.transcript} className="w-full max-w-4xl min-h-0 flex-1 overflow-y-auto px-4 py-[4vh] select-none lg:[mask-image:linear-gradient(transparent,#000_7%,#000_92%,transparent)] [scrollbar-width:none]">
      {paragraphs.map((group) => (
        <p key={group[0]} className="mb-[0.6em] text-[clamp(1.4rem,2.3vw,2.1rem)] leading-[1.42] font-semibold tracking-[-0.02em]">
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
                    "-mx-[0.12em] cursor-text rounded-md px-[0.12em] transition-colors hover:bg-foreground/12",
                    !isKept && "text-foreground/45 line-through decoration-fenix-red-9 decoration-2",
                    word.uncertain && isKept && "underline decoration-warning decoration-dotted decoration-2 underline-offset-[0.22em]",
                    selected(index) && "bg-foreground/20",
                    index === current && "bg-primary text-primary-foreground hover:bg-primary",
                  )}
                >
                  {word.text}
                </span>{" "}
              </span>
            );
          })}
        </p>
      ))}
    </section>
  );
}
