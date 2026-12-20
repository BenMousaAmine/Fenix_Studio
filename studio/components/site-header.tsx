"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Clapperboard, Monitor, Moon, Plus, Sun } from "lucide-react";
import { LiquidGlassCustomizer } from "@/components/liquid-glass-panel";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { buttonVariants } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useI18n } from "@/lib/i18n/client";

type ThemeChoice = "light" | "dark" | "system";

const THEMES: readonly { value: ThemeChoice; icon: typeof Sun }[] = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
];

function ThemeSwitch() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current: ThemeChoice = mounted && (theme === "light" || theme === "dark") ? theme : "system";
  return (
    <SegmentedControl<ThemeChoice> value={current} onValueChange={setTheme} material="liquid" size="sm">
      {THEMES.map(({ value, icon: Icon }) => (
        <SegmentedControlItem key={value} value={value} aria-label={t.app.theme[value]}>
          <Icon className="size-3.5" />
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function SiteHeader() {
  const { t } = useI18n();
  return (
    <div className="sticky top-3 z-40 px-4">
      <header data-slot="site-header" className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 rounded-2xl border border-border px-4 shadow-sm">
        <Link href="/" className="flex items-center gap-2 text-body-sm font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Clapperboard className="size-4" />
          </span>
          <span className="hidden sm:inline">{t.app.name}</span>
        </Link>
        <nav className="flex items-center text-body-sm">
          <Link href="/" className="rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
            {t.app.projects}
          </Link>
          <Link href="/explore" className="rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
            {t.app.explore}
          </Link>
          <Link href="/styles" className="rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
            {t.app.styles}
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LiquidGlassCustomizer />
          <LocaleSwitcher />
          <ThemeSwitch />
          <Link href="/new" data-slot="button" data-variant="primary" className={buttonVariants({ size: "sm" })}>
            <Plus />
            {t.app.newVideo}
          </Link>
        </div>
      </header>
    </div>
  );
}
