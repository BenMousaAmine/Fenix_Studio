import type { Metadata } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import { Ambient } from "@/components/studio/ambient";
import { PlayerHost } from "@/components/studio/player-host";
import { SectionBar } from "@/components/studio/top-bar";
import { getLocale } from "@/lib/i18n/server";
import { projectShelf } from "@/lib/projects";
import "./globals.css";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono" });

export const metadata: Metadata = { title: "Fenix Studio" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, shelf] = await Promise.all([getLocale(), projectShelf()]);
  return (
    <html lang={locale} className={`dark ${sans.variable} ${mono.variable}`}>
      <body className="antialiased">
        <Providers locale={locale}>
          <Ambient first={shelf.find((item) => item.thumb)?.thumb ?? null} />
          <div className="relative flex min-h-dvh flex-col overflow-x-clip lg:h-dvh lg:overflow-hidden">
            <SectionBar />
            <main className="flex min-h-0 flex-1 flex-col">{children}</main>
          </div>
          <PlayerHost />
        </Providers>
      </body>
    </html>
  );
}
