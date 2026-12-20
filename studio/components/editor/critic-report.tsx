"use client";

import type { ReactNode } from "react";
import { Wrench } from "lucide-react";
import { Subheading } from "@/components/studio/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { Critique, Judgement, ReviewIssue, ReviewReport } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clock } from "./time";

type Seek = (time: number) => void;

function useNames() {
  const { t } = useI18n();
  const owners: Readonly<Record<string, string>> = t.review.owners;
  const areas: Readonly<Record<string, string>> = t.review.areas;
  return { ownerName: (owner: string): string => owners[owner] ?? owner, areaName: (area: string): string => areas[area] ?? area };
}

export function issueText(t: Messages, issue: ReviewIssue): string {
  const template = (t.review.issues as Readonly<Record<string, string>>)[issue.code] ?? issue.code;
  return format(template, { value: issue.value, target: issue.target });
}

const toneOf = (value: number): "success" | "warning" | "danger" => (value >= 85 ? "success" : value >= 60 ? "warning" : "danger");

function Scores({ scores }: { scores: Readonly<Record<string, number>> }) {
  const { areaName } = useNames();
  return (
    <ul className="flex flex-col gap-2.5">
      {Object.entries(scores).map(([area, value]) => (
        <li key={area} className="grid grid-cols-[6.5rem_minmax(0,1fr)_1.75rem] items-center gap-3 text-footnote">
          <span className="truncate text-muted-foreground">{areaName(area)}</span>
          <Progress aria-label={areaName(area)} value={value} size="sm" tone={toneOf(value)} />
          <span className="text-right font-mono tabular-nums">{value}</span>
        </li>
      ))}
    </ul>
  );
}

function Defect({ block, at, owner, onSeek, note, action, children }: { block: boolean; at: number | null | undefined; owner: string | undefined; onSeek: Seek; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  const { ownerName } = useNames();
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-foreground/8">
      <span aria-hidden="true" className={cn("mt-1.5 size-2.5 rotate-45 rounded-[2px]", block ? "bg-destructive" : "bg-warning")} />
      <div className="flex min-w-0 flex-col gap-1.5 text-footnote leading-relaxed">
        {children}
        <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
          {at !== null && at !== undefined && (
            <button type="button" className="rounded-sm font-mono text-caption text-primary tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSeek(at)}>
              {clock(at)}
            </button>
          )}
          {owner && (
            <Badge variant="secondary" size="sm">
              {ownerName(owner)}
            </Badge>
          )}
          {note}
          {action}
        </span>
      </div>
    </li>
  );
}

function Issues({ issues, busy, onSeek, onFix }: { issues: readonly ReviewIssue[]; busy: boolean; onSeek: Seek; onFix: (issue: ReviewIssue) => void }) {
  const { t } = useI18n();
  return (
    <ul className="-mx-2 flex flex-col">
      {issues.map((issue, index) => (
        <Defect
          key={index}
          block={issue.level !== "warn"}
          at={issue.at}
          owner={issue.owner}
          onSeek={onSeek}
          note={issue.count !== undefined && issue.count > 1 && <span>{format(t.review.shots, { count: issue.count })}</span>}
          action={
            (issue.owner === undefined || issue.owner === "director") && (
              <Button size="xs" variant="secondary" className="ml-auto" disabled={busy} onClick={() => onFix(issue)}>
                <Wrench />
                {t.review.fix}
              </Button>
            )
          }
        >
          <span>{issueText(t, issue)}</span>
        </Defect>
      ))}
    </ul>
  );
}

function Eye({ critique, onSeek }: { critique: Critique; onSeek: Seek }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Subheading>{t.review.eye}</Subheading>
        <p className="text-body-sm leading-relaxed">{critique.summary}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Subheading>{t.review.blind}</Subheading>
        <p className="text-footnote leading-relaxed text-foreground/85">{critique.blind}</p>
        <Badge variant={critique.brief_match ? "success" : "secondary"} size="sm" className="w-fit">
          {critique.brief_match ? t.review.match : t.review.mismatch}
        </Badge>
      </div>
      <Scores scores={critique.scores} />
      <ul className="-mx-2 flex flex-col">
        {critique.defects.map((defect, index) => (
          <Defect key={index} block={defect.level !== "warn"} at={defect.at} owner={defect.owner} onSeek={onSeek}>
            <span>{defect.see}</span>
            {defect.change && (
              <span>
                <span className="text-muted-foreground">{t.review.change}: </span>
                {defect.change}
              </span>
            )}
          </Defect>
        ))}
      </ul>
    </section>
  );
}

function Verdict({ judgement }: { judgement: Judgement }) {
  const { t } = useI18n();
  const { ownerName } = useNames();
  if (judgement.sent.length + judgement.open.length + judgement.waiting.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5 text-footnote leading-relaxed">
      {judgement.sent.map((item, index) => (
        <li key={index}>
          {t.review.sentTo} <strong>{ownerName(item.owner)}</strong>: {item.defects.length}
        </li>
      ))}
      {judgement.open.length > 0 && (
        <li>
          {format(t.review.left, { rounds: judgement.rounds })}: {judgement.open.length}
        </li>
      )}
      {judgement.waiting.length > 0 && (
        <li className="text-muted-foreground">
          {t.review.waiting}: {[...new Set(judgement.waiting.map((item) => ownerName(item.owner)))].join(", ")} ({judgement.waiting.length})
        </li>
      )}
    </ul>
  );
}

export function CriticReport({ report, critique, judgement, busy, onSeek, onFix }: { report: ReviewReport; critique: Critique | null; judgement: Judgement | null; busy: boolean; onSeek: Seek; onFix: (issue: ReviewIssue) => void }) {
  return (
    <>
      <Scores scores={report.scores} />
      <Issues issues={report.issues} busy={busy} onSeek={onSeek} onFix={onFix} />
      {critique && <Eye critique={critique} onSeek={onSeek} />}
      {judgement && <Verdict judgement={judgement} />}
    </>
  );
}
