"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRoomLight } from "@/components/studio/light";
import { Heading, Panel, Stage } from "@/components/studio/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import type { StyleState } from "@/lib/style-types";

function send(url: string, file: File, locale: string, onProgress: (progress: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    request.setRequestHeader("x-locale", locale);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(request.responseText)));
    request.onerror = () => reject(new Error("network error"));
    request.send(file);
  });
}

const TONES = { ready: "success", failed: "danger", draft: "info", studying: "info", analyzing: "info" } as const;

function Poster({ style }: { style: StyleState }) {
  const { t } = useI18n();
  const { metrics } = style;
  return (
    <Link
      href={`/styles/${style.id}`}
      className="group flex min-h-72 flex-col overflow-hidden rounded-[1.75rem] ring-1 ring-white/15 outline-none transition-shadow duration-300 hover:ring-2 hover:ring-primary focus-visible:ring-3 focus-visible:ring-ring"
    >
      <span className="relative min-h-44 w-full flex-1 overflow-hidden bg-fenix-black">
        {style.sheet && <img src={`/api/styles/${style.id}/files/sheet.jpg`} alt="" className="absolute inset-0 size-full object-cover object-top" />}
        <span className="absolute top-3 left-3">
          <Badge variant={TONES[style.status]} dot>
            {t.styles.status[style.status]}
          </Badge>
        </span>
      </span>
      <span className="flex h-2.5 w-full">
        {(metrics?.palette ?? []).map((color) => (
          <span key={color.hex} className="h-full" style={{ background: color.hex, flexGrow: color.share }} />
        ))}
      </span>
      <span className="flex w-full items-end justify-between gap-6 bg-card px-5 py-4">
        <span className="min-w-0 truncate text-title">{style.card?.name || style.title}</span>
        {metrics && (
          <span className="shrink-0 text-right">
            <span className="block font-mono text-title-sm tabular-nums">{metrics.shot.average.toFixed(2)} s</span>
            <span className="text-footnote text-muted-foreground">{t.styles.average}</span>
          </span>
        )}
      </span>
    </Link>
  );
}

export function StylesHome({ styles, taste }: { styles: readonly StyleState[]; taste: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [text, setText] = useState(taste);
  const [saving, setSaving] = useState(false);

  const upload = async (file: File, onProgress: (progress: number) => void): Promise<void> => {
    const response = await fetch("/api/styles", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fileName: file.name }) });
    if (!response.ok) throw new Error(await response.text());
    const { id } = (await response.json()) as { id: string };
    await send(`/api/styles/${id}/upload`, file, locale, onProgress);
    router.push(`/styles/${id}`);
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    const response = await fetch("/api/taste", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    setSaving(false);
    if (response.ok) toast.success(t.styles.saved);
    else toast.error(await response.text());
  };

  useRoomLight(null, true);

  return (
    <Stage
      right={
        <Panel label={t.styles.taste} side="right" className="flex flex-col gap-3">
          <Heading>{t.styles.taste}</Heading>
          <p className="text-footnote leading-relaxed text-muted-foreground">{t.styles.tasteHint}</p>
          <Textarea rows={12} value={text} onChange={(event) => setText(event.target.value)} aria-label={t.styles.taste} className="min-h-48 flex-1 resize-none bg-background/40 text-footnote leading-relaxed" />
          <Button size="sm" className="w-fit" onClick={() => void save()} loading={saving}>
            {t.styles.save}
          </Button>
        </Panel>
      }
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto px-2 pt-1 pb-3 [scrollbar-width:none]">
        <div className="flex flex-col gap-1">
          <h1 className="text-title">{t.styles.title}</h1>
          <p className="max-w-3xl text-footnote leading-relaxed text-foreground/75">{t.styles.subtitle}</p>
        </div>
        {styles.length === 0 && <p className="text-body text-foreground/80">{t.styles.empty}</p>}
        <ul className="grid flex-1 auto-rows-[minmax(18rem,1fr)] gap-3 sm:grid-cols-2">
          {styles.map((style) => (
            <li key={style.id} className="grid">
              <Poster style={style} />
            </li>
          ))}
        </ul>
        <FileUpload accept={["video/*", ".mov", ".mp4"]} multiple={false} maxFiles={1} upload={upload} label={t.styles.upload} dropLabel={t.newVideo.dropping} browse={null} hint={t.styles.uploadHint} />
      </div>
    </Stage>
  );
}
