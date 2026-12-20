"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ChevronDown, ChevronLeft, ChevronRight, Film } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import type { HomeVideo } from "@/lib/home";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import { spring } from "@/lib/motion";
import type { FilmInfo, ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CaptionsRow, ClipsRow } from "./clips";
import { useRoomLight } from "./light";
import { buildAddress, Screen, thumbAddress } from "./screen";
import { Blocks, EmptyStrip, Row, Strip } from "./strip";

const DOTS: Readonly<Record<ProjectStatus, string>> = {
  draft: "bg-muted-foreground",
  preparing: "animate-pulse bg-primary",
  prepared: "bg-info",
  failed: "bg-destructive",
  edited: "bg-warning",
  exported: "bg-success",
  archived: "bg-muted-foreground",
};

const AHEAD = 7;
const LOOP_FROM = 6;
const REFRESH_MS = 5000;

let remembered: string | null = null;

const posterOf = (video: HomeVideo): string | null => (video.thumb ? thumbAddress(video.id) : null);

const lightOf = (video: HomeVideo): FilmInfo | null => video.film ?? (video.thumb ? { src: thumbAddress(video.id), count: 1 } : null);

function placeOf(offset: number, compact: boolean) {
  if (offset === 0) return { x: "0%", scale: 1, rotateY: 0, opacity: 1 };
  if (offset < 0) return { x: "-60%", scale: 0.8, rotateY: 24, opacity: 0 };
  const first = compact ? 72 : 88;
  const step = compact ? 40 : 58;
  return { x: `${first + (offset - 1) * step}%`, scale: 0.66, rotateY: -24, opacity: 1 };
}

function Poster({ video, shade }: { video: HomeVideo; shade: number }) {
  const poster = posterOf(video);
  const look = "size-full rounded-[1.75rem] ring-1 ring-white/10 shadow-xl transition-[filter] duration-300";
  if (!poster) {
    return (
      <span className={cn(look, "flex flex-col items-center justify-center gap-4 bg-secondary p-6 text-center")} style={{ filter: `brightness(${shade})` }}>
        <Film className="size-8 text-muted-foreground" />
        <span className="line-clamp-3 text-title-sm font-semibold">{video.title}</span>
      </span>
    );
  }
  return <img src={poster} alt="" className={cn(look, "object-cover")} style={{ filter: `brightness(${shade})` }} />;
}

function Rail({ videos, focus, onFocus, onOpen }: { videos: readonly HomeVideo[]; focus: number; onFocus: (index: number) => void; onOpen: () => void }) {
  const { t } = useI18n();
  const compact = useIsMobile();
  const offsetOf = (index: number): number => {
    const ahead = (index - focus + videos.length) % videos.length;
    return videos.length > LOOP_FROM && ahead === videos.length - 1 ? -1 : ahead;
  };
  return (
    <div className="relative h-[min(60dvh,30rem)] w-full [perspective:1400px] lg:h-full lg:min-h-[23rem]">
      {videos.map((video, index) => {
        const offset = offsetOf(index);
        if (offset > AHEAD) return null;
        const front = offset === 0;
        return (
          <motion.button
            key={video.id}
            type="button"
            aria-label={front ? `${t.projects.open}: ${video.title}` : video.title}
            aria-current={front ? "true" : undefined}
            tabIndex={offset < 0 ? -1 : undefined}
            onClick={() => (front ? onOpen() : onFocus(index))}
            initial={false}
            animate={placeOf(offset, compact)}
            transition={spring.sheet}
            style={{ zIndex: 10 - offset }}
            className={cn("absolute inset-y-0 left-0 my-auto aspect-[9/16] h-full max-h-[min(36rem,calc(100%-1rem))] origin-center rounded-[1.75rem] outline-none focus-visible:ring-3 focus-visible:ring-ring", offset < 0 && "pointer-events-none")}
          >
            {front && video.built !== null ? (
              <Screen quiet src={buildAddress(video.id, video.built)} poster={posterOf(video)} className="h-full rounded-[1.75rem] shadow-2xl ring-1 ring-white/15" />
            ) : (
              <Poster video={video} shade={front ? 1 : 0.85 - Math.max(0, offset) * 0.09} />
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

function Facts({ video }: { video: HomeVideo }) {
  const { t, locale } = useI18n();
  const { timeline } = video;
  if (!timeline) return null;
  const seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(timeline.duration);
  return <span>{format(timeline.shots.length === 1 ? t.projects.shot : t.projects.shots, { seconds, shots: timeline.shots.length })}</span>;
}

function Story({ video }: { video: HomeVideo }) {
  const { t } = useI18n();
  return (
    <motion.div key={video.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring.smooth} className="flex flex-col items-start gap-5">
      <h1 className="line-clamp-4 text-[clamp(2.25rem,4.2vw,4.25rem)] leading-[0.98] font-semibold tracking-[-0.035em] text-balance wrap-anywhere">{video.title}</h1>
      <p className="flex items-center gap-3 text-body-lg text-foreground/90">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOTS[video.status])} />
        {t.status[video.status]}
      </p>
      <Link href={`/projects/${video.id}`} data-slot="button" data-variant="primary" className={buttonVariants({ size: "lg" })}>
        {t.projects.open}
      </Link>
      <p className="flex flex-col gap-0.5 text-footnote text-foreground/75 tabular-nums">
        <Facts video={video} />
        <span>{format(t.projects.created, { date: video.created })}</span>
      </p>
    </motion.div>
  );
}

function Picker({ videos, focus, onFocus }: { videos: readonly HomeVideo[]; focus: number; onFocus: (index: number) => void }) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={t.projects.change} className="text-foreground/80 tabular-nums" />}>
        {format(t.projects.position, { n: focus + 1, total: videos.length })}
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" className="max-h-[60dvh] w-80 overflow-y-auto">
        <DropdownMenuRadioGroup value={String(focus)} onValueChange={(next) => onFocus(Number(next))}>
          {videos.map((video, index) => {
            const poster = posterOf(video);
            return (
              <DropdownMenuRadioItem closeOnClick key={video.id} value={String(index)}>
                <span className="relative h-9 w-5 shrink-0 overflow-hidden rounded-[4px] bg-muted">{poster && <img src={poster} alt="" loading="lazy" className="size-full object-cover" />}</span>
                <span className="min-w-0 flex-1 truncate">{video.title}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
                  <span aria-hidden="true" className={cn("size-1.5 rounded-full", DOTS[video.status])} />
                  {t.status[video.status]}
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HomeStrip({ video }: { video: HomeVideo }) {
  const { t } = useI18n();
  const { timeline, film, footage, moments } = video;
  if (timeline) {
    return (
      <Strip duration={timeline.duration} label={t.player.timeline} live={video.built !== null}>
        <ClipsRow timeline={timeline} film={film} />
        <CaptionsRow timeline={timeline} />
      </Strip>
    );
  }
  if (footage) {
    return (
      <Strip duration={footage.duration} label={t.player.timeline} live={false}>
        <Row name={t.montage.tracks.footage} height={64}>
          <img src={footage.film.src} alt="" className="size-full rounded-md object-cover object-[50%_40%]" />
        </Row>
      </Strip>
    );
  }
  const last = moments.at(-1);
  if (!last) return <EmptyStrip duration={15} label={t.player.timeline} row={t.montage.tracks.shots} />;
  return (
    <Strip duration={last.end} label={t.player.timeline} live={false}>
      <Row name={t.montage.tracks.moments} height={64}>
        <Blocks items={moments} duration={last.end} className="py-1.5 leading-[1.3] whitespace-normal" />
      </Row>
    </Strip>
  );
}

function useArrows(move: (step: 1 | -1) => void): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.target as HTMLElement).closest("input, textarea, [role=slider], [role=menu], [role=dialog]")) return;
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move]);
}

function useRefreshWhile(active: boolean): void {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [active, router]);
}

export function Home({ videos }: { videos: readonly HomeVideo[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [chosen, setChosen] = useState(remembered);
  const focus = Math.max(
    0,
    videos.findIndex((item) => item.id === chosen),
  );
  const video = videos[focus]!;
  const choose = useCallback(
    (index: number): void => {
      remembered = videos[index]?.id ?? null;
      setChosen(remembered);
    },
    [videos],
  );
  const move = useCallback((step: 1 | -1): void => choose((focus + step + videos.length) % videos.length), [choose, focus, videos.length]);
  useArrows(move);
  useRefreshWhile(videos.some((item) => item.filming));
  useRoomLight(lightOf(video));

  return (
    <>
      <div className="grid min-h-0 flex-1 items-center gap-x-10 gap-y-6 overflow-hidden px-5 pb-5 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:px-14">
        <div className="order-last flex flex-col gap-8 lg:order-none">
          <Story video={video} />
          {videos.length > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" aria-label={t.projects.previous} onClick={() => move(-1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label={t.projects.next} onClick={() => move(1)}>
                <ChevronRight />
              </Button>
              <Picker videos={videos} focus={focus} onFocus={choose} />
            </div>
          )}
        </div>
        <Rail videos={videos} focus={focus} onFocus={choose} onOpen={() => router.push(`/projects/${video.id}`)} />
      </div>
      <HomeStrip video={video} />
    </>
  );
}
