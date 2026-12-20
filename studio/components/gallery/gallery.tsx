"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Box, Film, Search, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { CATEGORIES, type CatalogItem, type Category, type LocalizedText } from "@/lib/catalog-types";
import { useI18n } from "@/lib/i18n/client";
import { format, type Locale } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

const PAGE = 48;

function text(value: LocalizedText, locale: Locale): string {
  return value[locale] ?? value.en;
}

function rank(item: CatalogItem): number {
  if (item.source === "fenix") return 0;
  if (item.preview.video) return 1;
  if (item.preview.poster) return 2;
  return 3;
}

function Card({ item, onOpen }: { item: CatalogItem; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-left transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-black/80">
        {item.preview.poster ? (
          <img src={item.preview.poster} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-fenix-blue-9/30 via-transparent to-fenix-purple-9/30 p-4 text-center">
            {item.type === "component" ? <Sparkles className="size-6 text-white/70" /> : <Film className="size-6 text-white/70" />}
            <span className="font-mono text-caption text-white/80">{item.name}</span>
          </div>
        )}
        {hover && item.preview.video && (
          <video src={item.preview.video} autoPlay muted loop playsInline className="absolute inset-0 size-full object-contain" />
        )}
        <div className="absolute top-2 left-2 flex gap-1">
          <Badge appearance="glass" size="sm">
            {t.explore.sources[item.source]}
          </Badge>
          {item.categories.includes("3d") && (
            <Badge appearance="glass" size="sm" variant="info">
              <Box className="size-3" />
              3D
            </Badge>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-0.5 p-3">
        <span className="truncate text-body-sm font-medium">{text(item.title, locale)}</span>
        <span className="line-clamp-2 text-caption text-muted-foreground">{text(item.description, locale)}</span>
      </div>
    </button>
  );
}

export function Gallery({ items, projects }: { items: readonly CatalogItem[]; projects: readonly { id: string; title: string }[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [sending, setSending] = useState<string | null>(null);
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
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<CatalogItem | null>(null);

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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(PAGE);
            }}
            placeholder={t.explore.search}
            className="pl-9"
          />
        </div>
        <span className="text-caption text-muted-foreground">{format(t.explore.count, { count: filtered.length })}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {(["all", ...CATEGORIES] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setCategory(value);
              setShown(PAGE);
            }}
            className={cn(
              "rounded-full border px-3 py-1 text-caption font-medium transition-colors",
              category === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {t.explore.categories[value]}
            {value !== "all" && <span className="ml-1 opacity-60">{counts.get(value) ?? 0}</span>}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <p className="py-16 text-center text-body-sm text-muted-foreground">{t.explore.empty}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.slice(0, shown).map((item) => (
            <li key={item.id}>
              <Card item={item} onOpen={() => setOpen(item)} />
            </li>
          ))}
        </ul>
      )}
      {shown < filtered.length && (
        <Button variant="outline" className="mx-auto" onClick={() => setShown((value) => value + PAGE)}>
          {t.explore.more}
        </Button>
      )}

      <Dialog open={open !== null} onOpenChange={(next: boolean) => !next && setOpen(null)}>
        {open && (
          <DialogContent className="sm:max-w-3xl" closeLabel={t.explore.close}>
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-black">
                {open.preview.video ? (
                  <video src={open.preview.video} autoPlay muted loop playsInline className="absolute inset-0 size-full object-contain" />
                ) : open.preview.poster ? (
                  <img src={open.preview.poster} alt="" className="absolute inset-0 size-full object-contain" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-caption text-white/70">{t.explore.noPreview}</div>
                )}
              </div>
              <div className="flex flex-col gap-4">
                <DialogHeader>
                  <DialogTitle>{text(open.title, locale)}</DialogTitle>
                  <DialogDescription>{text(open.description, locale)}</DialogDescription>
                </DialogHeader>
                <dl className="grid grid-cols-2 gap-3 text-caption">
                  <div>
                    <dt className="text-muted-foreground">{t.explore.source}</dt>
                    <dd className="font-medium">{t.explore.sources[open.source]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.explore.type}</dt>
                    <dd className="font-medium">{t.explore.types[open.type]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.explore.format}</dt>
                    <dd className="font-medium">{t.explore.orientations[open.orientation]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.explore.duration}</dt>
                    <dd className="font-medium">{open.duration === null ? "—" : `${open.duration} s`}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-1">
                  {open.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" size="sm">
                      {tag}
                    </Badge>
                  ))}
                </div>
                <code className="w-fit rounded-md bg-muted px-2 py-1 font-mono text-caption">{open.id}</code>
                <div className="mt-auto flex flex-col gap-2">
                  {open.source === "fenix" ? (
                    <>
                      <span className="text-caption font-medium">{t.explore.useIn}</span>
                      {projects.length === 0 && <span className="text-caption text-muted-foreground">{t.explore.noProjects}</span>}
                      {projects.map((project) => (
                        <Button key={project.id} variant="outline" size="sm" className="justify-start" loading={sending === project.id} disabled={sending !== null} onClick={() => void use(open, project.id)}>
                          {project.title}
                        </Button>
                      ))}
                      <span className="text-caption text-muted-foreground">{t.explore.useHint}</span>
                    </>
                  ) : (
                    <>
                      <Button disabled>{t.explore.use}</Button>
                      <span className="text-caption text-muted-foreground">{t.explore.hfSoon}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
