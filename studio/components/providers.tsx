"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/messages";

export function Providers({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider locale={locale}>
        <TooltipProvider>
          {children}
          <Toaster position="top-right" offset={{ top: 60, right: 12 }} mobileOffset={{ top: 60 }} />
        </TooltipProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
