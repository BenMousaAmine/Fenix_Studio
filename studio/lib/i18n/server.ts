import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, LOCALES, MESSAGES, type Locale, type Messages } from "./messages";

export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  const accepted = (await headers()).get("accept-language") ?? "";
  const preferred = accepted
    .split(",")
    .map((part) => part.trim().slice(0, 2).toLowerCase())
    .find((code) => LOCALES.some((locale) => locale === code));
  return isLocale(preferred) ? preferred : DEFAULT_LOCALE;
}

export async function getMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await getLocale();
  return { locale, t: MESSAGES[locale] };
}
