"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Film, Search, Sparkles } from "lucide-react";
import { useRoomLight } from "@/components/studio/light";
import { Panel, Stage } from "@/components/studio/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { CATEGORIES, type CatalogItem, type Category, type LocalizedText } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format, type Locale } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";
import { Details, type Destination } from "./details";

const PAGE = 48;
const WIDE = "(min-width: 64rem)";

type Filter = Category | "all";

function text(value: LocalizedText, locale: Locale): string {
  return value[locale] ?? value.en;
}

function rank(item: CatalogItem): number {
  if (item.source === "fenix") return 0;
  if (item.preview.video) return 1;
  if (item.preview.poster) return 2;
  return 3;
}

function Blank({ item }: { item: CatalogItem }) {
  const Icon = item.type === "component" ? Sparkles : Film;
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-secondary p-4 text-center text-muted-foreground">
      <Icon className="size-6" />
      <span className="font-mono text-caption">{item.name}</span>
    </span>
  );
}

function Tile({ item, active, onOpen }: { item: CatalogItem; active: boolean; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState(false);
  const fit = item.orientation === "horizontal" || item.orientation === "square" ? "object-contain" : "object-cover";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onOpen}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className={cn("relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-fenix-black text-left outline-none transition-shadow duration-200 focus-visible:ring-3 focus-visible:ring-ring", active ? "shadow-[0_0_0_2.5px_var(--primary)]" : "ring-1 ring-white/10 hover:ring-white/35")}
    >
      {item.preview.poster ? <img src={item.preview.poster} alt="" loading="lazy" className={cn("absolute inset-0 size-full", fit)} /> : <Blank item={item} />}
      {hover && item.preview.video && <video src={item.preview.video} autoPlay muted loop playsInline className={cn("absolute inset-0 size-full", fit)} />}
      <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 pt-12 pb-2.5 text-white">
        <span className="text-caption text-white/90">{[t.explore.sources[item.source], ...(item.categories.includes("3d") ? ["3D"] : [])].join(", ")}</span>
        <span className="truncate text-body-sm font-medium">{text(item.title, locale)}</span>
      </span>
    </button>
  );
}

function Filters({ value, counts, onChange }: { value: Filter; counts: ReadonlyMap<string, number>; onChange: (value: Filter) => void }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t.explore.title} className="flex flex-wrap gap-x-5 gap-y-1">
      {(["all", ...CATEGORIES] as const).map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={value === item}
          onClick={() => onChange(item)}
          className="flex items-baseline gap-1.5 rounded-md text-body-lg font-semibold tracking-[-0.01em] text-foreground/65 outline-none transition-colors hover:text-foreground/85 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-foreground"
        >
          {t.explore.categories[item]}
          {item !== "all" && <span className="font-mono text-caption font-normal text-foreground/70 tabular-nums">{counts.get(item) ?? 0}</span>}
        </button>
      ))}
    </div>
  );
}

export function Gallery({ items, projects }: { items: readonly CatalogItem[]; projects: readonly Destination[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [sending, setSending] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const [chosen, setChosen] = useState<CatalogItem | null>(null);
  const [dialog, setDialog] = useState(false);
  useRoomLight(null, true);

  const use = async (item: CatalogItem, project: string): Promise<void> => {
    setSending(project);
    const response = await fetch(`/api/projects/${project}/agent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: item.type === "look" ? format(t.explore.lookMessage, { name: text(item.title, locale), id: item.name }) : format(t.explore.useMessage, { name: text(item.title, locale), id: item.id }), locale }),
    });
    setSending(null);
    if (!response.ok) {
      toast.error(await response.text());
      return;
    }
    router.push(`/projects/${project}`);
  };

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items
      .filter((item) => category === "all" || item.categories.includes(category))
      .filter((item) => {
        if (words.length === 0) return true;
        const haystack = [item.name, text(item.title, locale), item.title.en, text(item.description, locale), item.description.en, ...item.tags].join(" ").toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .toSorted((a, b) => rank(a) - rank(b));
  }, [items, query, category, locale]);

  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const item of items) for (const value of item.categories) result.set(value, (result.get(value) ?? 0) + 1);
    return result;
  }, [items]);

  const open = chosen ?? filtered[0] ?? null;
  const details = open && <Details item={open} title={text(open.title, locale)} description={text(open.description, locale)} projects={projects} sending={sending} onUse={(project) => void use(open, project)} />;

  const choose = (item: CatalogItem): void => {
    setChosen(item);
    setDialog(!window.matchMedia(WIDE).matches);
  };

  return (
    <Stage
      right={
        <Panel label={open ? text(open.title, locale) : t.explore.title} side="right" className="hidden lg:block">
          {details}
        </Panel>
      }
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4 px-2 pt-1">
        <div className="flex shrink-0 flex-col gap-1">
          <h1 className="text-title">{t.explore.title}</h1>
          <p className="max-w-3xl text-footnote leading-relaxed text-foreground/75">{t.explore.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 z-[1] size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              aria-label={t.explore.search}
              onChange={(event) => {
                setQuery(event.target.value);
                setShown(PAGE);
              }}
              placeholder={t.explore.search}
              className="bg-background/40 pl-9"
            />
          </div>
          <span className="text-footnote text-foreground/75 tabular-nums">{format(t.explore.count, { count: filtered.length })}</span>
        </div>
        <div className="shrink-0">
          <Filters
            value={category}
            counts={counts}
            onChange={(next) => {
              setCategory(next);
              setShown(PAGE);
            }}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl p-1 [scrollbar-width:none]">
          {filtered.length === 0 && <p className="py-16 text-center text-body text-foreground/75">{t.explore.empty}</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2.5">
            {filtered.slice(0, shown).map((item) => (
              <li key={item.id}>
                <Tile item={item} active={open?.id === item.id} onOpen={() => choose(item)} />
              </li>
            ))}
          </ul>
          {shown < filtered.length && (
            <div className="grid place-items-center py-5">
              <Button variant="secondary" onClick={() => setShown((value) => value + PAGE)}>
                {t.explore.more}
              </Button>
            </div>
          )}
        </div>
      </div>
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto" closeLabel={t.explore.close}>
          <DialogTitle className="sr-only">{open ? text(open.title, locale) : ""}</DialogTitle>
          {details}
        </DialogContent>
      </Dialog>
    </Stage>
  );
}
