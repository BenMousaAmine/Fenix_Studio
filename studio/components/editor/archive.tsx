"use client";

import { useState } from "react";
import { Cloud, CloudDownload, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ArchiveWeight, ProjectState } from "@/lib/types";

const megabytes = (bytes: number): number => Math.round(bytes / 1e6);

async function send(id: string, action: "archive" | "restore" | "cancel"): Promise<void> {
  const response = await fetch(`/api/projects/${id}/archive`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
  if (!response.ok) toast.error(((await response.json()) as { error: string }).error);
}

export function archiving(state: ProjectState): boolean {
  return state.job?.status === "running" && (state.job.kind === "archive" || state.job.kind === "restore");
}

export function ArchiveButton({ state, onChanged }: { state: ProjectState; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const { id } = state.project;
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState<ArchiveWeight | null>(null);

  const ask = async (): Promise<void> => {
    setWeight(null);
    setOpen(true);
    const response = await fetch(`/api/projects/${id}/archive`, { cache: "no-store" });
    if (response.ok) setWeight((await response.json()) as ArchiveWeight);
    else setOpen(false);
  };

  const start = async (): Promise<void> => {
    setOpen(false);
    await send(id, "archive");
    await onChanged();
  };

  return (
    <>
      <Button variant="ghost" size="sm" disabled={state.job?.status === "running" || state.scenario.running || state.scenario.voice.running} onClick={() => void ask()}>
        <Cloud />
        {t.archive.open}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeLabel={t.archive.cancel}>
          <DialogHeader>
            <DialogTitle>{t.archive.title}</DialogTitle>
            <DialogDescription>{weight ? format(t.archive.body, { sent: megabytes(weight.sent), freed: megabytes(weight.freed) }) : t.archive.weighing}</DialogDescription>
          </DialogHeader>
          <p className="text-body-sm font-medium">{t.archive.safe}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t.archive.cancel}
            </Button>
            <Button disabled={weight === null} onClick={() => void start()}>
              <CloudUpload />
              {t.archive.start}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Archived({ state, onChanged }: { state: ProjectState; onChanged: () => Promise<void> }) {
  const { t, locale } = useI18n();
  const { project, archive, job } = state;
  const busy = archiving(state);
  const progress = busy ? job?.progress : undefined;
  const share = progress && progress.total > 0 ? progress.done / progress.total : 0;
  const phase = progress && (progress.phase === "copy" || progress.phase === "upload" || progress.phase === "restore") ? t.archive.phases[progress.phase] : t.archive.starting;

  const act = async (action: "restore" | "cancel"): Promise<void> => {
    await send(project.id, action);
    await onChanged();
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 text-center">
      {state.thumb && <img src={`/api/projects/${project.id}/files/thumb.jpg`} alt="" className="aspect-[9/16] w-40 rounded-2xl object-cover shadow-md" />}
      {busy ? (
        <div className="flex w-full flex-col gap-3">
          <span className="flex items-center justify-center gap-2 text-body font-semibold">
            <Spinner className="size-4" />
            {phase}
          </span>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${share * 100}%` }} />
          </div>
          {progress && <span className="font-mono text-caption text-muted-foreground">{format(t.archive.amount, { done: megabytes(progress.done), total: megabytes(progress.total) })}</span>}
          <p className="text-body-sm text-muted-foreground">{progress?.phase === "upload" ? `${t.archive.queue} ${t.archive.wait}` : t.archive.wait}</p>
          {job?.kind === "archive" && (
            <Button variant="outline" size="sm" className="mx-auto" onClick={() => void act("cancel")}>
              {t.archive.cancel}
            </Button>
          )}
        </div>
      ) : archive ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="text-body font-semibold">{t.archive.archived}</h2>
            <p className="text-body-sm text-muted-foreground">
              {format(t.archive.since, { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(archive.at)), size: megabytes(archive.back) })}
            </p>
          </div>
          <Button onClick={() => void act("restore")}>
            <CloudDownload />
            {t.archive.restore}
          </Button>
        </>
      ) : null}
    </div>
  );
}
