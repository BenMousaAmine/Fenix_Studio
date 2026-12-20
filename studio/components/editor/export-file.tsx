"use client";

import { Check, Copy, Download, Image as ImageIcon, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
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

export function ExportedFile({ file, title }: { file: ExportFile; title: string }) {
  const { t } = useI18n();
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(file.post ?? "").then(
      () => toast.success(t.export.copied),
      () => toast.error(t.export.copyFailed),
    );
  };
  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border p-3", file.refused ? "border-destructive" : "border-border")}>
      <video src={file.url} poster={file.cover ?? undefined} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-lg bg-black object-cover" />
      <span className="text-caption font-medium">{t.export.targets[file.target as Target] ?? file.target}</span>
      <span className="font-mono text-caption text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
      {file.refused && <p className="text-caption text-danger-text">{t.export.refused}</p>}
      <Checks file={file} />
      {!file.refused && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={file.url} download={`${title}-${file.target}.mp4`} className="flex w-fit items-center gap-1.5 text-caption font-medium text-primary hover:underline">
            <Download className="size-3.5" />
            {t.export.download}
          </a>
          {file.cover && (
            <a href={file.cover} download={`${title}-${file.target}.jpg`} className="flex w-fit items-center gap-1.5 text-caption font-medium text-primary hover:underline">
              <ImageIcon className="size-3.5" />
              {t.export.cover}
            </a>
          )}
        </div>
      )}
      {file.post && (
        <div className="flex flex-col items-start gap-1.5 rounded-lg bg-muted/50 p-2.5">
          <p className="text-caption whitespace-pre-wrap">{file.post}</p>
          <Button size="xs" variant="outline" onClick={() => void copy()}>
            <Copy />
            {t.export.copy}
          </Button>
        </div>
      )}
    </div>
  );
}
