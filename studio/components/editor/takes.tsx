"use client";

import { CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import type { TakeAdvice } from "@/lib/types";

const ORDER = { redo: 0, fair: 1, good: 2 } as const;

function TakeLine({ advice }: { advice: TakeAdvice }) {
  const { t } = useI18n();
  const Icon = advice.verdict === "redo" ? TriangleAlert : Info;
  const text = t.takes.topics[advice.id];
  return (
    <li className="flex items-start gap-2 text-caption">
      <Icon className={advice.verdict === "redo" ? "mt-0.5 size-3.5 shrink-0 text-danger-text" : "mt-0.5 size-3.5 shrink-0 text-muted-foreground"} />
      <span className="flex flex-col">
        <span className="font-medium">
          {text.name}: {t.takes.verdicts[advice.verdict]}
        </span>
        <span className="text-muted-foreground">{text.advice}</span>
      </span>
    </li>
  );
}

export function Takes({ advice }: { advice: readonly TakeAdvice[] }) {
  const { t } = useI18n();
  if (advice.length === 0) return null;
  const weak = advice.filter((item) => item.verdict !== "good").toSorted((a, b) => ORDER[a.verdict] - ORDER[b.verdict]);
  return (
    <details className="border-b border-border px-4 py-3" open={weak.some((item) => item.verdict === "redo")}>
      <summary className="cursor-pointer rounded-sm text-body-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{t.takes.title}</summary>
      {weak.length === 0 ? (
        <p className="flex items-center gap-2 pt-2 text-caption text-muted-foreground">
          <CheckCircle2 className="size-3.5 text-success" />
          {t.takes.good}
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5 pt-2.5">
          {weak.map((item) => (
            <TakeLine key={item.id} advice={item} />
          ))}
        </ul>
      )}
    </details>
  );
}
