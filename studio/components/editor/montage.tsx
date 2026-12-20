"use client";

import { useMemo, useRef, useState } from "react";
import { Clapperboard, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/catalog-types";
import { Concepts } from "./concepts";
import { CrewRow } from "./crew";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ProjectState } from "@/lib/types";
import { Director } from "./director";
import { HfPlayer, type PlayerHandle } from "./hf-player";
import { PlanTimeline } from "./plan-timeline";
import { clock } from "./time";

export function Montage({
  state,
  blocks,
  styles,
  onChanged,
}: {
  state: ProjectState;
  blocks: readonly CatalogItem[];
  styles: readonly { id: string; name: string }[];
  onChanged: () => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const { project, montage } = state;
  const running = state.job?.status === "running" && state.job.kind === "agent";
  const busy = state.job?.status === "running";
  const player = useRef<PlayerHandle>(null);
  const [time, setTime] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const send = async (message: string): Promise<boolean> => {
    const response = await fetch(`/api/projects/${project.id}/agent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, locale }),
    });
    if (!response.ok) {
      toast.error(await response.text());
      return false;
    }
    await onChanged();
    return true;
  };

  const seek = (at: number): void => {
    player.current?.seek(at);
    setTime(at);
  };

  const byId = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const timeline = montage.timeline;
  const shot = selected === null ? null : (timeline?.shots[selected] ?? null);
  const decision = selected === null ? null : (montage.decisions.find((item) => item.shot === selected) ?? null);

  return (
    <>
      {state.crew && <CrewRow crew={state.crew} />}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(280px,360px)_minmax(0,1fr)_minmax(240px,300px)] gap-3">
        <Director sheets={`/api/projects/${project.id}/files/look`} events={montage.events} running={running} onSend={send} />
        <section className="flex min-h-0 flex-col items-center justify-center rounded-2xl border border-border bg-card p-3">
          {timeline && montage.built ? (
            <div className="aspect-[9/16] h-full max-w-full overflow-hidden rounded-xl bg-black shadow-lg">
              <HfPlayer ref={player} src={`/api/projects/${project.id}/files/build/index.html?v=${montage.built}`} onTime={setTime} />
            </div>
          ) : montage.concepts.length > 0 ? (
            <Concepts
              concepts={montage.concepts}
              blocks={byId}
              thumb={state.thumb ? `/api/projects/${project.id}/files/thumb.jpg` : null}
              busy={busy}
              onChoose={(concept) => void send(format(t.montage.produce, { title: concept.title, id: concept.id }))}
            />
          ) : (
            <div className="flex max-w-xs flex-col items-center gap-3 text-center">
              <Clapperboard className="size-8 text-muted-foreground" />
              <p className="text-body-sm font-medium">{state.scenario.voice.running ? t.voice.preparing : t.montage.empty}</p>
              <p className="text-caption text-muted-foreground">{t.montage.emptyHint}</p>
            </div>
          )}
        </section>
        <section className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-border bg-card p-4">
          {timeline && styles.length > 0 && (
            <div className="flex flex-col gap-2 border-b border-border pb-3">
              <h3 className="text-caption font-medium text-muted-foreground">{t.montage.applyStyle}</h3>
              <div className="flex flex-wrap gap-1.5">
                {styles.map((style) => (
                  <Button key={style.id} size="xs" variant="outline" disabled={busy} onClick={() => void send(format(t.montage.applyMessage, { name: style.name, id: style.id }))}>
                    {style.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {shot ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-body-sm font-semibold">{format(t.montage.shot, { n: shot.index + 1 })}</h2>
                <Badge variant="secondary">{t.montage.layouts[shot.layout]}</Badge>
                {shot.kind && <Badge variant="info">{shot.kind}</Badge>}
              </div>
              <span className="font-mono text-caption text-muted-foreground tabular-nums">
                {clock(shot.start)} – {clock(shot.end)}
              </span>
              {decision ? (
                <>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-caption font-medium text-muted-foreground">{t.montage.what}</h3>
                    <p className="text-body-sm">{decision.what}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-caption font-medium text-muted-foreground">{t.montage.why}</h3>
                    <p className="text-body-sm">{decision.why}</p>
                  </div>
                  {decision.alternatives.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <h3 className="text-caption font-medium text-muted-foreground">{t.montage.alternatives}</h3>
                      {decision.alternatives.map((alternative) => {
                        const block = byId.get(alternative);
                        const name = block ? (block.title[locale] ?? block.title.en) : alternative;
                        return (
                          <div key={alternative} className="flex items-center gap-3 rounded-xl border border-border p-2">
                            <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md bg-black">
                              {block?.preview.poster && <img src={block.preview.poster} alt="" className="absolute inset-0 size-full object-cover" />}
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="truncate text-caption font-medium">{name}</span>
                              <Button
                                size="xs"
                                variant="outline"
                                className="w-fit"
                                disabled={busy}
                                onClick={() => void send(format(t.montage.useAlternative, { n: shot.index + 1, name, id: alternative }))}
                              >
                                <Sparkles />
                                {t.montage.use}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-caption text-muted-foreground">{t.montage.noDecision}</p>
              )}
            </>
          ) : (
            <p className="text-caption text-muted-foreground">{t.montage.selectShot}</p>
          )}
        </section>
      </div>
      {timeline && <PlanTimeline timeline={timeline} time={time} selected={selected} onSeek={seek} onSelect={setSelected} />}
    </>
  );
}
