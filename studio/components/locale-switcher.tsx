"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useI18n } from "@/lib/i18n/client";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/lib/i18n/messages";

export function LocaleSwitcher() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (next: Locale): void => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  };
  return (
    <SegmentedControl<Locale> value={locale} onValueChange={choose} material="liquid" size="sm" aria-label={t.app.language} disabled={pending}>
      {LOCALES.map((code) => (
        <SegmentedControlItem key={code} value={code}>
          <span className="uppercase">{code}</span>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
