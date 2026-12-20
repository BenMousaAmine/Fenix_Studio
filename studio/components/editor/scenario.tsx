"use client";

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { Check, Clapperboard, ExternalLink, ImagePlus, Mic, Moon, Play, Music, PenLine, RotateCcw, SendHorizonal, Sparkles, Square, Sun, Volume2, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ProjectState, ScenarioBeat, ScenarioLook, ScenarioVoice, VoiceMode, VoiceSample } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Messages } from "./messages";
import { Voice } from "./voice";

const VOICES: readonly VoiceMode[] = ["none", "recorded", "generated"];
const HOUSE = { dark: "#0B1120", light: "#F4F5F7", accent: "#2EE6D6" } as const;

function span(beat: ScenarioBeat): string {
  const short = (value: number): string => String(Math.round(value * 10) / 10);
  return `${short(beat.from)}–${short(beat.to)} s`;
}

function Swatch({ label, value, house, disabled, onChange }: { label: string; value: string | null; house: string; disabled: boolean; onChange: (next: string | null) => void }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(value ?? house);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setShown(value ?? house), [value, house]);
  return (
    <div className="flex items-center gap-2.5">
      <input
        type="color"
        value={shown}
        disabled={disabled}
        aria-label={label}
        className="size-8 cursor-pointer rounded-lg border border-border bg-transparent p-0.5 disabled:cursor-not-allowed"
        onChange={(event) => {
          const next = event.target.value;
          setShown(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(next), 500);
        }}
      />
      <span className="flex flex-col">
        <span className="text-caption">{label}</span>
        <span className="font-mono text-caption text-muted-foreground">{value ?? t.scenario.house}</span>
      </span>
      {value && (
        <Button size="icon-sm" variant="ghost" className="ml-auto" disabled={disabled} aria-label={t.scenario.reset} onClick={() => onChange(null)}>
          <RotateCcw />
        </Button>
      )}
    </div>
  );
}

function Speakers({
  chosen,
  language,
  disabled,
  onChoose,
}: {
  chosen: string | null;
  language: ProjectState["project"]["language"];
  disabled: boolean;
  onChoose: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const [voices, setVoices] = useState<readonly VoiceSample[] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    void fetch("/api/voices")
      .then((response) => response.json() as Promise<VoiceSample[]>)
      .then(setVoices, () => setVoices([]));
    return () => audio.current?.pause();
  }, []);
  const play = (voice: VoiceSample): void => {
    audio.current?.pause();
    if (playing === voice.id) {
      setPlaying(null);
      return;
    }
    const next = new Audio(`/api/voices/${voice.samples[language]}`);
    audio.current = next;
    next.onended = () => setPlaying(null);
    setPlaying(voice.id);
    void next.play().catch(() => setPlaying(null));
  };
  if (voices?.length === 0) return <p className="text-caption text-muted-foreground">{t.voice.missing}</p>;
  return (
    <ul className="flex flex-col gap-0.5">
      {(voices ?? []).map((voice) => (
        <li key={voice.id} className={cn("flex items-center gap-1 rounded-lg pr-2 transition-colors", chosen === voice.id ? "bg-primary/15" : "hover:bg-muted/60")}>
          <Button size="icon-sm" variant="ghost" aria-label={`${t.voice.listen}: ${voice.name}`} onClick={() => play(voice)}>
            {playing === voice.id ? <Square /> : <Play />}
          </Button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={chosen === voice.id}
            className="flex flex-1 flex-col py-1 text-left disabled:opacity-60"
            onClick={() => onChoose(voice.id)}
          >
            <span className="text-caption font-medium">{voice.name}</span>
            <span className="text-caption text-muted-foreground">{voice.note[locale]}</span>
          </button>
          {chosen === voice.id && <Check className="size-3.5 text-primary" />}
        </li>
      ))}
    </ul>
  );
}

export function Scenario({ state, blocks, onChanged, onProduce }: { state: ProjectState; blocks: readonly CatalogItem[]; onChanged: () => Promise<void>; onProduce: () => void }) {
  const { t, locale } = useI18n();
  const { project, scenario, montage } = state;
  const { card, running } = scenario;
  const busy = state.job?.status === "running";
  const files = `/api/projects/${project.id}/files`;
  const byId = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<readonly string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [beat, setBeat] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Readonly<Record<number, string>>>({});
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [producing, setProducing] = useState(false);
  const [view, setView] = useState<"story" | "voice">("story");
  const picker = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const post = async (url: string, body: unknown): Promise<boolean> => {
    const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) {
      const problem = (await response.json().catch(() => null)) as { error?: string } | null;
      toast.error(problem?.error ?? String(response.status));
    }
    await onChanged();
    return response.ok;
  };

  const say = (message: string, attached: readonly string[] = []): Promise<boolean> =>
    post(`/api/projects/${project.id}/scenario`, { action: "say", message, images: attached, locale });

  const questions = card?.questions ?? [];
  const questionKey = JSON.stringify(questions);
  useEffect(() => setAnswers({}), [questionKey]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [scenario.events.length, running]);

  const fresh = scenario.events.length === 0 && !card && !running && !montage.timeline && montage.events.length === 0;
  useEffect(() => {
    if (!fresh || started.current) return;
    started.current = true;
    void say(t.scenario.start);
  });

  const send = async (): Promise<void> => {
    if (running || sending || uploading > 0) return;
    const moment = beat === null ? null : card?.beats[beat];
    const text = draft.trim();
    const parts = [
      ...questions.flatMap((question, i) => (answers[i] ? [`${question.ask} ${answers[i]}`] : [])),
      ...(text ? [moment ? `${format(t.scenario.moment, { n: (beat ?? 0) + 1, span: span(moment) })}: ${text}` : text] : []),
    ];
    if (parts.length === 0 && images.length > 0) parts.push(t.scenario.lookAtThese);
    if (parts.length === 0) return;
    setSending(true);
    const ok = await say(parts.join("\n"), images);
    setSending(false);
    if (!ok) return;
    setDraft("");
    setImages([]);
    setBeat(null);
    setAnswers({});
  };

  const attach = async (list: readonly File[]): Promise<void> => {
    for (const image of list.filter((item) => item.type.startsWith("image/")).slice(0, 8 - images.length)) {
      setUploading((count) => count + 1);
      const response = await fetch(`/api/projects/${project.id}/refs`, { method: "PUT", headers: { "x-file-name": encodeURIComponent(image.name || "image.png") }, body: image });
      const result = (await response.json().catch(() => null)) as { name?: string; error?: string } | null;
      setUploading((count) => count - 1);
      const name = result?.name;
      if (name) setImages((current) => [...current, name]);
      else toast.error(result?.error ?? t.scenario.imageFailed);
    }
  };

  const changeLook = (look: Partial<Omit<ScenarioLook, "mood">>): void => void post(`/api/projects/${project.id}/scenario`, { action: "look", look });

  const voiced = project.kind === "3d" && card !== null && card.voice.mode !== "none";
  const changeVoice = async (patch: Partial<Omit<ScenarioVoice, "style">>): Promise<void> => {
    if (!(await post(`/api/projects/${project.id}/scenario`, { action: "voice", voice: patch }))) return;
    if (!patch.mode) return;
    setView(patch.mode === "none" ? "story" : "voice");
    if (patch.mode !== "none" && card && card.beats.every((item) => !item.say.trim())) await say(t.scenario.writeLines);
  };
  const voiceReady = !voiced || (card.voice.mode === "recorded" ? scenario.voice.ready : card.voice.speaker !== null && scenario.voice.lines.length > 0);

  const confirm = async (): Promise<void> => {
    setProducing(true);
    const ok = await post(`/api/projects/${project.id}/scenario`, { action: "confirm", message: montage.timeline ? t.scenario.update : t.scenario.produce, locale });
    setProducing(false);
    if (ok) onProduce();
  };

  const skip = async (): Promise<void> => {
    if (await post(`/api/projects/${project.id}/agent`, { message: project.kind === "3d" ? t.montage.autopilot3d : t.montage.autopilot, locale })) onProduce();
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const pasted = [...event.clipboardData.files];
    if (pasted.length === 0) return;
    event.preventDefault();
    void attach(pasted);
  };
  const onDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
    void attach([...event.dataTransfer.files]);
  };

  const answered = Object.keys(answers).length;
  const total = card ? Math.max(card.duration, ...card.beats.map((item) => item.to), 0.1) : 0.1;
  const settled = scenario.confirmed && !scenario.changed;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(300px,400px)_minmax(0,1fr)_minmax(240px,300px)] gap-3">
      <section
        className={cn("relative flex min-h-0 flex-col rounded-2xl border bg-card", dragging ? "border-primary" : "border-border")}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-body-sm font-semibold">
          <PenLine className="size-4 text-primary" />
          {t.scenario.chat}
        </h2>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-3 py-3">
          {scenario.events.length === 0 && !running && !fresh && (
            <div className="flex flex-col items-start gap-3 rounded-xl bg-muted/50 p-4">
              <p className="text-body-sm">{t.scenario.hint}</p>
              <Button size="sm" onClick={() => void say(t.scenario.start)}>
                <Sparkles />
                {t.scenario.propose}
              </Button>
            </div>
          )}
          <Messages events={scenario.events} running={running} images={`${files}/refs`} working={t.scenario.thinking} />
          {!running && questions.length > 0 && (
            <div className="mt-1 flex flex-col gap-3 rounded-xl border border-border p-3">
              {questions.map((question, i) => (
                <div key={question.ask} className="flex flex-col gap-1.5">
                  <span className="text-body-sm font-medium">{question.ask}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {question.options.map((option) => (
                      <Button
                        key={option}
                        size="xs"
                        variant={answers[i] === option ? "primary" : "outline"}
                        className="h-auto min-h-7 py-1 text-left whitespace-normal"
                        onClick={() =>
                          setAnswers((current) => {
                            if (current[i] !== option) return { ...current, [i]: option };
                            return Object.fromEntries(Object.entries(current).filter(([key]) => Number(key) !== i));
                          })
                        }
                      >
                        {option}
                      </Button>
                    ))}
                  </span>
                </div>
              ))}
              {answered > 0 && (
                <Button size="sm" className="w-fit" onClick={() => void send()} loading={sending}>
                  {t.scenario.answer}
                </Button>
              )}
            </div>
          )}
          <div ref={end} />
        </div>
        <div className="flex flex-col gap-2 border-t border-border p-3">
          {(beat !== null || images.length > 0 || uploading > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {beat !== null && card?.beats[beat] && (
                <span className="flex items-center gap-1.5 rounded-full bg-primary/15 py-1 pr-1.5 pl-2.5 text-caption font-medium">
                  {format(t.scenario.moment, { n: beat + 1, span: span(card.beats[beat]) })}
                  <button type="button" aria-label={t.scenario.remove} onClick={() => setBeat(null)}>
                    <X className="size-3.5" />
                  </button>
                </span>
              )}
              {images.map((name) => (
                <span key={name} className="relative">
                  <img src={`${files}/refs/${name}`} alt="" className="size-12 rounded-lg object-cover" />
                  <button
                    type="button"
                    aria-label={t.scenario.remove}
                    className="absolute -top-1.5 -right-1.5 rounded-full border border-border bg-background p-0.5"
                    onClick={() => setImages((current) => current.filter((item) => item !== name))}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              {uploading > 0 && <Spinner className="size-4" />}
            </div>
          )}
          <div className="flex items-end gap-2">
            <Button size="icon" variant="ghost" onClick={() => picker.current?.click()} aria-label={t.scenario.attach} title={t.scenario.attach}>
              <ImagePlus />
            </Button>
            <input
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(event) => {
                void attach([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
            <Textarea
              rows={2}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKey}
              onPaste={onPaste}
              placeholder={t.scenario.placeholder}
              className="min-h-0 resize-none"
            />
            <Button
              size="icon"
              onClick={() => void send()}
              disabled={running || uploading > 0 || (!draft.trim() && images.length === 0 && answered === 0)}
              loading={sending}
              aria-label={t.montage.send}
            >
              <SendHorizonal />
            </Button>
          </div>
        </div>
      </section>

      <section className="flex min-h-0 flex-col gap-5 overflow-y-auto rounded-2xl border border-border bg-card p-6">
        {card ? (
          <>
            <header className="flex max-w-2xl flex-col gap-1.5">
              {voiced && (
                <SegmentedControl<"story" | "voice"> value={view} onValueChange={setView} size="sm" className="mb-2">
                  <SegmentedControlItem value="story">{t.scenario.story}</SegmentedControlItem>
                  <SegmentedControlItem value="voice">{t.scenario.voice}</SegmentedControlItem>
                </SegmentedControl>
              )}
              <h2 className="text-title-sm font-semibold text-balance">{card.title}</h2>
              {view === "story" && <p className="text-body-sm text-muted-foreground">{card.pitch}</p>}
            </header>
            {voiced && view === "voice" ? (
              <Voice id={project.id} card={card} voice={scenario.voice} locked={running} onChanged={onChanged} />
            ) : (
              <>
                <div className="flex h-2 shrink-0 gap-0.5">
                  {card.beats.map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={format(t.scenario.moment, { n: i + 1, span: span(item) })}
                      onClick={() => setBeat(i)}
                      className={cn("rounded-full transition-colors", beat === i ? "bg-primary" : "bg-muted hover:bg-foreground/30")}
                      style={{ width: `${((item.to - item.from) / total) * 100}%` }}
                    />
                  ))}
                </div>
                <ol className="flex flex-col gap-1">
                  {card.beats.map((item, i) => {
                    const block = byId.get(item.scene);
                    const poster = block?.preview.poster ?? (item.scene === "speaker" && state.thumb ? `${files}/thumb.jpg` : null);
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          aria-pressed={beat === i}
                          onClick={() => setBeat((current) => (current === i ? null : i))}
                          className={cn("flex w-full gap-4 rounded-xl p-3 text-left transition-colors", beat === i ? "bg-primary/10" : "hover:bg-muted/50")}
                        >
                          <span className="relative h-24 w-[54px] shrink-0 overflow-hidden rounded-lg bg-black">
                            {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}
                          </span>
                          <span className="flex min-w-0 flex-col gap-1">
                            <span className="font-mono text-caption text-muted-foreground tabular-nums">{span(item)}</span>
                            <span className="text-body-sm">{item.see}</span>
                            {item.say && (
                              <span className="flex items-start gap-1.5 text-body-sm text-primary">
                                <Mic className="mt-0.5 size-3.5 shrink-0" />
                                {item.say}
                              </span>
                            )}
                            {item.words && <span className="text-body-sm font-semibold">“{item.words}”</span>}
                            <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-muted-foreground">
                              {item.effect && (
                                <span className="flex items-center gap-1.5">
                                  <Sparkles className="size-3.5 shrink-0" />
                                  {item.effect}
                                </span>
                              )}
                              {item.sound && (
                                <span className="flex items-center gap-1.5">
                                  <Volume2 className="size-3.5 shrink-0" />
                                  {item.sound}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </>
        ) : (
          <div className="m-auto flex max-w-xs flex-col items-center gap-3 text-center">
            {running ? <Spinner className="size-7" /> : <Clapperboard className="size-8 text-muted-foreground" />}
            <p className="text-body-sm font-medium">{running || fresh ? t.scenario.thinking : t.scenario.empty}</p>
            <p className="text-caption text-muted-foreground">{t.scenario.emptyHint}</p>
          </div>
        )}
      </section>

      <section className="flex min-h-0 flex-col rounded-2xl border border-border bg-card">
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          {card && (
            <>
              <div className="flex flex-col gap-3">
                <h3 className="text-body-sm font-semibold">{t.scenario.look}</h3>
                <SegmentedControl<"dark" | "light"> value={card.look.mode} onValueChange={(mode) => changeLook({ mode, background: null })} size="sm" disabled={running}>
                  <SegmentedControlItem value="dark">
                    <Moon className="size-3.5" />
                    {t.scenario.dark}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="light">
                    <Sun className="size-3.5" />
                    {t.scenario.light}
                  </SegmentedControlItem>
                </SegmentedControl>
                <Swatch
                  label={t.scenario.background}
                  value={card.look.background}
                  house={HOUSE[card.look.mode]}
                  disabled={running}
                  onChange={(background) => changeLook({ background })}
                />
                <Swatch label={t.scenario.accent} value={card.look.accent} house={HOUSE.accent} disabled={running} onChange={(accent) => changeLook({ accent })} />
                {card.look.mood && <p className="text-caption text-muted-foreground">{card.look.mood}</p>}
              </div>
              {project.kind === "3d" && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-body-sm font-semibold">{t.scenario.voice}</h3>
                  <SegmentedControl<VoiceMode>
                    value={card.voice.mode}
                    onValueChange={(mode) => void changeVoice({ mode })}
                    size="sm"
                    disabled={running || scenario.voice.running}
                    className="w-full"
                  >
                    {VOICES.map((mode) => (
                      <SegmentedControlItem key={mode} value={mode}>
                        {t.voice.modes[mode]}
                      </SegmentedControlItem>
                    ))}
                  </SegmentedControl>
                  <p className="text-caption text-muted-foreground">{t.voice.hints[card.voice.mode]}</p>
                  {card.voice.mode === "generated" && (
                    <Speakers
                      chosen={card.voice.speaker}
                      language={project.language}
                      disabled={running || scenario.voice.running}
                      onChoose={(speaker) => void changeVoice({ speaker })}
                    />
                  )}
                </div>
              )}
              {card.music && (
                <div className="flex gap-2 text-caption">
                  <Music className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  {card.music}
                </div>
              )}
              {scenario.refs.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-body-sm font-semibold">{t.scenario.refs}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {scenario.refs.map((name) => (
                      <img key={name} src={`${files}/refs/${name}`} alt="" className="size-14 rounded-lg object-cover" />
                    ))}
                  </div>
                </div>
              )}
              {card.alternatives.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-body-sm font-semibold">{t.scenario.alternatives}</h3>
                  {card.alternatives.map((item) => (
                    <div key={item.title} className="flex flex-col items-start gap-1">
                      <span className="text-caption font-medium">{item.title}</span>
                      <span className="text-caption text-muted-foreground">{item.idea}</span>
                      <Button size="xs" variant="outline" disabled={running} onClick={() => void say(format(t.scenario.takeRoad, { title: item.title }))}>
                        {t.scenario.take}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {card.sources.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-body-sm font-semibold">{t.scenario.sources}</h3>
                  {card.sources.map((source) => (
                    <a
                      key={source.url}
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-start gap-1.5 text-caption text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="mt-0.5 size-3 shrink-0" />
                      {source.title}
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        <div className="flex flex-col gap-2 border-t border-border p-4">
          <Button
            onClick={() => void confirm()}
            disabled={!card || card.beats.length === 0 || running || busy || settled || !voiceReady || scenario.voice.running}
            loading={producing}
            className="w-full"
          >
            {settled ? <Check /> : <Clapperboard />}
            {settled ? t.scenario.confirmed : montage.timeline ? t.scenario.confirmUpdate : t.scenario.confirm}
          </Button>
          {card && !voiceReady && <p className="text-center text-caption text-muted-foreground">{card.voice.mode === "recorded" ? t.voice.needRecording : t.voice.needSpeaker}</p>}
          {!montage.timeline && !scenario.confirmed && (
            <Button variant="ghost" size="sm" onClick={() => void skip()} disabled={running || busy} className="w-full">
              <Wand2 />
              {t.scenario.skip}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
