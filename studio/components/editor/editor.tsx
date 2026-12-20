"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { PrepareProgress } from "@/components/prepare-progress";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { nextKept, outputTime, keptSeconds, subtract, union, wordKept, wordRange, type Span } from "@/lib/cut";
import type { CatalogItem } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import type { ProjectState } from "@/lib/types";
import { Archived, ArchiveButton, archiving } from "./archive";
import { CutPanel } from "./cut-panel";
import { Export } from "./export";
import { Montage } from "./montage";
import { Review } from "./review";
import { Scenario } from "./scenario";
import { Player } from "./player";
import { Timeline } from "./timeline";
import { Transcript, type Selection } from "./transcript";
import { useHistory } from "./use-history";

type Mode = "cut" | "scenario" | "edit" | "review" | "export";

const MODES: readonly Mode[] = ["cut", "scenario", "edit", "review", "export"];
const FRAME = 1 / 30;
const EMPTY: readonly Span[] = [];

function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

export function Editor({ initial, blocks, styles }: { initial: ProjectState; blocks: readonly CatalogItem[]; styles: readonly { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [state, setState] = useState(initial);
  const { project, cut, preview } = state;
  const generated = project.kind === "3d";
  const away = state.archive !== null || archiving(state);
  const editable = !away && (generated || cut !== null);
  const running = state.job?.status === "running";
  const savedKey = JSON.stringify(cut?.keeps ?? EMPTY);
  const history = useHistory<readonly Span[]>(cut?.keeps ?? EMPTY);
  const { reset } = history;
  const keeps = history.value;
  const dirty = cut !== null && JSON.stringify(keeps) !== savedKey;
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<Mode>(initial.montage.timeline || initial.montage.events.length > 0 ? "edit" : initial.project.kind === "3d" ? "scenario" : "cut");
  const video = useRef<HTMLVideoElement>(null);
  const keepsRef = useRef(keeps);
  keepsRef.current = keeps;

  const refresh = useCallback(async (): Promise<void> => {
    const response = await fetch(`/api/projects/${project.id}`, { cache: "no-store" });
    if (response.ok) setState((await response.json()) as ProjectState);
  }, [project.id]);

  useEffect(() => reset(JSON.parse(savedKey) as Span[]), [savedKey, reset]);

  const waiting = running || state.scenario.running || state.scenario.look.deciding || state.scenario.voice.running || (cut !== null && preview === null);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refresh(), 1500);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = (): void => {
      const element = video.current;
      if (element) {
        const now = element.currentTime;
        const target = nextKept(keepsRef.current, now);
        if (target === null) {
          element.pause();
          setPlaying(false);
          setTime(now);
          return;
        }
        if (target - now > 0.001) element.currentTime = target;
        setTime(target);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const duration = cut?.duration ?? 0;

  const seek = useCallback(
    (to: number): void => {
      const clamped = Math.min(duration, Math.max(0, to));
      if (video.current) video.current.currentTime = clamped;
      setTime(clamped);
    },
    [duration],
  );

  const play = useCallback((): void => {
    const element = video.current;
    if (!element) return;
    const start = nextKept(keepsRef.current, element.currentTime) ?? keepsRef.current[0]?.[0] ?? 0;
    element.currentTime = start;
    void element.play();
    setPlaying(true);
  }, []);

  const pause = useCallback((): void => {
    video.current?.pause();
    setPlaying(false);
  }, []);

  const toggle = useCallback((): void => (playing ? pause() : play()), [playing, pause, play]);

  const jumpPiece = useCallback(
    (direction: 1 | -1): void => {
      const starts = keeps.map(([a]) => a);
      const target = direction > 0 ? starts.find((start) => start > time + 0.05) : starts.toReversed().find((start) => start < time - 0.3);
      seek(target ?? (direction > 0 ? (keeps.at(-1)?.[1] ?? duration) : 0));
    },
    [keeps, time, seek, duration],
  );

  const words = cut?.words;
  const toggleSelection = useCallback((): void => {
    if (!words || !selection) return;
    const chosen = words.slice(selection.from, selection.to + 1);
    const [from, to] = wordRange(words, selection.from, selection.to, duration);
    history.push(chosen.every((word) => wordKept(keeps, word)) ? subtract(keeps, from, to) : union(keeps, from, to));
  }, [words, selection, duration, keeps, history]);

  const current = useMemo(() => {
    if (!words) return -1;
    let found = -1;
    words.forEach((word, index) => {
      if (word.start <= time + 0.02) found = index;
    });
    const word = words[found];
    return word && time <= word.end + 0.25 ? found : -1;
  }, [words, time]);

  const handlers = useRef({ toggle, pause, play, seek, toggleSelection, undo: history.undo, redo: history.redo, time, mode });
  handlers.current = { toggle, pause, play, seek, toggleSelection, undo: history.undo, redo: history.redo, time, mode };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (typing(event.target)) return;
      const h = handlers.current;
      if (h.mode !== "cut") return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "z") {
        event.preventDefault();
        if (event.shiftKey) h.redo();
        else h.undo();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === " ") {
        event.preventDefault();
        h.toggle();
      } else if (key === "k") h.pause();
      else if (key === "l") h.play();
      else if (key === "j") h.seek(h.time - 1);
      else if (key === "arrowleft") {
        event.preventDefault();
        h.seek(h.time - (event.shiftKey ? 1 : FRAME));
      } else if (key === "arrowright") {
        event.preventDefault();
        h.seek(h.time + (event.shiftKey ? 1 : FRAME));
      } else if (key === "delete" || key === "backspace") {
        event.preventDefault();
        h.toggleSelection();
      } else if (key === "escape") setSelection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const apply = async (): Promise<void> => {
    pause();
    setSending(true);
    const response = await fetch(`/api/projects/${project.id}/cut`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ keeps }),
    });
    setSending(false);
    if (!response.ok) {
      toast.error(await response.text());
      return;
    }
    await refresh();
  };

  const retry = async (): Promise<void> => {
    await fetch(`/api/projects/${project.id}/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: project.title, brief: project.brief, language: project.language }),
    });
    await refresh();
  };

  const failed = state.job?.status === "failed" && !(state.job.kind === "archive" && !state.job.error) ? state.job : null;

  return (
    <div className="flex h-[calc(100dvh-4.25rem)] flex-col gap-3 px-4 pt-3 pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/" className="flex items-center gap-1.5 text-body-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          {t.editor.back}
        </Link>
        <h1 className="max-w-80 truncate text-body font-semibold">{project.title}</h1>
        <StatusBadge status={state.status} t={t} />
        <div className="mx-auto">
          <SegmentedControl<Mode>
            value={mode}
            onValueChange={(next) => {
              pause();
              setMode(next);
            }}
            material="liquid"
            size="sm"
          >
            {MODES.filter((item) => item !== "cut" || !generated).map((item) => {
              const open = (item === "cut" && !away) || (item === "scenario" && editable) || (item === "edit" && editable && (state.montage.timeline !== null || state.montage.events.length > 0 || (state.scenario.confirmed && state.scenario.voice.running))) || ((item === "review" || item === "export") && !away && state.montage.timeline !== null);
              return (
                <SegmentedControlItem key={item} value={item} disabled={!open} title={open ? undefined : t.editor.soon}>
                  {t.editor.modes[item]}
                </SegmentedControlItem>
              );
            })}
          </SegmentedControl>
        </div>
        {!away && <ArchiveButton state={state} onChanged={refresh} />}
        <div className={mode === "cut" && !away ? "flex items-center gap-1" : "invisible flex items-center gap-1"}>
          <Button variant="ghost" size="icon-sm" onClick={history.undo} disabled={!history.canUndo || running} aria-label={t.editor.undo}>
            <Undo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={history.redo} disabled={!history.canRedo || running} aria-label={t.editor.redo}>
            <Redo2 />
          </Button>
        </div>
      </div>

      {failed && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-fenix-red-7 bg-danger-soft px-4 py-3">
          <AlertTriangle className="size-4 text-danger-text" />
          <span className="text-body-sm font-medium text-danger-text">{failed.kind === "prepare" ? t.prepare.failed : failed.kind === "archive" || failed.kind === "restore" ? t.archive.failed : t.montage.failed}</span>
          {failed.error && <code className="max-w-xl truncate text-caption text-danger-text">{failed.error.split("\n").at(-1)}</code>}
          {failed.kind === "prepare" && (
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => void retry()}>
              <RotateCcw />
              {t.prepare.retry}
            </Button>
          )}
        </div>
      )}

      {away ? (
        <Archived state={state} onChanged={refresh} />
      ) : editable && mode === "scenario" ? (
        <Scenario state={state} blocks={blocks} onChanged={refresh} onProduce={() => setMode("edit")} />
      ) : editable && mode === "review" && state.montage.timeline ? (
        <Review state={state} styles={styles} onChanged={refresh} />
      ) : editable && mode === "export" && state.montage.timeline ? (
        <Export state={state} onChanged={refresh} />
      ) : editable && mode === "edit" ? (
        <Montage state={state} blocks={blocks} styles={styles} onChanged={refresh} />
      ) : cut ? (
        <>
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(240px,320px)_minmax(0,1fr)_minmax(240px,300px)] gap-3">
            <Transcript
              words={cut.words}
              keeps={keeps}
              current={current}
              playing={playing}
              selection={selection}
              onSelect={setSelection}
              onSeek={seek}
              onToggle={toggleSelection}
            />
            <Player
              id={project.id}
              ready={preview !== null}
              thumb={state.thumb}
              videoRef={video}
              playing={playing}
              position={outputTime(keeps, time)}
              length={keptSeconds(keeps)}
              onToggle={toggle}
              onPrevious={() => jumpPiece(-1)}
              onNext={() => jumpPiece(1)}
              onStopped={() => setPlaying(false)}
            />
            <CutPanel id={project.id} cut={cut} chosen={selection && selection.from === selection.to ? selection.from : null} onChanged={refresh}
              takes={state.takes} keeps={keeps} dirty={dirty} applying={running || sending} onSeek={seek} onApply={() => void apply()} />
          </div>
          <Timeline id={project.id} duration={cut.duration} keeps={keeps} preview={preview} time={time} playing={playing} onSeek={seek} />
        </>
      ) : running ? (
        <div className="mx-auto w-full max-w-xl pt-10">
          <PrepareProgress steps={state.prepare} />
        </div>
      ) : null}
    </div>
  );
}
