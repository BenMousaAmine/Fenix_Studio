"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Check, Mic, PencilLine, Play, RotateCcw, Square, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ScenarioCard, VoiceState } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_SECONDS = 60;

function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}

export function Voice({ id, card, voice, locked, onChanged }: { id: string; card: ScenarioCard; voice: VoiceState; locked: boolean; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const url = `/api/projects/${id}/voice`;
  const recorded = card.voice.mode === "recorded";
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      voice.lines.findIndex((line) => line.take === null),
    ),
  );
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [editing, setEditing] = useState<{ readonly beat: number; readonly text: string } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const context = useRef<AudioContext | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const line = voice.lines[Math.min(active, voice.lines.length - 1)];
  const done = voice.lines.filter((item) => item.take !== null).length;

  const report = useCallback(
    async (response: Response): Promise<boolean> => {
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as { error?: string } | null;
        toast.error(problem?.error === "silent" ? t.voice.silent : (problem?.error ?? String(response.status)));
      }
      await onChanged();
      return response.ok;
    },
    [onChanged, t],
  );

  const post = async (body: unknown): Promise<boolean> => report(await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((track) => track.stop());
      void context.current?.close();
      player.current?.pause();
    },
    [],
  );

  const play = (source: string): void => {
    player.current?.pause();
    if (playing === source) {
      setPlaying(null);
      return;
    }
    const audio = new Audio(source);
    player.current = audio;
    audio.onended = () => setPlaying(null);
    setPlaying(source);
    void audio.play().catch(() => setPlaying(null));
  };

  const start = useCallback(async (): Promise<void> => {
    if (!line || recording || saving || locked) return;
    player.current?.pause();
    setPlaying(null);
    try {
      stream.current ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
    } catch {
      toast.error(t.voice.noMicrophone);
      return;
    }
    const pieces: Blob[] = [];
    const tape = new MediaRecorder(stream.current);
    const beat = line.beat;
    const index = voice.lines.indexOf(line);
    tape.ondataavailable = (event) => {
      if (event.data.size > 0) pieces.push(event.data);
    };
    tape.onstop = () => {
      setRecording(false);
      setSaving(true);
      void fetch(`${url}?beat=${beat}`, { method: "PUT", body: new Blob(pieces, { type: tape.mimeType }) })
        .then(report)
        .then((ok) => {
          setSaving(false);
          const next = voice.lines.findIndex((item, i) => i > index && item.take === null);
          if (ok && next >= 0) setActive(next);
        });
    };
    recorder.current = tape;
    tape.start();
    setElapsed(0);
    setRecording(true);
  }, [line, recording, saving, locked, voice.lines, url, report, t]);

  const stop = useCallback((): void => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(() => {
    if (!recording || !stream.current) return;
    context.current ??= new AudioContext();
    const source = context.current.createMediaStreamSource(stream.current);
    const analyser = context.current.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const began = performance.now();
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const loud = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
      setLevel(Math.min(1, Math.max(0, (20 * Math.log10(loud + 1e-6) + 55) / 45)));
      const seconds = (performance.now() - began) / 1000;
      setElapsed(seconds);
      if (seconds > MAX_SECONDS) stop();
    }, 60);
    return () => {
      clearInterval(timer);
      source.disconnect();
      setLevel(0);
    };
  }, [recording, stop]);

  useEffect(() => {
    if (!recorded) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== "Space" || event.repeat || typing(event.target)) return;
      event.preventDefault();
      if (recording) stop();
      else void start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recorded, recording, start, stop]);

  const uploadWhole = async (file: File): Promise<void> => {
    setSaving(true);
    await report(await fetch(url, { method: "PUT", body: file }));
    setSaving(false);
  };

  if (voice.lines.length === 0) {
    return (
      <div className="m-auto flex max-w-xs flex-col items-center gap-3 text-center">
        <AudioLines className="size-8 text-muted-foreground" />
        <p className="text-body-sm font-medium">{t.voice.noLines}</p>
        <p className="text-footnote text-foreground/70">{t.voice.noLinesHint}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      {recorded ? (
        <div
          data-material="frosted-regular"
          className={cn("flex shrink-0 flex-col items-center gap-5 rounded-2xl px-6 py-8 text-center transition-shadow", recording && "shadow-[0_0_0_2px_var(--fenix-red-9)]")}
        >
          {voice.whole ? (
            <>
              <p className="text-body font-semibold">{t.voice.wholeReady}</p>
              <p className="max-w-md text-footnote text-foreground/70">{t.voice.wholeHint}</p>
              <span className="flex gap-2">
                <Button variant="outline" onClick={() => voice.whole && play(voice.whole.url)}>
                  {playing === voice.whole.url ? <Square /> : <Play />}
                  {format(t.voice.seconds, { n: voice.whole.seconds.toFixed(1) })}
                </Button>
                <Button variant="ghost" onClick={() => void post({ action: "dropWhole" })}>
                  <Trash2 />
                  {t.voice.dropWhole}
                </Button>
              </span>
            </>
          ) : (
            line && (
              <>
                <p className="max-w-2xl text-[clamp(1.5rem,2.4vw,2.25rem)] leading-[1.15] font-semibold tracking-[-0.02em] text-balance">{line.text}</p>
                <div className="flex items-center gap-4">
                  <Button size="lg" variant={recording ? "destructive" : "primary"} onClick={() => (recording ? stop() : void start())} loading={saving} disabled={locked}>
                    {recording ? <Square /> : <Mic />}
                    {recording ? t.voice.stop : line.take ? t.voice.again : t.voice.record}
                  </Button>
                  {recording ? (
                    <span className="flex items-center gap-3">
                      <span className="h-2 w-32 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-fenix-red-9 transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
                      </span>
                      <span className="font-mono text-caption tabular-nums">{elapsed.toFixed(1)} s</span>
                    </span>
                  ) : (
                    line.take && (
                      <Button size="lg" variant="outline" onClick={() => line.take && play(line.take.url)}>
                        {playing === line.take.url ? <Square /> : <Play />}
                        {t.voice.listen}
                      </Button>
                    )
                  )}
                </div>
                <p className="text-footnote text-foreground/70">{t.voice.space}</p>
              </>
            )
          )}
        </div>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Button onClick={() => void post({ action: "speak" })} disabled={locked || voice.running || !card.voice.speaker || voice.ready}>
            <AudioLines />
            {voice.ready ? t.voice.allReady : t.voice.generate}
          </Button>
          {voice.running && (
            <span className="flex items-center gap-2 text-footnote text-foreground/70">
              <Spinner className="size-3.5" />
              {voice.progress && voice.progress.total > 0 ? format(t.voice.speaking, { done: voice.progress.done, total: voice.progress.total }) : t.voice.warming}
            </span>
          )}
          {!card.voice.speaker && <span className="text-footnote text-foreground/70">{t.voice.chooseFirst}</span>}
        </div>
      )}
      {voice.error && !voice.running && <p className="text-caption text-danger-text">{voice.error}</p>}

      <ol className="flex flex-col gap-1">
        {voice.lines.map((item, i) => {
          const open = editing?.beat === item.beat;
          return (
            <li
              key={item.beat}
              className={cn("flex items-start gap-3 rounded-xl p-3 transition-colors", recorded && !voice.whole && i === active ? "bg-foreground/12" : "hover:bg-foreground/6")}
            >
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-foreground/12 font-mono text-caption">
                {item.take || voice.whole ? <Check className="size-3.5 text-success-text" /> : i + 1}
              </span>
              {open ? (
                <form
                  className="flex flex-1 flex-col items-start gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void post({ action: "line", beat: item.beat, say: editing.text }).then((ok) => ok && setEditing(null));
                  }}
                >
                  <Textarea rows={2} autoFocus className="bg-background/40" value={editing.text} onChange={(event) => setEditing({ beat: item.beat, text: event.target.value })} />
                  <span className="flex gap-2">
                    <Button size="xs" type="submit">
                      {t.voice.save}
                    </Button>
                    <Button size="xs" type="button" variant="ghost" onClick={() => setEditing(null)}>
                      {t.voice.cancel}
                    </Button>
                  </span>
                </form>
              ) : (
                <button type="button" className="flex-1 rounded-sm text-left text-body leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setActive(i)} disabled={recording}>
                  {item.text}
                </button>
              )}
              {!open && (
                <span className="flex shrink-0 items-center">
                  {item.take && (
                    <>
                      <span className="mr-1 font-mono text-footnote text-foreground/70 tabular-nums">{item.take.seconds.toFixed(1)} s</span>
                      <Button size="icon-sm" variant="ghost" aria-label={t.voice.listen} onClick={() => item.take && play(item.take.url)}>
                        {playing === item.take.url ? <Square /> : <Play />}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t.voice.again}
                        disabled={locked || recording || voice.running}
                        onClick={() => (recorded ? setActive(i) : void post({ action: "redo", beat: item.beat }))}
                      >
                        <RotateCcw />
                      </Button>
                    </>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t.voice.edit}
                    disabled={locked || recording || voice.running}
                    onClick={() => setEditing({ beat: item.beat, text: item.text })}
                  >
                    <PencilLine />
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {recorded && !voice.whole && (
        <div className="flex flex-wrap items-center gap-3 text-footnote text-foreground/70">
          <span>{format(t.voice.count, { done, total: voice.lines.length })}</span>
          <Button size="xs" variant="ghost" className="ml-auto" onClick={() => picker.current?.click()} disabled={saving || recording}>
            <Upload />
            {t.voice.upload}
          </Button>
          <input
            ref={picker}
            type="file"
            accept="audio/*,.m4a,.mp3,.wav"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadWhole(file);
              event.target.value = "";
            }}
          />
        </div>
      )}
    </div>
  );
}
