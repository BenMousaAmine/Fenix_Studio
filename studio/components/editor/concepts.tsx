"use client";

import { Music, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import type { Concept } from "@/lib/types";
import { clock } from "./time";

export function Concepts({
  concepts,
  blocks,
  thumb,
  busy,
  onChoose,
}: {
  concepts: readonly Concept[];
  blocks: ReadonlyMap<string, CatalogItem>;
  thumb: string | null;
  busy: boolean;
  onChoose: (concept: Concept) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <div className="flex w-full flex-col gap-4 overflow-y-auto">
      <h2 className="text-body-sm font-semibold">{t.montage.ideas}</h2>
      {concepts.map((concept) => (
        <article key={concept.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-background/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex max-w-xl flex-col gap-1">
              <h3 className="text-body font-semibold">{concept.title}</h3>
              <p className="text-body-sm text-muted-foreground">{concept.idea}</p>
              {concept.why && <p className="text-caption text-muted-foreground">{concept.why}</p>}
              {concept.music && (
                <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                  <Music className="size-3.5" />
                  {concept.music}
                </span>
              )}
            </div>
            <Button size="sm" onClick={() => onChoose(concept)} disabled={busy}>
              <Sparkles />
              {t.montage.choose}
            </Button>
          </div>
          <ol className="flex gap-2 overflow-x-auto pb-1">
            {concept.beats.map((beat, i) => {
              const block = blocks.get(beat.scene);
              const image = block?.preview.poster ?? (beat.scene === "speaker" ? thumb : null);
              const label = block ? (block.title[locale] ?? block.title.en) : beat.scene === "speaker" ? t.montage.speaker : beat.scene;
              return (
                <li key={i} className="flex w-28 shrink-0 flex-col gap-1">
                  <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-black">
                    {image && <img src={image} alt="" className="absolute inset-0 size-full object-cover" />}
                    <span className="absolute top-1 left-1 rounded bg-black/70 px-1 font-mono text-[10px] text-white">{clock(beat.at).replace(/\.\d+$/, "")}</span>
                  </div>
                  <span className="truncate text-[11px] font-medium">{label}</span>
                  <span className="line-clamp-3 text-[11px] text-muted-foreground">{beat.text}</span>
                </li>
              );
            })}
          </ol>
        </article>
      ))}
    </div>
  );
}
