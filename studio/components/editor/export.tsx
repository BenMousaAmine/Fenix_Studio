"use client";

import { useState } from "react";
import { Film, Heart, Layers, MessageCircle, Music2, Send } from "lucide-react";
import { ClipsRow } from "@/components/studio/clips";
import { Heading, Panel, Stage, Subheading } from "@/components/studio/parts";
import { buildAddress, Screen, thumbAddress } from "@/components/studio/screen";
import { Strip } from "@/components/studio/strip";
import { Transport } from "@/components/studio/transport";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import { FINISHES, type FinishChoice, type JobProgress, type ProjectState, type Timeline } from "@/lib/types";
import { ExportedFile } from "./export-file";

const PHONES = ["reels", "tiktok", "shorts"] as const;

function AppOverlay() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[6] text-white">
      <div className="absolute right-[4%] bottom-[21%] flex flex-col items-center gap-[0.9em] text-[clamp(0.7rem,1.3vw,1rem)] [&_svg]:size-[1.35em] [&_svg]:drop-shadow-[0_1px_4px_rgb(0_0_0/0.7)]">
        <Heart />
        <MessageCircle />
        <Send />
        <Music2 />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-[19%] flex-col justify-end gap-1.5 bg-gradient-to-t from-black/70 to-transparent p-[6%]">
        <span className="h-1.5 w-2/5 rounded-full bg-white/80" />
        <span className="h-1.5 w-3/4 rounded-full bg-white/45" />
      </div>
    </div>
  );
}

function Phones({ src, poster }: { src: string; poster: string | null }) {
  const { t } = useI18n();
  return (
    <div className="flex w-full items-center justify-center gap-[2.5%] lg:[container-type:size] lg:min-h-0 lg:flex-1">
      {PHONES.map((target) => (
        <figure key={target} className="flex w-[30%] flex-col items-center gap-2.5 lg:w-[min(30cqw,calc((100cqh-2.5rem)*9/16))]">
          <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[1.4rem] bg-fenix-black shadow-2xl ring-1 ring-white/15">
            {target === "tiktok" ? <Screen src={src} poster={poster} className="size-full rounded-[1.4rem]" /> : poster && <img src={poster} alt="" className="size-full object-cover" />}
            <AppOverlay />
          </div>
          <figcaption className="text-body-sm font-medium">{t.export.targets[target]}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function ExportProgress({ progress }: { progress: JobProgress | undefined }) {
  const { t } = useI18n();
  const drawing = progress?.phase === "3d" && progress.total > 0;
  const share = drawing ? progress.done / progress.total : 0;
  const left = drawing && progress.done >= 5 ? ((Date.now() - progress.since) / progress.done) * (progress.total - progress.done) : null;
  return (
    <div className="flex flex-col gap-2.5">
      <span className="flex items-start gap-2 text-footnote">
        <Spinner className="mt-0.5 size-3.5" />
        <span className="flex flex-col">
          {progress && progress.targets > 1 && <span>{format(t.export.fileOf, { n: progress.index + 1, total: progress.targets })}</span>}
          <span>{drawing ? format(t.export.drawing, { engine: t.export.finishes[progress.quality], done: progress.done, total: progress.total }) : progress?.phase === "check" ? t.export.checking : t.export.running}</span>
          {left !== null && <span className="text-muted-foreground">{format(t.export.left, { minutes: Math.max(1, Math.ceil(left / 60000)) })}</span>}
        </span>
      </span>
      {drawing && <Progress aria-label={t.export.running} value={Math.round(share * 100)} />}
    </div>
  );
}

function Quality({ value, hint, disabled, onChange }: { value: FinishChoice; hint: string; disabled: boolean; onChange: (value: FinishChoice) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-3">
      <Heading>{t.export.quality}</Heading>
      <div role="radiogroup" aria-label={t.export.quality} className="grid grid-cols-2 gap-1.5">
        {FINISHES.map((item) => (
          <Button key={item} role="radio" aria-checked={value === item} size="sm" variant={value === item ? "soft" : "secondary"} disabled={disabled} onClick={() => onChange(item)}>
            {t.export.finishes[item]}
          </Button>
        ))}
      </div>
      <p className="text-footnote leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  );
}

export function Export({ state, timeline, onChanged }: { state: ProjectState; timeline: Timeline; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const { project, finish, montage } = state;
  const busy = state.job?.status === "running";
  const exporting = busy && state.job?.kind === "export";
  const failed = state.job?.kind === "export" && state.job.status === "failed";
  const poster = state.thumb ? thumbAddress(project.id) : null;
  const has3d = timeline.shots.some((shot) => shot.kind === "assembly-3d");
  const [quality, setQuality] = useState<FinishChoice>("auto");

  const times = timeline.finish;
  const engine = quality === "auto" ? (times?.best ?? "raster") : quality;
  const minutes = times && engine !== "raster" ? Math.max(1, Math.round(times[engine] / 60)) : null;
  const expected = minutes === null ? "" : format(t.export.expected, { engine: t.export.finishes[engine], minutes });

  const start = async (each: boolean): Promise<void> => {
    const response = await fetch(`/api/projects/${project.id}/export`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ each, finish: has3d ? quality : "auto" }) });
    if (!response.ok) toast.error(await response.text());
    await onChanged();
  };

  const options = [
    { each: false, icon: Film, title: t.export.all, hint: t.export.allHint },
    { each: true, icon: Layers, title: t.export.each, hint: t.export.eachHint },
  ];

  return (
    <>
      <Stage
        right={
          <Panel label={t.editor.modes.export} side="right" className="flex flex-col gap-6">
            {has3d && <Quality value={quality} hint={`${t.export.finishHints[quality]} ${expected}`.trim()} disabled={busy} onChange={setQuality} />}
            <ul className="flex flex-col gap-4">
              {options.map(({ each, icon: Icon, title, hint }) => (
                <li key={title} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5">
                  <h2 className="flex items-center gap-2 text-body-sm font-semibold">
                    <Icon className="size-4 text-muted-foreground" />
                    {title}
                  </h2>
                  <Button size="sm" variant={each ? "secondary" : "primary"} className="row-span-2" disabled={busy} aria-label={`${t.export.start}: ${title}`} onClick={() => void start(each)}>
                    {t.export.start}
                  </Button>
                  <p className="text-footnote leading-relaxed text-muted-foreground">{hint}</p>
                </li>
              ))}
            </ul>
            <section className="flex flex-col gap-3">
              <Subheading>{t.export.files}</Subheading>
              {exporting && <ExportProgress progress={state.job?.progress} />}
              {failed && <p className="text-footnote wrap-anywhere whitespace-pre-wrap text-danger-text">{state.job?.error}</p>}
              {finish.exports.length === 0 && !exporting && <p className="text-footnote text-muted-foreground">{t.export.empty}</p>}
              <ul className="flex flex-col gap-5">
                {finish.exports.map((file) => (
                  <li key={`${file.target}-${file.refused}`}>
                    <ExportedFile file={file} title={project.title} poster={poster} />
                  </li>
                ))}
              </ul>
            </section>
          </Panel>
        }
      >
        {montage.built && (
          <>
            <Phones src={buildAddress(project.id, montage.built)} poster={poster} />
            <Transport timeline={timeline} />
          </>
        )}
      </Stage>
      <Strip duration={timeline.duration} label={t.player.timeline}>
        <ClipsRow timeline={timeline} film={montage.film} />
      </Strip>
    </>
  );
}
