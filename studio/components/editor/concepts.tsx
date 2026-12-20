"use client";

import { Music, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import type { Concept, ConceptBeat } from "@/lib/types";
import { clock } from "./time";

function Beat({ beat, blocks, thumb }: { beat: ConceptBeat; blocks: ReadonlyMap<string, CatalogItem>; thumb: string | null }) {
  const { t, locale } = useI18n();
  const block = blocks.get(beat.scene);
  const image = block?.preview.poster ?? (beat.scene === "speaker" ? thumb : null);
  const label = block ? (block.title[locale] ?? block.title.en) : beat.scene === "speaker" ? t.montage.speaker : beat.scene;
  return (
    <li className="flex w-28 shrink-0 flex-col gap-1">
      <div className="relative h-24 overflow-hidden rounded-lg bg-foreground/10">
        {image && <img src={image} alt="" className="absolute inset-0 size-full object-cover" />}
        <span className="absolute top-1 left-1 rounded bg-black/70 px-1 font-mono text-[11px] text-white">{clock(beat.at).replace(/\.\d+$/, "")}</span>
      </div>
      <span className="truncate text-caption font-medium">{label}</span>
      <span className="line-clamp-3 text-caption text-foreground/75">{beat.text}</span>
    </li>
  );
}

export function Concepts({ concepts, blocks, thumb, busy, onChoose }: { concepts: readonly Concept[]; blocks: ReadonlyMap<string, CatalogItem>; thumb: string | null; busy: boolean; onChoose: (concept: Concept) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex size-full flex-col gap-3 overflow-y-auto px-2 py-3 [scrollbar-width:thin]">
      <h2 className="px-3 text-title-lg">{t.montage.ideas}</h2>
      {concepts.map((concept) => (
        <article key={concept.id} className="flex flex-col gap-3 rounded-2xl p-3 transition-colors hover:bg-foreground/6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex max-w-xl flex-col gap-1">
              <h3 className="text-title-sm">{concept.title}</h3>
              <p className="text-body-sm text-foreground/85">{concept.idea}</p>
              {concept.why && <p className="text-footnote text-foreground/70">{concept.why}</p>}
              {concept.music && (
                <span className="flex items-center gap-1.5 text-footnote text-foreground/70">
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
          <ol className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {concept.beats.map((beat, index) => (
              <Beat key={index} beat={beat} blocks={blocks} thumb={thumb} />
            ))}
          </ol>
        </article>
      ))}
    </div>
  );
}
