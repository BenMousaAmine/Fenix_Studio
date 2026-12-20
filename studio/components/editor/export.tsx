"use client";

import { useState } from "react";
import { Box, Download, Film, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import { FINISHES, type FinishChoice, type JobProgress, type ProjectState } from "@/lib/types";

type Target = keyof Messages["export"]["targets"];

function ExportProgress({ progress }: { progress: JobProgress | undefined }) {
  const { t } = useI18n();
  const drawing = progress?.phase === "3d" && progress.total > 0;
  const share = drawing ? progress.done / progress.total : 0;
  const left = drawing && progress.done >= 5 ? ((Date.now() - progress.since) / progress.done) * (progress.total - progress.done) : null;
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-caption text-muted-foreground">
        <Spinner className="size-3.5" />
        {progress && progress.targets > 1 && <span>{format(t.export.fileOf, { n: progress.index + 1, total: progress.targets })}</span>}
        <span>{drawing ? format(t.export.drawing, { engine: t.export.finishes[progress.quality], done: progress.done, total: progress.total }) : t.export.running}</span>
        {left !== null && <span>{format(t.export.left, { minutes: Math.max(1, Math.ceil(left / 60000)) })}</span>}
      </span>
      {drawing && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${share * 100}%` }} />
        </div>
      )}
    </div>
  );
}

export function Export({ state, onChanged }: { state: ProjectState; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const { project, finish } = state;
  const busy = state.job?.status === "running";
  const exporting = busy && state.job?.kind === "export";
  const failed = state.job?.kind === "export" && state.job.status === "failed";
  const has3d = state.montage.timeline?.shots.some((shot) => shot.kind === "assembly-3d") ?? false;
  const [quality, setQuality] = useState<FinishChoice>("auto");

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
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 overflow-y-auto">
      {has3d && (
        <section className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 text-body-sm font-semibold">
            <Box className="size-4 text-primary" />
            {t.export.quality}
          </h2>
          <SegmentedControl<FinishChoice> value={quality} onValueChange={setQuality} disabled={busy}>
            {FINISHES.map((item) => (
              <SegmentedControlItem key={item} value={item}>
                {t.export.finishes[item]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <p className="w-full text-caption text-muted-foreground">{t.export.finishHints[quality]}</p>
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map(({ each, icon: Icon, title, hint }) => (
          <section key={title} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
            <Icon className="size-6 text-primary" />
            <h2 className="text-body font-semibold">{title}</h2>
            <p className="flex-1 text-body-sm text-muted-foreground">{hint}</p>
            <Button className="w-fit" disabled={busy} onClick={() => void start(each)}>
              {t.export.start}
            </Button>
          </section>
        ))}
      </div>
      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-body-sm font-semibold">{t.export.files}</h2>
        {exporting && <ExportProgress progress={state.job?.progress} />}
        {failed && <p className="text-caption whitespace-pre-wrap text-danger-text">{state.job?.error}</p>}
        {finish.exports.length === 0 && !exporting && <p className="text-caption text-muted-foreground">{t.export.empty}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          {finish.exports.map((file) => (
            <div key={file.target} className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <video src={file.url} muted playsInline preload="metadata" className="aspect-[9/16] w-full rounded-lg bg-black object-cover" />
              <span className="text-caption font-medium">{t.export.targets[file.target as Target] ?? file.target}</span>
              <span className="font-mono text-caption text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
              <a href={file.url} download={`${project.title}-${file.target}.mp4`} className="flex w-fit items-center gap-1.5 text-caption font-medium text-primary hover:underline">
                <Download className="size-3.5" />
                {t.export.download}
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
