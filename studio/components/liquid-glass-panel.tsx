"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Copy, Droplet, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLiquidGlass } from "@/hooks/use-liquid-glass";
import {
  buildLiquidGlassCss,
  defaultLiquidGlass,
  isDefaultLiquidGlass,
  liquidGlassAttributes,
  liquidGlassLimits,
  liquidGlassPresets,
  liquidGlassRefractions,
  liquidGlassScopes,
  liquidGlassWallpapers,
  type LiquidGlassLook,
  type LiquidGlassRefraction,
  type LiquidGlassScope,
  type LiquidGlassSettings,
} from "@/lib/liquid-glass";
import { canRefract, REFRACTION_BLOCKING_QUERIES } from "@/lib/refraction";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-footnote font-medium">{title}</p>
      {children}
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="flex flex-col">
        <span className="text-caption font-medium">{label}</span>
        <span className="text-caption text-muted-foreground">{hint}</span>
      </span>
      <Switch size="sm" checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function glassChip(look: LiquidGlassLook): CSSProperties {
  const specular = look.specular / 100;
  return {
    background: `color-mix(in oklch, var(--fenix-gray-1) ${look.tint}%, transparent)`,
    backdropFilter: `blur(${Math.round(look.blur / 2)}px) saturate(1.8)`,
    WebkitBackdropFilter: `blur(${Math.round(look.blur / 2)}px) saturate(1.8)`,
    boxShadow: `inset 1px 1px 0 oklch(1 0 0 / ${specular}), inset -1px -1px 0 oklch(1 0 0 / ${specular / 2}), 0 6px 14px -6px oklch(0 0 0 / 0.3)`,
  };
}

function useGlassNotice(settings: LiquidGlassSettings): string {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const root = document.documentElement;
    const blocked = root.dataset.transparency === "reduced" || REFRACTION_BLOCKING_QUERIES.some((query) => window.matchMedia(query).matches);
    if (blocked) setNotice("Your system asks for less transparency, so surfaces stay solid.");
    else if (settings.refraction !== "off" && !canRefract(root)) setNotice("Refraction needs a Chromium browser. Here the glass uses blur only.");
    else setNotice("");
  }, [settings.enabled, settings.refraction]);
  return notice;
}

function LiquidGlassPanel({ className }: { className?: string }) {
  const [glass, setGlass] = useLiquidGlass();
  const [copied, setCopied] = useState(false);
  const notice = useGlassNotice(glass);
  const css = buildLiquidGlassCss(glass);
  const single = (value: number | ReadonlyArray<number>) => (Array.isArray(value) ? (value[0] ?? 0) : (value as number));
  const tune = (patch: Partial<LiquidGlassSettings>) => setGlass({ ...patch, enabled: true });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(css);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div data-slot="liquid-glass-panel" className={cn("flex flex-col gap-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-body font-semibold">Liquid Glass</p>
          <p className="text-caption text-muted-foreground">Turns every page of the library into glass. Saved in this browser.</p>
        </div>
        <button type="button" onClick={() => setGlass(defaultLiquidGlass)} disabled={isDefaultLiquidGlass(glass)} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-caption text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40">
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>
      <label className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2.5">
        <span className="flex flex-col">
          <span className="text-footnote font-medium">Liquid Glass mode</span>
          <span className="text-caption text-muted-foreground">{glass.enabled ? "On across every page" : "Off, the library is solid"}</span>
        </span>
        <Switch checked={glass.enabled} onCheckedChange={(enabled: boolean) => setGlass({ enabled })} />
      </label>
      <Section title="Glass on">
        <SegmentedControl value={glass.scope} onValueChange={(value: LiquidGlassScope) => tune({ scope: value })} size="sm" aria-label="Glass on" className="w-full">
          {liquidGlassScopes.map((item) => (
            <SegmentedControlItem key={item.id} value={item.id} className="flex-1">
              {item.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <p className="text-caption text-muted-foreground">{glass.scope === "bars" ? "Like iOS and macOS: bars, menus and controls are glass, content stays calm and readable." : "Cards and panels turn into glass too."}</p>
      </Section>
      <Section title="Style">
        <div role="radiogroup" aria-label="Glass style" className="grid grid-cols-2 gap-2">
          {liquidGlassPresets.map((preset) => {
            const selected = glass.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => tune({ preset: preset.id, tint: preset.tint, blur: preset.blur, specular: preset.specular })}
                className="flex flex-col gap-1.5 rounded-xl p-1.5 text-left outline-none ring-1 ring-border transition-shadow hover:ring-fenix-gray-8 focus-visible:ring-2 focus-visible:ring-ring aria-checked:ring-2 aria-checked:ring-foreground"
              >
                <span aria-hidden="true" className="relative block h-12 overflow-hidden rounded-lg" style={{ background: `var(--lg-wallpaper-${glass.wallpaper})` }}>
                  <span className="absolute inset-x-3 inset-y-2.5 rounded-md" style={glassChip(preset)} />
                </span>
                <span className="px-1">
                  <span className="block text-caption font-medium">{preset.label}</span>
                  <span className="block text-caption text-muted-foreground">{preset.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Wallpaper">
        <div role="radiogroup" aria-label="Wallpaper" className="grid grid-cols-3 gap-2">
          {liquidGlassWallpapers.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={glass.wallpaper === item.id}
              onClick={() => tune({ wallpaper: item.id })}
              className="group flex flex-col items-center gap-1 rounded-lg text-caption text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-checked:text-foreground"
            >
              <span aria-hidden="true" className="h-11 w-full rounded-lg ring-1 ring-border transition-shadow group-aria-checked:ring-2 group-aria-checked:ring-foreground" style={{ background: `var(--lg-wallpaper-${item.id})` }} />
              {item.label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Material">
        <div className="grid grid-cols-[5.5rem_1fr_2.75rem] items-center gap-x-3 gap-y-3 text-caption">
          <span className="text-muted-foreground">Tint</span>
          <Slider value={glass.tint} {...liquidGlassLimits.tint} onValueChange={(value) => tune({ tint: single(value) })} aria-label="Tint" />
          <span className="text-right tabular-nums">{glass.tint}%</span>
          <span className="text-muted-foreground">Blur</span>
          <Slider value={glass.blur} {...liquidGlassLimits.blur} onValueChange={(value) => tune({ blur: single(value) })} aria-label="Blur" />
          <span className="text-right tabular-nums">{glass.blur}px</span>
          <span className="text-muted-foreground">Highlights</span>
          <Slider value={glass.specular} {...liquidGlassLimits.specular} onValueChange={(value) => tune({ specular: single(value) })} aria-label="Highlights" />
          <span className="text-right tabular-nums">{glass.specular}%</span>
        </div>
      </Section>
      <Section title="Refraction">
        <SegmentedControl value={glass.refraction} onValueChange={(value: LiquidGlassRefraction) => tune({ refraction: value })} size="sm" aria-label="Refraction" className="w-full">
          {liquidGlassRefractions.map((item) => (
            <SegmentedControlItem key={item.id} value={item.id} className="flex-1">
              {item.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <p className="text-caption text-muted-foreground">Bars, menus, popovers, dialogs and controls bend what is behind them at the edges.</p>
      </Section>
      <Section title="Layout">
        <div className="flex flex-col gap-3">
          <ToggleRow label="Glass controls" hint="Buttons, switches, sliders and fields" checked={glass.controls} onChange={(controls) => tune({ controls })} />
          <ToggleRow label="Floating bars" hint="Header and sidebars float over the page" checked={glass.floating} onChange={(floating) => tune({ floating })} />
          <ToggleRow label="Light follows the pointer" hint="A soft highlight moves across the glass" checked={glass.light} onChange={(light) => tune({ light })} />
        </div>
      </Section>
      {notice && <p className="rounded-lg bg-warning-soft px-3 py-2 text-caption text-warning-text">{notice}</p>}
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <button type="button" onClick={() => void copy()} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-footnote font-medium text-primary-foreground transition-opacity hover:opacity-90">
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? "CSS copied" : "Copy glass CSS"}
        </button>
        <p className="text-caption text-muted-foreground">
          Paste it after liquid-glass.css, then add <code className="break-all font-mono text-foreground">{liquidGlassAttributes(glass)}</code> to your <code className="font-mono text-foreground">&lt;html&gt;</code> tag.
        </p>
      </div>
    </div>
  );
}

function LiquidGlassCustomizer({ className, label = "Liquid Glass" }: { className?: string; label?: string }) {
  const [glass] = useLiquidGlass();
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${label} settings`}
        className={cn(
          "inline-flex h-8 items-center gap-2 rounded-full border border-border bg-card px-3 text-footnote font-medium shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
          glass.enabled && "border-transparent bg-primary text-primary-foreground hover:bg-primary/90",
          className,
        )}
      >
        <Droplet className={cn("size-3.5", glass.enabled ? "fill-current" : "text-muted-foreground")} aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[min(46rem,calc(100dvh-5rem))] w-[min(23rem,calc(100vw-2rem))] overflow-y-auto p-4">
        <LiquidGlassPanel />
      </PopoverContent>
    </Popover>
  );
}

export { LiquidGlassCustomizer, LiquidGlassPanel };
