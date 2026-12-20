"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";

export interface Destination {
  readonly id: string;
  readonly title: string;
}

function Preview({ item }: { item: CatalogItem }) {
  const { t } = useI18n();
  return (
    <div className="relative aspect-[4/5] w-full shrink-0 overflow-hidden rounded-xl bg-fenix-black ring-1 ring-white/10">
      {item.preview.video ? (
        <video key={item.id} src={item.preview.video} poster={item.preview.poster} autoPlay muted loop playsInline className="absolute inset-0 size-full object-contain" />
      ) : item.preview.poster ? (
        <img src={item.preview.poster} alt="" className="absolute inset-0 size-full object-contain" />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-footnote text-white/70">{t.explore.noPreview}</div>
      )}
    </div>
  );
}

function Facts({ item }: { item: CatalogItem }) {
  const { t } = useI18n();
  const rows: readonly (readonly [string, string])[] = [
    [t.explore.source, t.explore.sources[item.source]],
    [t.explore.type, t.explore.types[item.type]],
    [t.explore.format, t.explore.orientations[item.orientation]],
    [t.explore.duration, item.duration === null ? "—" : `${item.duration} s`],
  ];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-footnote">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Destinations({ projects, sending, onUse }: { projects: readonly Destination[]; sending: string | null; onUse: (project: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-body font-semibold">{t.explore.useIn}</h3>
      <p className="text-footnote text-muted-foreground">{projects.length === 0 ? t.explore.noProjects : t.explore.useHint}</p>
      {projects.map((project) => (
        <Button key={project.id} variant="secondary" size="sm" className="justify-start" loading={sending === project.id} disabled={sending !== null} onClick={() => onUse(project.id)}>
          <span className="truncate">{project.title}</span>
        </Button>
      ))}
    </div>
  );
}

export function Details({ item, title, description, projects, sending, onUse }: { item: CatalogItem; title: string; description: string; projects: readonly Destination[]; sending: string | null; onUse: (project: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <Preview item={item} />
      <div className="flex flex-col gap-2">
        <h2 className="text-title">{title}</h2>
        <p className="text-body-sm leading-relaxed text-foreground/85">{description}</p>
      </div>
      <Facts item={item} />
      <div className="flex flex-wrap gap-1">
        {item.tags.map((tag) => (
          <Badge key={tag} variant="secondary" size="sm">
            {tag}
          </Badge>
        ))}
      </div>
      {item.source === "fenix" ? (
        <Destinations projects={projects} sending={sending} onUse={onUse} />
      ) : (
        <div className="flex flex-col items-start gap-2">
          <Button disabled>{t.explore.use}</Button>
          <p className="text-footnote text-muted-foreground">{t.explore.hfSoon}</p>
        </div>
      )}
      <code className="font-mono text-caption text-muted-foreground">{item.id}</code>
    </div>
  );
}
