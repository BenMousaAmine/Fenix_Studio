"use client";

import { Sparkles } from "lucide-react";
import { Heading, Panel, Subheading } from "@/components/studio/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { Decision, TimelineShot } from "@/lib/types";
import { clock } from "./time";

type Ask = (message: string) => void;

function Styles({ styles, busy, onAsk }: { styles: readonly { id: string; name: string }[]; busy: boolean; onAsk: Ask }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <Subheading>{t.montage.applyStyle}</Subheading>
      <div className="flex flex-wrap gap-1.5">
        {styles.map((style) => (
          <Button key={style.id} size="xs" variant="secondary" disabled={busy} onClick={() => onAsk(format(t.montage.applyMessage, { name: style.name, id: style.id }))}>
            {style.name}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Alternatives({ shot, ids, blocks, busy, onAsk }: { shot: TimelineShot; ids: readonly string[]; blocks: ReadonlyMap<string, CatalogItem>; busy: boolean; onAsk: Ask }) {
  const { t, locale } = useI18n();
  return (
    <div className="flex flex-col gap-2.5">
      <Subheading>{t.montage.alternatives}</Subheading>
      <ul className="grid grid-cols-2 gap-2.5">
        {ids.map((id) => {
          const block = blocks.get(id);
          const name = block ? (block.title[locale] ?? block.title.en) : id;
          return (
            <li key={id} className="flex flex-col gap-1.5">
              <span className="relative aspect-square overflow-hidden rounded-xl bg-fenix-black ring-1 ring-white/10">{block?.preview.poster && <img src={block.preview.poster} alt="" className="absolute inset-0 size-full object-cover" />}</span>
              <span className="truncate text-footnote font-medium">{name}</span>
              <Button size="xs" variant="secondary" className="w-fit" disabled={busy} onClick={() => onAsk(format(t.montage.useAlternative, { n: shot.index + 1, name, id }))}>
                <Sparkles />
                {t.montage.use}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Choice({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Subheading>{label}</Subheading>
      <p className="text-body-sm leading-relaxed">{text}</p>
    </div>
  );
}

function Shot({ shot }: { shot: TimelineShot }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <Heading aside={<span className="font-mono text-footnote text-muted-foreground tabular-nums">{`${clock(shot.start)} – ${clock(shot.end)}`}</span>}>{format(t.montage.shot, { n: shot.index + 1 })}</Heading>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{t.montage.layouts[shot.layout]}</Badge>
        {shot.kind && <Badge variant="secondary">{shot.kind}</Badge>}
      </div>
    </div>
  );
}

export function ShotPanel({ shot, decision, styles, blocks, busy, onAsk }: { shot: TimelineShot | null; decision: Decision | null; styles: readonly { id: string; name: string }[]; blocks: ReadonlyMap<string, CatalogItem>; busy: boolean; onAsk: Ask }) {
  const { t } = useI18n();
  return (
    <Panel label={shot ? format(t.montage.shot, { n: shot.index + 1 }) : t.montage.tracks.shots} side="right" className="flex flex-col gap-5">
      {shot ? (
        <>
          <Shot shot={shot} />
          {decision ? (
            <>
              <Choice label={t.montage.what} text={decision.what} />
              <Choice label={t.montage.why} text={decision.why} />
              {decision.alternatives.length > 0 && <Alternatives shot={shot} ids={decision.alternatives} blocks={blocks} busy={busy} onAsk={onAsk} />}
            </>
          ) : (
            <p className="text-footnote text-muted-foreground">{t.montage.noDecision}</p>
          )}
        </>
      ) : (
        <p className="text-footnote leading-relaxed text-foreground/80">{t.montage.noDecision}</p>
      )}
      {styles.length > 0 && <Styles styles={styles} busy={busy} onAsk={onAsk} />}
    </Panel>
  );
}
