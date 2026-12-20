"use client";

import { useState } from "react";
import { MessageSquarePlus, Send, Trash2 } from "lucide-react";
import { useAtTime } from "@/components/studio/player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import type { ReviewComment } from "@/lib/types";
import { clock } from "./time";

function Writer({ onAdd }: { onAdd: (at: number, text: string) => Promise<boolean> }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const time = useAtTime((now) => Math.round(now * 100) / 100);
  const add = async (): Promise<void> => {
    if (draft.trim() && (await onAdd(time, draft.trim()))) setDraft("");
  };
  return (
    <div className="flex flex-col gap-2">
      <Textarea rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label={t.review.comments} placeholder={t.review.placeholder} className="resize-none bg-background/40" />
      <Button size="sm" className="w-fit tabular-nums" onClick={() => void add()} disabled={!draft.trim()}>
        <MessageSquarePlus />
        {t.review.add} · {clock(time)}
      </Button>
    </div>
  );
}

function CommentRow({ comment, onSeek, onRemove }: { comment: ReviewComment; onSeek: (time: number) => void; onRemove: () => void }) {
  const { t } = useI18n();
  return (
    <li className="flex items-start gap-3 rounded-xl px-2 py-2 text-footnote leading-relaxed transition-colors hover:bg-foreground/8">
      <button type="button" className="rounded-sm pt-px font-mono text-caption text-primary tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSeek(comment.at)}>
        {clock(comment.at)}
      </button>
      <span className="min-w-0 flex-1 wrap-anywhere">{comment.text}</span>
      {comment.status === "sent" ? (
        <Badge variant="success" size="sm">
          {t.review.sent}
        </Badge>
      ) : (
        <Button size="icon-xs" variant="ghost" aria-label={t.scenario.remove} onClick={onRemove} className="text-muted-foreground">
          <Trash2 />
        </Button>
      )}
    </li>
  );
}

export function Comments({ comments, busy, working, onAdd, onRemove, onApply, onSeek }: { comments: readonly ReviewComment[]; busy: boolean; working: boolean; onAdd: (at: number, text: string) => Promise<boolean>; onRemove: (id: string) => void; onApply: () => void; onSeek: (time: number) => void }) {
  const { t } = useI18n();
  const open = comments.filter((item) => item.status === "open").length;
  return (
    <>
      <Writer onAdd={onAdd} />
      {comments.length === 0 && <p className="text-footnote leading-relaxed text-muted-foreground">{t.review.noComments}</p>}
      <ul className="-mx-2 flex flex-col">
        {comments.map((comment) => (
          <CommentRow key={comment.id} comment={comment} onSeek={onSeek} onRemove={() => onRemove(comment.id)} />
        ))}
      </ul>
      {open > 0 && (
        <Button size="sm" disabled={busy} onClick={onApply}>
          <Send />
          {t.review.apply} ({open})
        </Button>
      )}
      {working && (
        <span className="flex items-center gap-2 text-footnote text-muted-foreground">
          <Spinner className="size-3.5" />
          {t.montage.working}
        </span>
      )}
    </>
  );
}
