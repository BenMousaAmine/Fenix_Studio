"use client";

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { ArrowUp, Check, Clapperboard, ExternalLink, ImagePlus, Mic, Play, Sparkles, Square, Volume2, Wand2, X } from "lucide-react";
import { WritingLoader } from "@/components/loaders/writing-loader";
import { ClipsRow } from "@/components/studio/clips";
import { Heading, Panel, Stage, Subheading } from "@/components/studio/parts";
import { at, EmptyStrip, Row, Strip } from "@/components/studio/strip";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { CatalogItem } from "@/lib/catalog-types";
import type { LookPick } from "@/lib/crew/looks.ts";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { ProjectState, ScenarioBeat, ScenarioVoice, VoiceMode, VoiceSample } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LookPicker } from "./look";
import { Messages } from "./messages";
import { Voice } from "./voice";

const VOICES: readonly VoiceMode[] = ["none", "recorded", "generated"];

function span(beat: ScenarioBeat): string {
  const short = (value: number): string => String(Math.round(value * 10) / 10);
  return `${short(beat.from)}–${short(beat.to)} s`;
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
  if (voices?.length === 0) return <p className="text-footnote text-muted-foreground">{t.voice.missing}</p>;
  return (
    <ul className="-mx-2 flex flex-col gap-0.5">
      {(voices ?? []).map((voice) => (
        <li key={voice.id} className={cn("flex items-center gap-1 rounded-lg pr-2 transition-colors", chosen === voice.id ? "bg-foreground/12" : "hover:bg-foreground/8")}>
          <Button size="icon-sm" variant="ghost" aria-label={`${t.voice.listen}: ${voice.name}`} onClick={() => play(voice)}>
            {playing === voice.id ? <Square /> : <Play />}
          </Button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={chosen === voice.id}
            className="flex flex-1 flex-col rounded-md py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            onClick={() => onChoose(voice.id)}
          >
            <span className="text-body-sm font-medium">{voice.name}</span>
            <span className="text-footnote text-muted-foreground">{voice.note[locale]}</span>
          </button>
          {chosen === voice.id && <Check className="size-3.5 text-primary" />}
        </li>
      ))}
    </ul>
  );
}

function Moment({ item, poster, active, onPick }: { item: ScenarioBeat; poster: string | null; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onPick}
      className={cn("grid w-full grid-cols-[4.5rem_minmax(0,1fr)] gap-x-5 rounded-2xl px-4 py-4 text-left outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ring", active ? "bg-foreground/12" : "hover:bg-foreground/6")}
    >
      <span className="flex flex-col gap-2">
        <span className="pt-1.5 font-mono text-caption whitespace-nowrap text-foreground/70 tabular-nums">{span(item)}</span>
        <span className="relative aspect-[9/16] w-14 overflow-hidden rounded-lg bg-fenix-black ring-1 ring-white/10">{poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-2">
        {item.words && <span className="text-[clamp(1.4rem,2.1vw,1.95rem)] leading-[1.12] font-semibold tracking-[-0.02em] text-balance">{item.words}</span>}
        <span className={cn("max-w-[58ch] leading-relaxed", item.words ? "text-body-sm text-foreground/85" : "text-body-lg text-foreground/90")}>{item.see}</span>
        {item.say && (
          <span className="flex max-w-[58ch] items-start gap-2 text-body-sm leading-relaxed text-fenix-blue-11">
            <Mic className="mt-1 size-3.5 shrink-0" />
            {item.say}
          </span>
        )}
        <span className="flex flex-wrap gap-x-5 gap-y-1 text-footnote text-foreground/70">
          {item.effect && (
            <span className="flex items-start gap-1.5">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              {item.effect}
            </span>
          )}
          {item.sound && (
            <span className="flex items-start gap-1.5">
              <Volume2 className="mt-0.5 size-3.5 shrink-0" />
              {item.sound}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function ScenarioStrip({ state, total, beat, onPick }: { state: ProjectState; total: number; beat: number | null; onPick: (beat: number) => void }) {
  const { t } = useI18n();
  const { timeline, film } = state.montage;
  const { card } = state.scenario;
  if (!card || card.beats.length === 0) return <EmptyStrip duration={card?.duration || state.project.duration || state.cut?.duration || 15} label={t.player.timeline} row={t.montage.tracks.moments} />;
  return (
    <Strip duration={total} label={t.player.timeline} live={false}>
      <Row name={t.montage.tracks.moments} height={56}>
        {card.beats.map((item, index) => (
          <button
            key={index}
            type="button"
            aria-label={format(t.scenario.moment, { n: index + 1, span: span(item) })}
            aria-pressed={beat === index}
            title={item.words || item.see}
            onClick={() => onPick(index)}
            className={cn("absolute inset-y-0 overflow-hidden rounded-md px-2 py-1.5 text-left text-[12px] leading-[1.3] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", beat === index ? "bg-foreground/25 text-foreground" : "bg-foreground/10 text-foreground/80 hover:bg-foreground/16")}
            style={{ left: at(item.from, total), width: `calc(${at(item.to - item.from, total)} - 3px)` }}
          >
            {item.words || item.see}
          </button>
        ))}
      </Row>
      {timeline && Math.abs(timeline.duration - total) < 0.5 && <ClipsRow timeline={timeline} film={film} named={false} height={40} />}
    </Strip>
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
  const list = useRef<HTMLDivElement>(null);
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
    list.current?.scrollTo({ top: list.current.scrollHeight });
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

  const looks = blocks.filter((item) => item.type === "look");
  const changeLook = (look: Partial<LookPick> | null): void => void post(`/api/projects/${project.id}/scenario`, { action: "look", look });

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
    if (project.kind === "3d") {
      if (await post(`/api/projects/${project.id}/scenario`, { action: "alone", locale })) onChanged();
    } else if (await post(`/api/projects/${project.id}/agent`, { message: t.montage.autopilot, locale })) onProduce();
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

  const posterOf = (item: ScenarioBeat): string | null => byId.get(item.scene)?.preview.poster ?? (item.scene === "speaker" && state.thumb ? `${files}/thumb.jpg` : null);

  const chat = (
    <Panel label={t.scenario.chat} side="left" className="max-h-[36rem] p-0 lg:max-h-none">
      <div
        className={cn("flex h-full max-h-[36rem] flex-col rounded-[inherit] lg:max-h-none", dragging && "shadow-[inset_0_0_0_2px_var(--primary)]")}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <div className="shrink-0 px-4 pt-4 pb-2">
          <Heading>{t.scenario.chat}</Heading>
        </div>
        <div ref={list} className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-3 py-3 [mask-image:linear-gradient(transparent,#000_1rem,#000_calc(100%-1rem),transparent)] [scrollbar-width:none]">
          {scenario.events.length === 0 && !running && !fresh && (
            <div className="flex flex-col items-start gap-3 px-1 py-2">
              <p className="text-body-sm leading-relaxed">{t.scenario.hint}</p>
              <Button size="sm" onClick={() => void say(t.scenario.start)}>
                <Sparkles />
                {t.scenario.propose}
              </Button>
            </div>
          )}
          <Messages events={scenario.events} running={running} images={`${files}/refs`} working={t.scenario.thinking} />
          {!running && questions.length > 0 && (
            <div className="mt-2 flex flex-col gap-4 px-1">
              {questions.map((question, i) => (
                <div key={question.ask} className="flex flex-col gap-2">
                  <span className="text-body-sm font-semibold">{question.ask}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {question.options.map((option) => (
                      <Button
                        key={option}
                        size="xs"
                        aria-pressed={answers[i] === option}
                        variant={answers[i] === option ? "soft" : "secondary"}
                        className="h-auto min-h-7 shrink py-1 text-left whitespace-normal"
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
        </div>
        <div className="flex shrink-0 flex-col gap-2 p-2.5">
          {(beat !== null || images.length > 0 || uploading > 0) && (
            <div className="flex flex-wrap items-center gap-2 px-1">
              {beat !== null && card?.beats[beat] && (
                <span className="flex items-center gap-1.5 rounded-full bg-foreground/12 py-1 pr-1.5 pl-2.5 text-caption font-medium">
                  {format(t.scenario.moment, { n: beat + 1, span: span(card.beats[beat]) })}
                  <button type="button" aria-label={t.scenario.remove} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setBeat(null)}>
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
                    className="absolute -top-1.5 -right-1.5 rounded-full border border-border bg-background p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setImages((current) => current.filter((item) => item !== name))}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              {uploading > 0 && <Spinner className="size-4" />}
            </div>
          )}
          <div className="relative">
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
              rows={4}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKey}
              onPaste={onPaste}
              aria-label={t.scenario.chat}
              placeholder={t.scenario.placeholder}
              className="resize-none bg-background/40 pb-10"
            />
            <Button size="icon-xs" variant="ghost" onClick={() => picker.current?.click()} aria-label={t.scenario.attach} title={t.scenario.attach} className="absolute bottom-2 left-2 text-muted-foreground">
              <ImagePlus />
            </Button>
            <Button
              size="icon-xs"
              onClick={() => void send()}
              disabled={running || uploading > 0 || (!draft.trim() && images.length === 0 && answered === 0)}
              loading={sending}
              aria-label={t.montage.send}
              className="absolute right-2 bottom-2 rounded-full"
            >
              <ArrowUp />
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );

  const voicePicker = card && project.kind === "3d" && (
    <div className="flex flex-col gap-3">
      <Heading>{t.scenario.voice}</Heading>
      <SegmentedControl<VoiceMode> aria-label={t.scenario.voice} value={card.voice.mode} onValueChange={(mode) => void changeVoice({ mode })} size="sm" disabled={running || scenario.voice.running} className="w-full">
        {VOICES.map((mode) => (
          <SegmentedControlItem key={mode} value={mode}>
            {t.voice.modes[mode]}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <p className="text-footnote text-muted-foreground">{t.voice.hints[card.voice.mode]}</p>
      {card.voice.mode === "generated" && <Speakers chosen={card.voice.speaker} language={project.language} disabled={running || scenario.voice.running} onChoose={(speaker) => void changeVoice({ speaker })} />}
    </div>
  );

  const choices = (
    <Panel label={t.scenario.look} side="right" className="flex flex-col p-0">
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 [scrollbar-width:thin]">
        {card && (
          <>
            <LookPicker look={card.look} state={scenario.look} items={looks} disabled={running || busy} onChange={changeLook} />
            {card.look.mood && <p className="text-footnote leading-relaxed text-foreground/80">{card.look.mood}</p>}
            {voicePicker}
            {card.music && (
              <div className="flex flex-col gap-1.5">
                <Heading>{t.montage.music}</Heading>
                <p className="text-footnote leading-relaxed text-foreground/80">{card.music}</p>
              </div>
            )}
            {scenario.refs.length > 0 && (
              <div className="flex flex-col gap-2">
                <Heading>{t.scenario.refs}</Heading>
                <div className="flex flex-wrap gap-1.5">
                  {scenario.refs.map((name) => (
                    <img key={name} src={`${files}/refs/${name}`} alt="" className="size-14 rounded-lg object-cover" />
                  ))}
                </div>
              </div>
            )}
            {card.alternatives.length > 0 && (
              <div className="flex flex-col gap-3">
                <Heading>{t.scenario.alternatives}</Heading>
                {card.alternatives.map((item) => (
                  <div key={item.title} className="flex flex-col items-start gap-1.5">
                    <span className="text-body-sm font-medium">{item.title}</span>
                    <span className="text-footnote leading-relaxed text-foreground/75">{item.idea}</span>
                    <Button size="xs" variant="secondary" disabled={running} onClick={() => void say(format(t.scenario.takeRoad, { title: item.title }))}>
                      {t.scenario.take}
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {card.sources.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <Subheading>{t.scenario.sources}</Subheading>
                {card.sources.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="flex items-start gap-1.5 rounded-sm text-footnote text-foreground/75 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                    <ExternalLink className="mt-0.5 size-3 shrink-0" />
                    {source.title}
                  </a>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2 p-4">
        <Button
          onClick={() => void confirm()}
          disabled={!card || card.beats.length === 0 || running || busy || settled || (scenario.look.deciding && scenario.look.by === null) || !voiceReady || scenario.voice.running}
          loading={producing}
          block
        >
          {settled ? <Check /> : <Clapperboard />}
          {settled ? t.scenario.confirmed : montage.timeline ? t.scenario.confirmUpdate : t.scenario.confirm}
        </Button>
        {card && !voiceReady && <p className="text-center text-footnote text-muted-foreground">{card.voice.mode === "recorded" ? t.voice.needRecording : t.voice.needSpeaker}</p>}
        {!montage.timeline && !scenario.confirmed && (
          <Button variant="ghost" size="sm" onClick={() => void skip()} disabled={running || busy} block>
            <Wand2 />
            {t.scenario.skip}
          </Button>
        )}
      </div>
    </Panel>
  );

  const recording = voiced && view === "voice";

  return (
    <>
      <Stage left={chat} right={choices}>
        {card ? (
          <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-2">
            <header className="flex shrink-0 flex-col gap-2 px-4 pt-3">
              {voiced && (
                <SegmentedControl<"story" | "voice"> value={view} onValueChange={setView} size="sm" material="liquid">
                  <SegmentedControlItem value="story">{t.scenario.story}</SegmentedControlItem>
                  <SegmentedControlItem value="voice">{t.scenario.voice}</SegmentedControlItem>
                </SegmentedControl>
              )}
              <h2 className="text-title-lg text-balance">{card.title}</h2>
            </header>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[6vh] lg:[mask-image:linear-gradient(transparent,#000_2.5%,#000_92%,transparent)] [scrollbar-width:none]">
              {recording ? (
                <div className="flex flex-1 flex-col px-4 pt-4">
                  <Voice id={project.id} card={card} voice={scenario.voice} locked={running} onChanged={onChanged} />
                </div>
              ) : (
                <>
                  <p className="max-w-[62ch] px-4 pt-3 pb-3 text-body leading-relaxed text-foreground/85">{card.pitch}</p>
                  <ol className="flex flex-col gap-1">
                    {card.beats.map((item, i) => (
                      <li key={i}>
                        <Moment item={item} poster={posterOf(item)} active={beat === i} onPick={() => setBeat((current) => (current === i ? null : i))} />
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex max-w-sm flex-col items-center gap-3 py-10 text-center [--loader-size:14rem]">
            {running || fresh ? <WritingLoader /> : <Clapperboard className="size-8 text-muted-foreground" />}
            <p className="text-title-sm">{running || fresh ? t.scenario.thinking : t.scenario.empty}</p>
            <p className="text-footnote text-foreground/75">{t.scenario.emptyHint}</p>
          </div>
        )}
      </Stage>
      <ScenarioStrip state={state} total={total} beat={beat} onPick={setBeat} />
    </>
  );
}
