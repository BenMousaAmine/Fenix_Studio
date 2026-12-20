"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Box, Clapperboard } from "lucide-react";
import { FilmGuide } from "@/components/film-guide";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import { DURATIONS, SPOKEN, type ProjectKind, type Spoken } from "@/lib/types";
import { cn } from "@/lib/utils";

function send(url: string, file: File, onProgress: (progress: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(request.responseText || String(request.status))));
    request.onerror = () => reject(new Error("network error"));
    request.send(file);
  });
}

export function NewProjectForm() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [kind, setKind] = useState<ProjectKind>("footage");
  const [duration, setDuration] = useState<number>(15);
  const [id, setId] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [language, setLanguage] = useState<Spoken>(SPOKEN.some((code) => code === locale) ? (locale as Spoken) : "it");
  const [submitting, setSubmitting] = useState(false);

  const generated = kind === "3d";

  const upload = async (file: File, onProgress: (progress: number) => void): Promise<void> => {
    setUploaded(false);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fileName: file.name }),
      });
      if (!response.ok) throw new Error(await response.text());
      const created = (await response.json()) as { id: string };
      setId(created.id);
      setTitle((current) => current || file.name.replace(/\.[^.]+$/, ""));
      await send(`/api/projects/${created.id}/upload`, file, onProgress);
      setUploaded(true);
    } catch (error) {
      toast.error(t.newVideo.uploadFailed);
      throw error;
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (generated) {
      setSubmitting(true);
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "3d", title, brief, language, duration }),
      });
      if (!response.ok) {
        setSubmitting(false);
        toast.error(await response.text());
        return;
      }
      router.push(`/projects/${((await response.json()) as { id: string }).id}`);
      return;
    }
    if (!id || !uploaded) {
      toast.error(t.newVideo.uploadFirst);
      return;
    }
    setSubmitting(true);
    const response = await fetch(`/api/projects/${id}/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, brief, language }),
    });
    if (!response.ok) {
      setSubmitting(false);
      toast.error(await response.text());
      return;
    }
    router.push(`/projects/${id}`);
  };

  const choices = [
    { value: "footage", icon: Clapperboard, title: t.newVideo.footage, hint: t.newVideo.footageHint },
    { value: "3d", icon: Box, title: t.newVideo.generated, hint: t.newVideo.generatedHint },
  ] as const;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div role="radiogroup" aria-label={t.newVideo.title} className="grid gap-3 sm:grid-cols-2">
        {choices.map(({ value, icon: Icon, title: name, hint }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "flex items-start gap-3 rounded-2xl border bg-card p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
              kind === value ? "border-primary" : "border-border hover:border-foreground/25",
            )}
          >
            <Icon className={cn("mt-0.5 size-5 shrink-0", kind === value ? "text-primary" : "text-muted-foreground")} />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-sm font-semibold">{name}</span>
              <span className="text-caption text-muted-foreground">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      {!generated && <FileUpload accept={["video/*", ".mov", ".mp4", ".m4v"]} multiple={false} maxFiles={1} upload={upload} label={t.newVideo.drop} dropLabel={t.newVideo.dropping} browse={null} hint={t.newVideo.hint} />}
      {!generated && <FilmGuide />}
      <Field>
        <FieldLabel htmlFor="title">{t.newVideo.videoTitle}</FieldLabel>
        <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required />
      </Field>
      <Field>
        <FieldLabel htmlFor="brief">{generated ? t.newVideo.idea : t.newVideo.brief}</FieldLabel>
        <Textarea id="brief" rows={4} value={brief} placeholder={generated ? t.newVideo.ideaPlaceholder : t.newVideo.briefPlaceholder} onChange={(event) => setBrief(event.target.value)} required={generated} />
      </Field>
      {generated && (
        <Field>
          <FieldLabel>{t.newVideo.duration}</FieldLabel>
          <SegmentedControl<number> value={duration} onValueChange={setDuration} material="liquid" className="w-fit">
            {DURATIONS.map((seconds) => (
              <SegmentedControlItem key={seconds} value={seconds}>
                {format(t.newVideo.seconds, { n: seconds })}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
      )}
      <Field>
        <FieldLabel>{generated ? t.newVideo.written : t.newVideo.spoken}</FieldLabel>
        <SegmentedControl<Spoken> value={language} onValueChange={setLanguage} material="liquid" className="w-fit">
          {SPOKEN.map((code) => (
            <SegmentedControlItem key={code} value={code}>
              {t.spokenLanguages[code]}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </Field>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={!title.trim() || (generated ? !brief.trim() : !uploaded)} loading={submitting}>
          {t.newVideo.start}
          <ArrowRight />
        </Button>
      </div>
    </form>
  );
}
