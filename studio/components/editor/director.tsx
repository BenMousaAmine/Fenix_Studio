"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SendHorizonal, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { AgentEvent } from "@/lib/types";
import { Messages, tokens } from "./messages";

export function Director({ sheets, events, running, onSend }: { sheets: string; events: readonly AgentEvent[]; running: boolean; onSend: (message: string) => Promise<boolean> }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [events.length, running]);

  const send = async (message: string): Promise<void> => {
    if (!message.trim() || running || sending) return;
    setSending(true);
    const ok = await onSend(message.trim());
    setSending(false);
    if (ok) setDraft("");
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send(draft);
    }
  };

  const last = [...events].reverse().find((event) => event.kind === "result");

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="flex items-center gap-2 text-body-sm font-semibold">
          <Wand2 className="size-4 text-primary" />
          {t.montage.director}
        </h2>
        {last?.kind === "result" && <span className="font-mono text-caption text-muted-foreground">{format(t.montage.tokens, { count: tokens(last.context) })}</span>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3">
        <Messages events={events} running={running} images={null} sheets={sheets} working={t.montage.working} />
        <div ref={end} />
      </div>
      <div className="flex items-end gap-2 border-t border-border p-3">
        <Textarea
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKey}
          placeholder={t.montage.placeholder}
          disabled={running}
          className="min-h-0 resize-none"
        />
        <Button size="icon" onClick={() => void send(draft)} disabled={running || !draft.trim()} loading={sending} aria-label={t.montage.send}>
          <SendHorizonal />
        </Button>
      </div>
    </section>
  );
}
