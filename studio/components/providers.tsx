"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { LensFilter } from "@/components/lens-filter";
import { LiquidGlassLens } from "@/components/liquid-glass-lens";
import { Toaster } from "@/components/ui/toast";
import { I18nProvider } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/messages";

export function Providers({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider locale={locale}>
        {children}
        <Toaster />
        <LensFilter />
        <LiquidGlassLens />
      </I18nProvider>
    </ThemeProvider>
  );
}
