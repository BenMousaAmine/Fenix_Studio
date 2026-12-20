"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { FilmGuide } from "@/components/film-guide";
import { useRoomLight } from "@/components/studio/light";
import { EmptyStrip } from "@/components/studio/strip";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import { DURATIONS, SPOKEN, type ProjectKind, type Spoken } from "@/lib/types";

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
  useRoomLight(null, true);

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

  const blocked = !title.trim() || (generated ? !brief.trim() : !uploaded);

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-8 [scrollbar-width:thin] lg:px-14">
        <form onSubmit={submit} className="m-auto flex w-full max-w-4xl flex-col gap-7">
          <h1 className="sr-only">{t.newVideo.title}</h1>
          <div className="flex flex-col gap-2.5">
            <SegmentedControl<ProjectKind> aria-label={t.newVideo.title} value={kind} onValueChange={setKind} material="liquid">
              <SegmentedControlItem value="footage">{t.newVideo.footage}</SegmentedControlItem>
              <SegmentedControlItem value="3d">{t.newVideo.generated}</SegmentedControlItem>
            </SegmentedControl>
            <p className="text-footnote text-foreground/75">{generated ? t.newVideo.generatedHint : t.newVideo.footageHint}</p>
          </div>
          <label className="flex flex-col gap-3">
            <span className="text-body-lg text-foreground/75">{generated ? t.newVideo.idea : t.newVideo.brief}</span>
            <textarea
              id="brief"
              rows={2}
              value={brief}
              required={generated}
              placeholder={generated ? t.newVideo.ideaPlaceholder : t.newVideo.briefPlaceholder}
              onChange={(event) => setBrief(event.target.value)}
              className="max-h-[34dvh] w-full resize-none bg-transparent text-[clamp(1.6rem,3vw,2.6rem)] leading-[1.12] font-semibold tracking-[-0.03em] caret-primary outline-none [field-sizing:content] placeholder:text-foreground/30"
            />
          </label>
          {!generated && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <FileUpload accept={["video/*", ".mov", ".mp4", ".m4v"]} multiple={false} maxFiles={1} upload={upload} label={t.newVideo.drop} dropLabel={t.newVideo.dropping} browse={null} hint={t.newVideo.hint} />
              <FilmGuide />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-x-6 gap-y-5 border-t border-foreground/12 pt-6">
            <Field className="min-w-56 flex-1">
              <FieldLabel htmlFor="title">{t.newVideo.videoTitle}</FieldLabel>
              <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required className="bg-background/40" />
            </Field>
            {generated && (
              <Field className="w-fit">
                <FieldLabel>{t.newVideo.duration}</FieldLabel>
                <SegmentedControl<number> aria-label={t.newVideo.duration} value={duration} onValueChange={setDuration} material="liquid">
                  {DURATIONS.map((seconds) => (
                    <SegmentedControlItem key={seconds} value={seconds}>
                      {format(t.newVideo.seconds, { n: seconds })}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>
            )}
            <Field className="w-fit">
              <FieldLabel>{generated ? t.newVideo.written : t.newVideo.spoken}</FieldLabel>
              <SegmentedControl<Spoken> aria-label={generated ? t.newVideo.written : t.newVideo.spoken} value={language} onValueChange={setLanguage} material="liquid">
                {SPOKEN.map((code) => (
                  <SegmentedControlItem key={code} value={code}>
                    {t.spokenLanguages[code]}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </Field>
            <Button type="submit" size="lg" disabled={blocked} loading={submitting} className="ml-auto">
              {t.newVideo.start}
              <ArrowRight />
            </Button>
          </div>
        </form>
      </div>
      <EmptyStrip duration={generated ? duration : 15} label={t.player.timeline} row={t.montage.tracks.shots} />
    </>
  );
}
