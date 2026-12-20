"use client";

import { useEffect, useState } from "react";
import { CloudDownload, CloudUpload } from "lucide-react";
import { thumbAddress } from "@/components/studio/screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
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

export function ArchiveDialog({ id, open, onOpenChange, onChanged }: { id: string; open: boolean; onOpenChange: (open: boolean) => void; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const [weight, setWeight] = useState<ArchiveWeight | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setWeight(null);
    void fetch(`/api/projects/${id}/archive`, { cache: "no-store" }).then(async (response) => {
      if (!active) return;
      if (response.ok) setWeight((await response.json()) as ArchiveWeight);
      else onOpenChange(false);
    });
    return () => {
      active = false;
    };
  }, [id, open, onOpenChange]);

  const start = async (): Promise<void> => {
    onOpenChange(false);
    await send(id, "archive");
    await onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t.archive.cancel}>
        <DialogHeader>
          <DialogTitle>{t.archive.title}</DialogTitle>
          <DialogDescription>{weight ? format(t.archive.body, { sent: megabytes(weight.sent), freed: megabytes(weight.freed) }) : t.archive.weighing}</DialogDescription>
        </DialogHeader>
        <p className="text-body-sm font-medium">{t.archive.safe}</p>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.archive.cancel}
          </Button>
          <Button disabled={weight === null} onClick={() => void start()}>
            <CloudUpload />
            {t.archive.start}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
    <div className="grid flex-1 items-center gap-x-14 gap-y-8 px-5 py-6 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:px-14">
      <div className="order-last flex flex-col items-start gap-5 lg:order-none">
        {busy ? (
          <>
            <h2 className="flex items-center gap-3 text-title-lg">
              <Spinner className="size-5" />
              {phase}
            </h2>
            <Progress aria-label={phase} value={Math.round(share * 100)} />
            {progress && <span className="font-mono text-footnote text-foreground/75 tabular-nums">{format(t.archive.amount, { done: megabytes(progress.done), total: megabytes(progress.total) })}</span>}
            <p className="text-body text-foreground/85">{progress?.phase === "upload" ? `${t.archive.queue} ${t.archive.wait}` : t.archive.wait}</p>
            {job?.kind === "archive" && (
              <Button variant="secondary" onClick={() => void act("cancel")}>
                {t.archive.cancel}
              </Button>
            )}
          </>
        ) : archive ? (
          <>
            <h2 className="text-display-sm text-balance">{t.archive.archived}</h2>
            <p className="text-body-lg text-foreground/85">
              {format(t.archive.since, { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(archive.at)), size: megabytes(archive.back) })}
            </p>
            <Button size="lg" onClick={() => void act("restore")}>
              <CloudDownload />
              {t.archive.restore}
            </Button>
          </>
        ) : null}
      </div>
      {state.thumb && <img src={thumbAddress(project.id)} alt="" className="aspect-[9/16] h-[min(36rem,60dvh)] rounded-[1.75rem] object-cover shadow-2xl ring-1 ring-white/15" />}
    </div>
  );
}
