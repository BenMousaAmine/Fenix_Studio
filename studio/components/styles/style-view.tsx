"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Hammer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { StyleState } from "@/lib/style-types";

type Field = keyof Messages["styles"]["fields"];
const FIELDS: readonly Field[] = ["mood", "pacing", "captions", "typography", "layouts", "motion", "transitions", "effects", "uses3d", "sound"];

export function StyleView({ initial, blocks }: { initial: StyleState; blocks: readonly CatalogItem[] }) {
  const { t, locale } = useI18n();
  const [state, setState] = useState(initial);
  const byId = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const waiting = state.status === "studying" || state.status === "analyzing" || state.builder.running;
  const [asking, setAsking] = useState<number | null>(null);
  const build = async (gap: number): Promise<void> => {
    setAsking(gap);
    const response = await fetch(`/api/styles/${state.id}/build`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gap, locale }),
    });
    setAsking(null);
    if (response.ok) await refresh();
  };

  const refresh = useCallback(async (): Promise<void> => {
    const response = await fetch(`/api/styles/${state.id}`, { cache: "no-store" });
    if (response.ok) setState((await response.json()) as StyleState);
  }, [state.id]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  const { metrics, card } = state;
  const longest = Math.max(...(metrics?.shots.map((shot) => shot.end - shot.start) ?? [1]), 0.1);
  const tiles: [string, string][] = metrics
    ? [
        [t.styles.shots, String(metrics.shot.count)],
        [t.styles.average, `${metrics.shot.average.toFixed(2)} s`],
        [t.styles.firstCut, metrics.shot.first_cut === null ? "—" : `${metrics.shot.first_cut.toFixed(2)} s`],
        [t.styles.face, `${Math.round(metrics.face.present * 100)}%`],
        [t.styles.speech, metrics.sound.words_per_minute ? format(t.styles.wpm, { count: metrics.sound.words_per_minute }) : "—"],
        [t.styles.loudness, metrics.sound.loudness === undefined ? "—" : `${metrics.sound.loudness} LUFS`],
      ]
    : [];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Link href="/styles" className="flex w-fit items-center gap-1.5 text-body-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          {t.styles.back}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title-lg">{card?.name || state.title}</h1>
          <Badge variant={state.status === "ready" ? "success" : state.status === "failed" ? "danger" : "info"} dot>
            {t.styles.status[state.status]}
          </Badge>
          {waiting && <Spinner className="size-4" />}
        </div>
        {card?.summary && <p className="max-w-3xl text-body-sm text-muted-foreground">{card.summary}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {state.sheet && <img src={`/api/styles/${state.id}/files/sheet.jpg`} alt="" className="w-full rounded-2xl border border-border" />}
          {metrics && (
            <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="grid grid-cols-3 gap-2">
                {tiles.map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5 rounded-xl bg-muted/60 px-3 py-2">
                    <span className="text-caption text-muted-foreground">{label}</span>
                    <span className="font-mono text-body-sm font-semibold tabular-nums">{value}</span>
                  </div>
                ))}
              </div>
              <h3 className="text-caption font-medium text-muted-foreground">{t.styles.rhythm}</h3>
              <div className="flex h-16 items-end gap-1">
                {metrics.shots.map((shot, i) => (
                  <div
                    key={i}
                    title={`${(shot.end - shot.start).toFixed(2)} s`}
                    className="flex-1 rounded-t bg-primary/80"
                    style={{ height: `${Math.max(6, ((shot.end - shot.start) / longest) * 100)}%` }}
                  />
                ))}
              </div>
              <h3 className="text-caption font-medium text-muted-foreground">{t.styles.palette}</h3>
              <div className="flex h-8 overflow-hidden rounded-lg">
                {metrics.palette.map((color) => (
                  <div key={color.hex} title={color.hex} style={{ background: color.hex, flexGrow: color.share }} />
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {card ? (
            <>
              <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
                <h2 className="text-body-sm font-semibold">{t.styles.look}</h2>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {FIELDS.filter((field) => card[field]).map((field) => (
                    <div key={field} className="flex flex-col gap-0.5">
                      <dt className="text-caption font-medium text-muted-foreground">{t.styles.fields[field]}</dt>
                      <dd className="text-body-sm">{card[field]}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              {card.matches.length > 0 && (
                <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
                  <h2 className="text-body-sm font-semibold">{t.styles.matches}</h2>
                  {card.matches.map((match) => {
                    const block = byId.get(match.id);
                    return (
                      <div key={match.id} className="flex items-center gap-3">
                        <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-black">
                          {block?.preview.poster && <img src={block.preview.poster} alt="" className="absolute inset-0 size-full object-cover" />}
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <span className="text-caption font-medium">{block ? (block.title[locale] ?? block.title.en) : match.id}</span>
                          <span className="text-caption text-muted-foreground">{match.why}</span>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
              {card.gaps.length > 0 && (
                <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
                  <h2 className="text-body-sm font-semibold">{t.styles.gaps}</h2>
                  {card.gaps.map((gap, i) => (
                    <div key={i} className="flex flex-col gap-1.5 rounded-xl border border-dashed border-border p-3">
                      <span className="text-body-sm font-medium">{gap.what}</span>
                      <span className="text-caption text-muted-foreground">{gap.why}</span>
                      <Button size="xs" variant="outline" className="w-fit" disabled={state.builder.running} loading={asking === i} onClick={() => void build(i)}>
                        <Hammer />
                        {t.styles.build}
                      </Button>
                    </div>
                  ))}
                </section>
              )}
              {state.builder.events.length > 0 && (
                <section className="flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-4">
                  <h2 className="flex items-center gap-2 text-body-sm font-semibold">
                    <Hammer className="size-4" />
                    {t.styles.build}
                  </h2>
                  {state.builder.events.map((event, i) =>
                    event.kind === "tool" ? (
                      <span key={i} className="truncate font-mono text-caption text-muted-foreground">
                        {event.name} {event.detail}
                      </span>
                    ) : event.kind === "text" || event.kind === "result" ? (
                      <span key={i} className="text-body-sm">
                        {event.text}
                      </span>
                    ) : null,
                  )}
                  {state.builder.running && (
                    <span className="flex items-center gap-2 text-caption text-muted-foreground">
                      <Spinner className="size-3.5" />
                      {t.styles.building}
                    </span>
                  )}
                </section>
              )}
              {card.rules.length > 0 && (
                <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
                  <h2 className="text-body-sm font-semibold">{t.styles.rules}</h2>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
                    {card.rules.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
              {state.events
                .filter((event) => event.kind === "tool" || event.kind === "text")
                .map((event, i) => (
                  <span key={i} className="text-caption text-muted-foreground">
                    {event.kind === "tool" ? `${event.name} ${event.detail}` : event.text}
                  </span>
                ))}
              {waiting && <Spinner className="size-4" />}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
