"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Moon, Palette, RotateCcw, Sun, Undo2 } from "lucide-react";
import { Heading } from "@/components/studio/parts";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import type { CatalogItem } from "@/lib/catalog-types";
import type { LookName, LookPick } from "@/lib/crew/looks.ts";
import { useI18n } from "@/lib/i18n/client";
import type { ScenarioLook, ScenarioState } from "@/lib/types";
import { cn } from "@/lib/utils";

const HOUSE = { home: "dark", ground: { dark: "#0B1120", light: "#F4F5F7" }, accent: { dark: "#2EE6D6", light: "#0E9F94" } } as const;

function Swatch({ label, value, house, disabled, onChange }: { label: string; value: string | null; house: string; disabled: boolean; onChange: (next: string | null) => void }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(value ?? house);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setShown(value ?? house), [value, house]);
  const pick = (next: string): void => {
    setShown(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), 500);
  };
  return (
    <div className="flex items-center gap-2.5">
      <input
        type="color"
        value={shown}
        disabled={disabled}
        aria-label={label}
        className="size-8 cursor-pointer rounded-lg border border-border bg-transparent p-0.5 disabled:cursor-not-allowed"
        onChange={(event) => pick(event.target.value)}
      />
      <span className="flex flex-col">
        <span className="text-footnote">{label}</span>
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

function LookCard({ item, chosen, proposed, disabled, onChoose }: { item: CatalogItem; chosen: boolean; proposed: boolean; disabled: boolean; onChoose: () => void }) {
  const { t, locale } = useI18n();
  const [playing, setPlaying] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      disabled={disabled}
      onClick={onChoose}
      onPointerEnter={() => setPlaying(true)}
      onPointerLeave={() => setPlaying(false)}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl text-left outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60",
        chosen ? "bg-foreground/12 shadow-[0_0_0_2.5px_var(--primary)]" : "bg-foreground/6 ring-1 ring-white/10 hover:ring-white/35",
      )}
    >
      <span className="relative block aspect-[3/4] w-full overflow-hidden bg-muted">
        <img src={item.preview.poster} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_45%]" />
        {playing && <video src={item.preview.video} autoPlay muted loop playsInline className="absolute inset-0 size-full object-cover object-[50%_45%] motion-reduce:hidden" />}
      </span>
      <span className="flex min-h-9 items-center gap-1.5 px-2.5 py-1.5">
        <span className="truncate text-footnote font-medium">{item.title[locale] ?? item.title.en}</span>
        {chosen && <Check className="ml-auto size-3.5 shrink-0 text-primary" />}
      </span>
      {proposed && (
        <span className="flex items-center gap-1 px-2.5 pb-2 text-caption text-fenix-blue-11">
          <Palette className="size-3 shrink-0" />
          {t.scenario.lookProposed}
        </span>
      )}
    </button>
  );
}

function Retouch({ look, item, disabled, onChange }: { look: ScenarioLook; item: CatalogItem | undefined; disabled: boolean; onChange: (patch: Partial<LookPick>) => void }) {
  const { t } = useI18n();
  const base = item?.look ?? HOUSE;
  const mode = look.mode ?? base.home;
  const turn = (next: "dark" | "light"): void => onChange({ mode: item && next === base.home ? null : next, background: null });
  return (
    <>
      <SegmentedControl<"dark" | "light"> value={mode} onValueChange={turn} size="sm" disabled={disabled}>
        <SegmentedControlItem value="dark">
          <Moon className="size-3.5" />
          {t.scenario.dark}
        </SegmentedControlItem>
        <SegmentedControlItem value="light">
          <Sun className="size-3.5" />
          {t.scenario.light}
        </SegmentedControlItem>
      </SegmentedControl>
      <Swatch label={t.scenario.background} value={look.background} house={base.ground[mode]} disabled={disabled} onChange={(background) => onChange({ background })} />
      <Swatch label={t.scenario.accent} value={look.accent} house={base.accent[mode]} disabled={disabled} onChange={(accent) => onChange({ accent })} />
    </>
  );
}

export function LookPicker({
  look,
  state,
  items,
  disabled,
  onChange,
}: {
  look: ScenarioLook;
  state: ScenarioState["look"];
  items: readonly CatalogItem[];
  disabled: boolean;
  onChange: (patch: Partial<LookPick> | null) => void;
}) {
  const { t, locale } = useI18n();
  const current = items.find((item) => item.name === look.preset);
  const reason = look.preset !== null && look.preset === state.proposed ? state.why.split("\n")[0] : undefined;
  return (
    <div className="flex flex-col gap-3">
      <Heading>{t.scenario.look}</Heading>
      {state.deciding && (
        <p role="status" className="flex items-center gap-2 text-footnote text-muted-foreground">
          <Spinner className="size-3.5" />
          {t.scenario.lookDeciding}
        </p>
      )}
      <div role="group" aria-label={t.scenario.look} className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <LookCard key={item.id} item={item} chosen={item === current} proposed={item.name === state.proposed} disabled={disabled} onChoose={() => onChange({ preset: item.name as LookName })} />
        ))}
      </div>
      {current && <p className="text-footnote leading-relaxed text-foreground/80">{reason || (current.description[locale] ?? current.description.en)}</p>}
      {current?.look && (
        <a href={current.look.sheet} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-1.5 rounded-sm text-footnote text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <ExternalLink className="size-3 shrink-0" />
          {t.scenario.lookSheet}
        </a>
      )}
      <Retouch look={look} item={current} disabled={disabled} onChange={onChange} />
      {state.by === "person" && state.proposed !== null && (
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChange(null)}>
          <Undo2 />
          {t.scenario.lookBack}
        </Button>
      )}
    </div>
  );
}
