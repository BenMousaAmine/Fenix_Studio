"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { ClipsRow } from "@/components/studio/clips";
import { Panel, Stage, Subheading } from "@/components/studio/parts";
import { player } from "@/components/studio/player";
import { buildAddress, Screen, thumbAddress } from "@/components/studio/screen";
import { at, Marks, Row, Strip, type Mark } from "@/components/studio/strip";
import { Transport } from "@/components/studio/transport";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages } from "@/lib/i18n/messages";
import type { FinishState, ProjectState, ReviewComment, ReviewIssue, Timeline } from "@/lib/types";
import { Comments } from "./comments";
import { CriticReport, issueText } from "./critic-report";

type Tab = "critic" | "comments";
type Style = { readonly id: string; readonly name: string };

function marksOf(t: Messages, { review, critique }: FinishState): Mark[] {
  const issues = review?.issues.flatMap((issue) => (issue.at === undefined ? [] : [{ at: issue.at, title: issueText(t, issue), tone: issue.level ?? "block" }])) ?? [];
  const defects = critique?.defects.flatMap((defect) => (defect.at === null ? [] : [{ at: defect.at, title: defect.see, tone: defect.level }])) ?? [];
  return [...issues, ...defects];
}

function CommentsRow({ comments, duration }: { comments: readonly ReviewComment[]; duration: number }) {
  const { t } = useI18n();
  return (
    <Row name={t.montage.tracks.comments} height={24}>
      {comments.map((comment) => (
        <button
          key={comment.id}
          type="button"
          title={comment.text}
          onClick={() => player.seek(comment.at)}
          className={`absolute inset-y-0 z-[11] max-w-44 truncate rounded-md bg-fenix-white px-1.5 text-[12px] font-medium text-fenix-black outline-none focus-visible:ring-2 focus-visible:ring-ring ${comment.at > duration * 0.8 ? "-translate-x-full" : ""}`}
          style={{ left: at(comment.at, duration) }}
        >
          {comment.text}
        </button>
      ))}
    </Row>
  );
}

function Analyse({ styles, busy, running, onRun }: { styles: readonly Style[]; busy: boolean; running: boolean; onRun: (style: string | null) => void }) {
  const { t } = useI18n();
  const [style, setStyle] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {styles.length > 0 && (
        <div className="flex flex-col gap-2">
          <Subheading>{t.review.compareWith}</Subheading>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: null, name: t.review.none }, ...styles].map((item) => (
              <Button key={item.id ?? "none"} size="xs" aria-pressed={style === item.id} variant={style === item.id ? "soft" : "secondary"} onClick={() => setStyle(item.id)}>
                {item.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      <Button size="sm" className="w-fit" disabled={busy} loading={running} onClick={() => onRun(style)}>
        {!running && <Eye />}
        {running ? t.review.running : t.review.run}
      </Button>
    </div>
  );
}

export function Review({ state, timeline, styles, onChanged }: { state: ProjectState; timeline: Timeline; styles: readonly Style[]; onChanged: () => Promise<void> }) {
  const { t, locale } = useI18n();
  const { project, montage, finish } = state;
  const { review: report, comments } = finish;
  const busy = state.job?.status === "running";
  const [tab, setTab] = useState<Tab>("critic");

  const post = async (action: "comments" | "review" | "agent", body: unknown): Promise<boolean> => {
    const response = await fetch(`/api/projects/${project.id}/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) toast.error(await response.text());
    await onChanged();
    return response.ok;
  };
  const fix = (issue: ReviewIssue): void => void post("agent", { message: format(t.review.fixMessage, { issue: issueText(t, issue) }), locale });

  return (
    <>
      <Stage
        right={
          <Panel label={t.editor.modes.review} side="right" className="flex flex-col gap-5">
            <SegmentedControl<Tab> aria-label={t.editor.modes.review} size="sm" className="w-full shrink-0" value={tab} onValueChange={setTab}>
              <SegmentedControlItem value="critic">
                {t.review.critic}
                {report && <span className="font-mono tabular-nums">{report.score}</span>}
              </SegmentedControlItem>
              <SegmentedControlItem value="comments">
                {t.review.comments}
                {comments.length > 0 && <span className="font-mono tabular-nums">{comments.length}</span>}
              </SegmentedControlItem>
            </SegmentedControl>
            {tab === "critic" ? (
              <>
                <Analyse styles={project.kind === "footage" ? styles : []} busy={busy} running={busy && state.job?.kind === "review"} onRun={(style) => void post("review", { style, locale })} />
                {report ? (
                  <CriticReport report={report} critique={finish.critique} judgement={finish.judgement} busy={busy} onSeek={player.seek} onFix={fix} />
                ) : (
                  <p className="text-footnote leading-relaxed text-muted-foreground">{t.review.noReport}</p>
                )}
              </>
            ) : (
              <Comments
                comments={comments}
                busy={busy}
                working={busy && state.job?.kind === "agent"}
                onAdd={(time, text) => post("comments", { at: time, text })}
                onRemove={(id) => void post("comments", { remove: id })}
                onApply={() => void post("comments", { apply: true, locale, intro: t.review.applyIntro })}
                onSeek={player.seek}
              />
            )}
          </Panel>
        }
      >
        {montage.built && (
          <>
            <Screen src={buildAddress(project.id, montage.built)} poster={state.thumb ? thumbAddress(project.id) : null} className="w-[min(60vw,15rem)] rounded-[1.5rem] shadow-2xl ring-1 ring-white/15 lg:min-h-0 lg:w-auto lg:flex-1" />
            <Transport timeline={timeline} />
          </>
        )}
      </Stage>
      <Strip duration={timeline.duration} label={t.player.timeline}>
        <ClipsRow timeline={timeline} film={montage.film}>
          <Marks marks={marksOf(t, finish)} duration={timeline.duration} />
        </ClipsRow>
        {comments.length > 0 && <CommentsRow comments={comments} duration={timeline.duration} />}
      </Strip>
    </>
  );
}
