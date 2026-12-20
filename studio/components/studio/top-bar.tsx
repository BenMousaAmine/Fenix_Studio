"use client";

import { useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Plus, Settings2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n/client";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/lib/i18n/messages";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

const LANGUAGES: Readonly<Record<Locale, string>> = { en: "English", it: "Italiano", fr: "Français" };

export function TopBar({ left, center, right }: { left: ReactNode; center: ReactNode; right: ReactNode }) {
  return (
    <header className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-1 items-center gap-1">{left}</div>
      <div className="order-last w-full overflow-x-auto [scrollbar-width:none] lg:order-none lg:w-auto lg:overflow-visible">{center}</div>
      <div className="flex items-center justify-end gap-1.5">{right}</div>
    </header>
  );
}

function Mark() {
  return (
    <span aria-hidden="true" className="grid h-6 w-7 grid-cols-[2fr_5fr_3fr] gap-[2px]">
      <span className="rounded-[3px] bg-foreground/35" />
      <span className="rounded-[3px] bg-primary" />
      <span className="rounded-[3px] bg-foreground/75" />
    </span>
  );
}

export function Preferences() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (next: Locale): void => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t.app.preferences} disabled={pending} className="text-muted-foreground" />}>
        <Settings2 />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t.app.language}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={locale} onValueChange={(next) => choose(next as Locale)}>
            {LOCALES.map((code) => (
              <DropdownMenuRadioItem closeOnClick key={code} value={code}>
                {LANGUAGES[code]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NewVideoLink({ variant, compact = false }: { variant: "primary" | "secondary"; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <Link href="/new" data-slot="button" data-variant={variant} className={buttonVariants({ size: "sm", variant })}>
      <Plus />
      <span className={cn(compact && "max-sm:sr-only")}>{t.app.newVideo}</span>
    </Link>
  );
}

function Sections({ path }: { path: string }) {
  const { t } = useI18n();
  const sections = [
    { href: "/", label: t.app.projects, active: path === "/" },
    { href: "/explore", label: t.app.explore, active: path.startsWith("/explore") },
    { href: "/styles", label: t.app.styles, active: path.startsWith("/styles") },
  ];
  return (
    <nav aria-label={t.app.sections} data-material="liquid-regular" className="inline-grid h-8 w-fit auto-cols-fr grid-flow-col gap-0.5 rounded-xl p-0.5 text-footnote font-medium">
      {sections.map(({ href, label, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active ? "page" : undefined}
          className={cn("relative inline-flex items-center justify-center rounded-[calc(var(--radius-xl)-2px)] px-3.5 whitespace-nowrap outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50", active ? "text-foreground" : "text-muted-foreground")}
        >
          {active && <motion.span layoutId="section" transition={spring.snappy} aria-hidden="true" className="absolute inset-0 rounded-[inherit] bg-card/70 shadow-sm ring-1 ring-[var(--fenix-material-rim)]" />}
          <span className="relative">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function SectionBar() {
  const { t } = useI18n();
  const path = usePathname();
  if (path.startsWith("/projects/")) return null;
  return (
    <TopBar
      left={
        <Link href="/" className="flex items-center gap-2 rounded-md px-1.5 text-body-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Mark />
          {t.app.name}
        </Link>
      }
      center={<Sections path={path} />}
      right={
        <>
          <Preferences />
          {path !== "/new" && <NewVideoLink variant={path === "/" ? "secondary" : "primary"} />}
        </>
      }
    />
  );
}
