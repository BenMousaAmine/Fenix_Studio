"use client";

import { useMemo } from "react";
import { Clapperboard } from "lucide-react";
import { WritingLoader } from "@/components/loaders/writing-loader";
import { CaptionsRow, ClipsRow, SoundsRow } from "@/components/studio/clips";
import { Stage } from "@/components/studio/parts";
import { useAtTime } from "@/components/studio/player";
import { buildAddress, Screen, thumbAddress } from "@/components/studio/screen";
import { EmptyStrip, Strip } from "@/components/studio/strip";
import { Transport } from "@/components/studio/transport";
import { toast } from "@/components/ui/toast";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ProjectState } from "@/lib/types";
import { Concepts } from "./concepts";
import { Director } from "./director";
import { ShotPanel } from "./shot-panel";

function Waiting({ title, working }: { title: string; working: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex max-w-sm flex-col items-center gap-3 py-10 text-center [--loader-size:14rem]">
      {working ? <WritingLoader /> : <Clapperboard className="size-8 text-muted-foreground" />}
      <p className="text-title-sm">{title}</p>
      {!working && <p className="text-footnote text-foreground/75">{t.montage.emptyHint}</p>}
    </div>
  );
}

export function Montage({ state, blocks, styles, onChanged }: { state: ProjectState; blocks: readonly CatalogItem[]; styles: readonly { id: string; name: string }[]; onChanged: () => Promise<void> }) {
  const { t, locale } = useI18n();
  const { project, montage } = state;
  const { timeline, built } = montage;
  const busy = state.job?.status === "running";
  const running = busy && state.job?.kind === "agent";
  const byId = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const poster = state.thumb ? thumbAddress(project.id) : null;
  const current = useAtTime((time) => timeline?.shots.findIndex((item) => time >= item.start && time < item.end) ?? -1);
  const shot = timeline?.shots[current] ?? null;
  const decision = montage.decisions.find((item) => item.shot === shot?.index) ?? null;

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

  return (
    <>
      <Stage
        left={<Director crew={state.crew} sheets={`/api/projects/${project.id}/files/look`} events={montage.events} running={running} onSend={send} />}
        right={timeline && <ShotPanel shot={shot} decision={decision} styles={styles} blocks={byId} busy={busy} onAsk={(message) => void send(message)} />}
      >
        {timeline && built ? (
          <>
            <Screen src={buildAddress(project.id, built)} poster={poster} className="w-[min(60vw,15rem)] rounded-[1.5rem] shadow-2xl ring-1 ring-white/15 lg:min-h-0 lg:w-auto lg:flex-1" />
            <Transport timeline={timeline} />
          </>
        ) : montage.concepts.length > 0 ? (
          <Concepts concepts={montage.concepts} blocks={byId} thumb={poster} busy={busy} onChoose={(concept) => void send(format(t.montage.produce, { title: concept.title, id: concept.id }))} />
        ) : (
          <Waiting title={state.scenario.voice.running ? t.voice.preparing : running ? t.montage.working : t.montage.empty} working={running || state.scenario.voice.running} />
        )}
      </Stage>
      {timeline ? (
        <Strip duration={timeline.duration} label={t.player.timeline}>
          <ClipsRow timeline={timeline} film={montage.film} height={68} />
          <CaptionsRow timeline={timeline} />
          <SoundsRow timeline={timeline} />
        </Strip>
      ) : (
        <EmptyStrip duration={state.scenario.card?.duration ?? project.duration ?? 15} label={t.player.timeline} row={t.montage.tracks.shots} />
      )}
    </>
  );
}
