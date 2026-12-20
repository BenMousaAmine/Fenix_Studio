"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Hammer } from "lucide-react";
import { useRoomLight } from "@/components/studio/light";
import { Heading, Panel, Stage, Subheading } from "@/components/studio/parts";
import { at, Row, Strip } from "@/components/studio/strip";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { StyleCard, StyleMetrics, StyleState } from "@/lib/style-types";

type Field = keyof Messages["styles"]["fields"];
const FIELDS: readonly Field[] = ["mood", "pacing", "captions", "typography", "layouts", "motion", "transitions", "effects", "uses3d", "sound"];

function Measures({ metrics }: { metrics: StyleMetrics }) {
  const { t } = useI18n();
  const rows: readonly (readonly [string, string])[] = [
    [t.styles.shots, String(metrics.shot.count)],
    [t.styles.average, `${metrics.shot.average.toFixed(2)} s`],
    [t.styles.firstCut, metrics.shot.first_cut === null ? "—" : `${metrics.shot.first_cut.toFixed(2)} s`],
    [t.styles.face, `${Math.round(metrics.face.present * 100)}%`],
    [t.styles.speech, metrics.sound.words_per_minute ? format(t.styles.wpm, { count: metrics.sound.words_per_minute }) : "—"],
    [t.styles.loudness, metrics.sound.loudness === undefined ? "—" : `${metrics.sound.loudness} LUFS`],
  ];
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-footnote text-foreground/70">{label}</dt>
            <dd className="font-mono text-title-sm tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div role="img" aria-label={t.styles.palette} className="flex h-8 overflow-hidden rounded-lg ring-1 ring-white/15">
        {metrics.palette.map((color) => (
          <div key={color.hex} title={color.hex} style={{ background: color.hex, flexGrow: color.share }} />
        ))}
      </div>
    </div>
  );
}

function Rhythm({ metrics }: { metrics: StyleMetrics }) {
  const { t } = useI18n();
  const { duration } = metrics;
  return (
    <Strip duration={duration} label={t.player.timeline} live={false}>
      <Row name={t.styles.rhythm} height={48}>
        {metrics.shots.map((shot, index) => (
          <span
            key={index}
            title={`${(shot.end - shot.start).toFixed(2)} s`}
            className="absolute inset-y-0 rounded-md ring-1 ring-white/10 ring-inset"
            style={{ left: at(shot.start, duration), width: `calc(${at(shot.end - shot.start, duration)} - 3px)`, background: metrics.palette[index % Math.max(1, metrics.palette.length)]?.hex }}
          />
        ))}
      </Row>
    </Strip>
  );
}

function Look({ card }: { card: StyleCard }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-3">
      <Heading>{t.styles.look}</Heading>
      <dl className="flex flex-col gap-3">
        {FIELDS.filter((field) => card[field]).map((field) => (
          <div key={field} className="flex flex-col gap-0.5">
            <dt className="text-footnote text-muted-foreground">{t.styles.fields[field]}</dt>
            <dd className="text-footnote leading-relaxed">{card[field]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Matches({ card, blocks }: { card: StyleCard; blocks: ReadonlyMap<string, CatalogItem> }) {
  const { t, locale } = useI18n();
  if (card.matches.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <Heading>{t.styles.matches}</Heading>
      {card.matches.map((match) => {
        const block = blocks.get(match.id);
        return (
          <div key={match.id} className="flex items-start gap-3">
            <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-fenix-black ring-1 ring-white/10">{block?.preview.poster && <img src={block.preview.poster} alt="" className="absolute inset-0 size-full object-cover" />}</div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-body-sm font-medium">{block ? (block.title[locale] ?? block.title.en) : match.id}</span>
              <span className="text-footnote leading-relaxed text-muted-foreground">{match.why}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function Gaps({ card, asking, building, onBuild }: { card: StyleCard; asking: number | null; building: boolean; onBuild: (gap: number) => void }) {
  const { t } = useI18n();
  if (card.gaps.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <Heading>{t.styles.gaps}</Heading>
      {card.gaps.map((gap, index) => (
        <div key={index} className="flex flex-col items-start gap-1.5">
          <span className="text-body-sm font-medium">{gap.what}</span>
          <span className="text-footnote leading-relaxed text-muted-foreground">{gap.why}</span>
          <Button size="xs" variant="secondary" disabled={building} loading={asking === index} onClick={() => onBuild(index)}>
            <Hammer />
            {t.styles.build}
          </Button>
        </div>
      ))}
    </section>
  );
}

function Builder({ builder }: { builder: StyleState["builder"] }) {
  const { t } = useI18n();
  if (builder.events.length === 0) return null;
  return (
    <section className="flex flex-col gap-1.5">
      <Heading>{t.styles.build}</Heading>
      {builder.events.map((event, index) =>
        event.kind === "tool" ? (
          <span key={index} className="truncate font-mono text-caption text-muted-foreground">
            {event.name} {event.detail}
          </span>
        ) : event.kind === "text" || event.kind === "result" ? (
          <span key={index} className="text-footnote leading-relaxed">
            {event.text}
          </span>
        ) : null,
      )}
      {builder.running && (
        <span className="flex items-center gap-2 text-footnote text-muted-foreground">
          <Spinner className="size-3.5" />
          {t.styles.building}
        </span>
      )}
    </section>
  );
}

function Rules({ card }: { card: StyleCard }) {
  const { t } = useI18n();
  if (card.rules.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <Heading>{t.styles.rules}</Heading>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-footnote leading-relaxed">
        {card.rules.map((rule, index) => (
          <li key={index}>{rule}</li>
        ))}
      </ul>
    </section>
  );
}

function Study({ state, waiting }: { state: StyleState; waiting: boolean }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-2">
      <Subheading>{t.styles.status[state.status]}</Subheading>
      {state.events
        .filter((event) => event.kind === "tool" || event.kind === "text")
        .map((event, index) => (
          <span key={index} className="text-footnote leading-relaxed wrap-anywhere text-foreground/80">
            {event.kind === "tool" ? `${event.name} ${event.detail}` : event.text}
          </span>
        ))}
      {waiting && <Spinner className="size-4" />}
    </section>
  );
}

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
  useRoomLight(null, true);

  return (
    <>
      <Stage
        right={
          <Panel label={card?.name || state.title} side="right" className="flex flex-col gap-7">
            {card ? (
              <>
                <Look card={card} />
                <Rules card={card} />
                <Matches card={card} blocks={byId} />
                <Gaps card={card} asking={asking} building={state.builder.running} onBuild={(gap) => void build(gap)} />
                <Builder builder={state.builder} />
              </>
            ) : (
              <Study state={state} waiting={waiting} />
            )}
          </Panel>
        }
      >
        <div className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto px-2 pt-1 pb-3 [scrollbar-width:none]">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/styles" aria-label={t.styles.back} title={t.styles.back} data-slot="button" data-variant="ghost" className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
                <ChevronLeft />
              </Link>
              <h1 className="text-title-lg">{card?.name || state.title}</h1>
              <Badge variant={state.status === "ready" ? "success" : state.status === "failed" ? "danger" : "info"} dot>
                {t.styles.status[state.status]}
              </Badge>
              {waiting && <Spinner className="size-4" />}
            </div>
            {card?.summary && <p className="max-w-[72ch] px-1 text-body leading-relaxed text-foreground/85">{card.summary}</p>}
          </div>
          {metrics && <Measures metrics={metrics} />}
          {state.sheet && <img src={`/api/styles/${state.id}/files/sheet.jpg`} alt="" className="w-full rounded-2xl ring-1 ring-white/15" />}
        </div>
      </Stage>
      {metrics && <Rhythm metrics={metrics} />}
    </>
  );
}
