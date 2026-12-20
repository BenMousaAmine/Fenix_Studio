"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n/client";

const PERSON = (
  <>
    <circle cx="80" cy="34" r="11" />
    <path d="M58 78c0-16 10-25 22-25s22 9 22 25" />
  </>
);

const DRAWINGS: readonly { readonly id: "camera" | "distance" | "height" | "light" | "depth" | "microphone"; readonly drawing: ReactNode }[] = [
  {
    id: "camera",
    drawing: (
      <>
        <rect x="56" y="12" width="48" height="66" rx="8" />
        <rect x="62" y="18" width="18" height="18" rx="5" className="text-primary" />
        <circle cx="71" cy="27" r="4" className="text-primary" />
        <path d="M90 22h6" />
      </>
    ),
  },
  {
    id: "distance",
    drawing: (
      <>
        <circle cx="32" cy="34" r="9" />
        <path d="M15 74c0-14 8-22 17-22s17 8 17 22" />
        <rect x="126" y="28" width="12" height="24" rx="3" />
        <path d="M56 66h62M56 66l7-5M56 66l7 5M118 66l-7-5M118 66l-7 5" className="text-primary" />
      </>
    ),
  },
  {
    id: "height",
    drawing: (
      <>
        <circle cx="40" cy="34" r="11" />
        <path d="M18 78c0-16 10-25 22-25s22 9 22 25" />
        <rect x="116" y="22" width="12" height="24" rx="3" />
        <path d="M122 46v32M112 78h20" />
        <path d="M46 34h66" strokeDasharray="5 5" className="text-primary" />
      </>
    ),
  },
  {
    id: "light",
    drawing: (
      <>
        <rect x="10" y="12" width="30" height="46" rx="2" className="text-primary" />
        <path d="M25 12v46M10 35h30" className="text-primary" />
        <path d="M46 28l18 4M46 42l16-1" className="text-primary" />
        <g transform="translate(14 0)">{PERSON}</g>
      </>
    ),
  },
  {
    id: "depth",
    drawing: (
      <>
        <path d="M8 70l30-26h84l30 26" />
        <path d="M38 44V14h84v30" />
        <rect x="100" y="22" width="14" height="22" className="text-primary" />
        <g transform="translate(-14 4)">{PERSON}</g>
      </>
    ),
  },
  {
    id: "microphone",
    drawing: (
      <>
        {PERSON}
        <rect x="77" y="60" width="7" height="12" rx="3.5" className="fill-primary text-primary" />
        <path d="M112 56c4 4 4 12 0 16M120 50c8 8 8 20 0 28" className="text-primary" />
      </>
    ),
  },
];

export function FilmGuide() {
  const { t } = useI18n();
  return (
    <details className="rounded-2xl border border-border bg-card p-4">
      <summary className="cursor-pointer rounded-sm text-body-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{t.filming.title}</summary>
      <ol className="grid gap-4 pt-4 sm:grid-cols-2">
        {DRAWINGS.map(({ id, drawing }) => (
          <li key={id} className="flex gap-3">
            <svg viewBox="0 0 160 90" aria-hidden="true" className="h-16 w-28 shrink-0 rounded-lg bg-muted text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              {drawing}
            </svg>
            <span className="flex flex-col gap-0.5">
              <span className="text-caption font-medium">{t.filming.rules[id].name}</span>
              <span className="text-caption text-muted-foreground">{t.filming.rules[id].text}</span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
