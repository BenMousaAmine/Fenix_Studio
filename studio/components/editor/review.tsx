"use client";

import { useRef, useState } from "react";
import { MessageSquarePlus, Send, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { ProjectState, ReviewIssue } from "@/lib/types";
import { HfPlayer, type PlayerHandle } from "./hf-player";
import { PlanTimeline } from "./plan-timeline";
import { clock } from "./time";

type IssueCode = keyof Messages["review"]["issues"];

export function Review({ state, styles, onChanged }: { state: ProjectState; styles: readonly { id: string; name: string }[]; onChanged: () => Promise<void> }) {
  const { t, locale } = useI18n();
  const { project, montage, finish } = state;
  const busy = state.job?.status === "running";
  const reviewing = busy && state.job?.kind === "review";
  const player = useRef<PlayerHandle>(null);
  const [time, setTime] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [style, setStyle] = useState<string | null>(null);

  const post = async (url: string, body: unknown): Promise<boolean> => {
    const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) toast.error(await response.text());
    await onChanged();
    return response.ok;
  };

  const issueText = (issue: ReviewIssue): string => {
    const template = (t.review.issues as Record<string, string>)[issue.code as IssueCode] ?? issue.code;
    return format(template, { value: issue.value, target: issue.target });
  };

  const comment = async (): Promise<void> => {
    if (!draft.trim()) return;
    if (await post(`/api/projects/${project.id}/comments`, { at: Math.round(time * 100) / 100, text: draft.trim() })) setDraft("");
  };

  const seek = (at: number): void => {
    player.current?.seek(at);
    setTime(at);
  };

  const owners: Readonly<Record<string, string>> = t.review.owners;
  const areas: Readonly<Record<string, string>> = t.review.areas;
  const ownerName = (owner: string): string => owners[owner] ?? owner;
  const dot = (level: "block" | "warn" | undefined): string => (level === "warn" ? "mt-1.5 size-2 shrink-0 rounded-full bg-warning" : "mt-1.5 size-2 shrink-0 rounded-full bg-destructive");
  const tone = (value: number): string => (value >= 85 ? "font-mono text-body-sm font-semibold text-success-text" : value >= 60 ? "font-mono text-body-sm font-semibold text-warning-text" : "font-mono text-body-sm font-semibold text-danger-text");
  const moment = (at: number | null | undefined) =>
    at === null || at === undefined ? null : (
      <button type="button" className="font-mono text-caption text-primary tabular-nums" onClick={() => seek(at)}>
        {clock(at)}
      </button>
    );
  const critique = finish.critique;
  const judgement = finish.judgement;
  const open = finish.comments.filter((item) => item.status === "open");
  const report = finish.review;

  return (
    <>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(320px,400px)] gap-3">
        <section className="flex min-h-0 flex-col items-center justify-center rounded-2xl border border-border bg-card p-3">
          {montage.built && (
            <div className="aspect-[9/16] h-full max-w-full overflow-hidden rounded-xl bg-black shadow-lg">
              <HfPlayer ref={player} src={`/api/projects/${project.id}/files/build/index.html?v=${montage.built}`} onTime={setTime} />
            </div>
          )}
        </section>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-body-sm font-semibold">
                <ShieldCheck className="size-4 text-primary" />
                {t.review.critic}
              </h2>
              {report && <span className="font-mono text-title-sm font-semibold tabular-nums">{report.score}</span>}
            </div>
            {styles.length > 0 && project.kind === "footage" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-caption text-muted-foreground">{t.review.compareWith}</span>
                {[{ id: null, name: t.review.none }, ...styles].map((item) => (
                  <Button key={item.id ?? "none"} size="xs" variant={style === item.id ? "primary" : "outline"} onClick={() => setStyle(item.id)}>
                    {item.name}
                  </Button>
                ))}
              </div>
            )}
            <Button size="sm" className="w-fit" disabled={busy} loading={reviewing} onClick={() => void post(`/api/projects/${project.id}/review`, { style, locale })}>
              {reviewing ? t.review.running : t.review.run}
            </Button>
            {report ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(report.scores).map(([area, value]) => (
                    <div key={area} className="flex flex-col gap-0.5 rounded-xl bg-muted/60 px-3 py-2">
                      <span className="text-caption text-muted-foreground">{areas[area] ?? area}</span>
                      <span className={tone(value)}>{value}</span>
                    </div>
                  ))}
                </div>
                {report.issues.map((issue, i) => (
                  <div key={i} className="flex items-start justify-between gap-2 rounded-xl border border-border p-2.5">
                    <span className={dot(issue.level)} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-caption">{issueText(issue)}</span>
                      <span className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                        {moment(issue.at)}
                        {issue.owner && <Badge variant="secondary" size="sm">{ownerName(issue.owner)}</Badge>}
                        {issue.count !== undefined && issue.count > 1 && <span>{format(t.review.shots, { count: issue.count })}</span>}
                      </span>
                    </div>
                    {(issue.owner === undefined || issue.owner === "director") && (
                      <Button size="xs" variant="outline" disabled={busy} onClick={() => void post(`/api/projects/${project.id}/agent`, { message: format(t.review.fixMessage, { issue: issueText(issue) }), locale })}>
                        <Wrench />
                        {t.review.fix}
                      </Button>
                    )}
                  </div>
                ))}
                {critique && (
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    <h3 className="text-caption font-medium text-muted-foreground">{t.review.eye}</h3>
                    <p className="text-body-sm">{critique.summary}</p>
                    <div className="flex flex-col gap-1 rounded-xl bg-muted/60 px-3 py-2">
                      <span className="text-caption text-muted-foreground">{t.review.blind}</span>
                      <span className="text-caption">{critique.blind}</span>
                      <Badge variant={critique.brief_match ? "success" : "secondary"} size="sm" className="w-fit">
                        {critique.brief_match ? t.review.match : t.review.mismatch}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(critique.scores).map(([area, value]) => (
                        <div key={area} className="flex flex-col gap-0.5 rounded-xl bg-muted/60 px-3 py-2">
                          <span className="text-caption text-muted-foreground">{areas[area] ?? area}</span>
                          <span className={tone(value)}>{value}</span>
                        </div>
                      ))}
                    </div>
                    {critique.defects.map((defect, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
                        <span className={dot(defect.level)} />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="text-caption">{defect.see}</span>
                          {defect.change && (
                            <span className="text-caption text-muted-foreground">
                              {t.review.change}: {defect.change}
                            </span>
                          )}
                          <span className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                            {moment(defect.at)}
                            <Badge variant="secondary" size="sm">{ownerName(defect.owner)}</Badge>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {judgement && judgement.sent.length + judgement.open.length + judgement.waiting.length > 0 && (
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    {judgement.sent.map((item, i) => (
                      <span key={i} className="text-caption">
                        {t.review.sentTo} <strong>{ownerName(item.owner)}</strong>: {item.defects.length}
                      </span>
                    ))}
                    {judgement.open.length > 0 && (
                      <span className="text-caption">
                        {format(t.review.left, { rounds: judgement.rounds })}: {judgement.open.length}
                      </span>
                    )}
                    {judgement.waiting.length > 0 && (
                      <span className="text-caption text-muted-foreground">
                        {t.review.waiting}: {[...new Set(judgement.waiting.map((item) => ownerName(item.owner)))].join(", ")} ({judgement.waiting.length})
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="text-caption text-muted-foreground">{t.review.noReport}</p>
            )}
          </section>
          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-body-sm font-semibold">
              <MessageSquarePlus className="size-4 text-primary" />
              {t.review.comments}
            </h2>
            <div className="flex flex-col gap-2">
              <Textarea rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t.review.placeholder} />
              <Button size="sm" className="w-fit" onClick={() => void comment()} disabled={!draft.trim()}>
                <MessageSquarePlus />
                {t.review.add} · {clock(time)}
              </Button>
            </div>
            {finish.comments.length === 0 && <p className="text-caption text-muted-foreground">{t.review.noComments}</p>}
            {finish.comments.map((item) => (
              <div key={item.id} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
                <button type="button" className="font-mono text-caption text-primary tabular-nums" onClick={() => seek(item.at)}>
                  {clock(item.at)}
                </button>
                <span className="flex-1 text-caption">{item.text}</span>
                {item.status === "sent" ? (
                  <Badge variant="success" size="sm">
                    {t.review.sent}
                  </Badge>
                ) : (
                  <button type="button" aria-label="remove" onClick={() => void post(`/api/projects/${project.id}/comments`, { remove: item.id })}>
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </button>
                )}
              </div>
            ))}
            {open.length > 0 && (
              <Button size="sm" disabled={busy} onClick={() => void post(`/api/projects/${project.id}/comments`, { apply: true, locale, intro: t.review.applyIntro })}>
                <Send />
                {t.review.apply} ({open.length})
              </Button>
            )}
            {busy && state.job?.kind === "agent" && (
              <span className="flex items-center gap-2 text-caption text-muted-foreground">
                <Spinner className="size-3.5" />
                {t.montage.working}
              </span>
            )}
          </section>
        </div>
      </div>
      {montage.timeline && (
        <PlanTimeline timeline={montage.timeline} time={time} selected={selected} onSeek={seek} onSelect={setSelected} markers={finish.comments.map((item) => item.at)} />
      )}
    </>
  );
}
