"use client";

import { Check, Copy, Download, Image as ImageIcon, TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { ExportFile, FileCheck } from "@/lib/types";
import { cn } from "@/lib/utils";

type Target = keyof Messages["export"]["targets"];

function CheckLine({ check }: { check: FileCheck }) {
  const { t } = useI18n();
  return (
    <li className={cn("flex items-start gap-1.5 text-caption", check.ok ? "text-muted-foreground" : "font-medium text-danger-text")}>
      {check.ok ? <Check className="mt-0.5 size-3 shrink-0 text-success" /> : <TriangleAlert className="mt-0.5 size-3 shrink-0" />}
      <span>
        {t.export.checks[check.id]}: {check.value}
        {!check.ok && <> ({format(t.export.wanted, { target: check.target })})</>}
        {check.at.length > 0 && <>, {check.at.join(", ")} s</>}
      </span>
    </li>
  );
}

function Checks({ file }: { file: ExportFile }) {
  const { t } = useI18n();
  const passed = file.checks.filter((check) => check.ok).length;
  if (file.checks.length === 0) return null;
  return (
    <details open={file.refused} className="text-caption">
      <summary className="cursor-pointer rounded-sm py-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{format(t.export.passed, { done: passed, total: file.checks.length })}</summary>
      <ul className="flex flex-col gap-1 pt-1">
        {file.checks.map((check) => (
          <CheckLine key={check.id} check={check} />
        ))}
      </ul>
    </details>
  );
}

export function ExportedFile({ file, title, poster }: { file: ExportFile; title: string; poster: string | null }) {
  const { t } = useI18n();
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(file.post ?? "").then(
      () => toast.success(t.export.copied),
      () => toast.error(t.export.copyFailed),
    );
  };
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3">
      <video src={file.url} poster={file.cover ?? poster ?? undefined} controls playsInline preload="none" className={cn("aspect-[9/16] w-full rounded-xl bg-fenix-black object-cover ring-1", file.refused ? "ring-destructive" : "ring-white/15")} />
      <div className="flex min-w-0 flex-col gap-1.5 text-footnote">
        <span className="text-body-sm font-medium">{t.export.targets[file.target as Target] ?? file.target}</span>
        <span className="font-mono text-caption text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
        {file.refused && <p className="text-danger-text">{t.export.refused}</p>}
        {!file.refused && (
          <div className="flex flex-col items-start gap-1.5 pt-1">
            <a href={file.url} download={`${title}-${file.target}.mp4`} data-slot="button" data-variant="secondary" className={buttonVariants({ size: "xs", variant: "secondary" })}>
              <Download />
              {t.export.download}
            </a>
            {file.cover && (
              <a href={file.cover} download={`${title}-${file.target}.jpg`} data-slot="button" data-variant="ghost" className={buttonVariants({ size: "xs", variant: "ghost" })}>
                <ImageIcon />
                {t.export.cover}
              </a>
            )}
          </div>
        )}
        <Checks file={file} />
      </div>
      {file.post && (
        <div className="col-span-2 flex flex-col items-start gap-2 rounded-xl bg-foreground/8 p-3">
          <p className="text-footnote leading-relaxed wrap-anywhere whitespace-pre-wrap">{file.post}</p>
          <Button size="xs" variant="secondary" onClick={() => void copy()}>
            <Copy />
            {t.export.copy}
          </Button>
        </div>
      )}
    </div>
  );
}
