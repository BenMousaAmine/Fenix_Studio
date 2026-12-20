"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Palette } from "lucide-react";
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

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <FileUpload accept={["video/*", ".mov", ".mp4"]} multiple={false} maxFiles={1} upload={upload} label={t.styles.upload} dropLabel={t.newVideo.dropping} browse={null} hint={t.styles.uploadHint} />
        {styles.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">{t.styles.empty}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {styles.map((style) => (
              <li key={style.id}>
                <Link href={`/styles/${style.id}`} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-md">
                  <div className="relative h-36 overflow-hidden bg-black">
                    {style.sheet && <img src={`/api/styles/${style.id}/files/sheet.jpg`} alt="" className="absolute inset-0 size-full object-cover object-top" />}
                    <div className="absolute top-2 left-2">
                      <Badge appearance="glass" variant={style.status === "ready" ? "success" : style.status === "failed" ? "danger" : "info"} dot>
                        {t.styles.status[style.status]}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 p-3">
                    <span className="truncate text-body-sm font-medium">{style.card?.name || style.title}</span>
                    <div className="flex items-center gap-1">
                      {(style.metrics?.palette ?? []).slice(0, 6).map((color) => (
                        <i key={color.hex} className="size-4 rounded-full border border-white/20" style={{ background: color.hex }} />
                      ))}
                      {style.metrics && <span className="ml-auto font-mono text-caption text-muted-foreground">{style.metrics.shot.average.toFixed(2)} s</span>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="flex h-fit flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 text-body-sm font-semibold">
          <Palette className="size-4 text-primary" />
          {t.styles.taste}
        </h2>
        <p className="text-caption text-muted-foreground">{t.styles.tasteHint}</p>
        <Textarea rows={10} value={text} onChange={(event) => setText(event.target.value)} className="font-mono text-caption" />
        <Button size="sm" className="w-fit" onClick={() => void save()} loading={saving}>
          {t.styles.save}
        </Button>
      </aside>
    </div>
  );
}
