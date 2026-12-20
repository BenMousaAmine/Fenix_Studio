"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/lib/i18n/client";
import type { ProjectState } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PrepareProgress({ steps }: { steps: ProjectState["prepare"] }) {
  const { t } = useI18n();
  const done = steps.filter((step) => step.done).length;
  const current = steps.findIndex((step) => !step.done);
  return (
    <section data-material="frosted-thick" className="flex w-full max-w-xl flex-col gap-5 rounded-2xl p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-title-sm">{t.prepare.title}</h2>
        <p className="text-body-sm text-muted-foreground">{t.prepare.subtitle}</p>
      </div>
      <Progress value={Math.round((done / steps.length) * 100)} />
      <ul className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={step.step} className="flex items-center gap-3 text-body-sm">
            {step.done ? (
              <CheckCircle2 className="size-5 text-success-text" />
            ) : i === current ? (
              <Spinner className="size-5" />
            ) : (
              <Circle className="size-5 text-muted-foreground" />
            )}
            <span className={cn(!step.done && i !== current && "text-muted-foreground")}>{t.prepare.steps[step.step]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
