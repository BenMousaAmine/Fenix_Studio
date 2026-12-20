"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import { Heading, Panel } from "@/components/studio/parts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { AgentEvent, CrewInfo } from "@/lib/types";
import { Crew } from "./crew";
import { Messages, tokens } from "./messages";

export function Director({ crew, sheets, events, running, onSend }: { crew: CrewInfo | null; sheets: string; events: readonly AgentEvent[]; running: boolean; onSend: (message: string) => Promise<boolean> }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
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

  const count = last?.kind === "result" && <span className="font-mono text-caption text-muted-foreground">{format(t.montage.tokens, { count: tokens(last.context) })}</span>;

  return (
    <Panel label={t.montage.director} side="left" className="flex max-h-[32rem] flex-col p-0 lg:max-h-none">
      <div className="shrink-0 px-4 pt-4 pb-2">
        <Heading aside={crew ? <Crew crew={crew} /> : count}>{t.montage.director}</Heading>
      </div>
      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3 [mask-image:linear-gradient(transparent,#000_1rem,#000_calc(100%-1rem),transparent)] [scrollbar-width:none]">
        <Messages events={events} running={running} images={null} sheets={sheets} working={t.montage.working} />
      </div>
      <div className="relative shrink-0 p-2.5">
        <Textarea
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKey}
          aria-label={t.montage.director}
          placeholder={t.montage.placeholder}
          disabled={running}
          className="resize-none bg-background/40 pr-11"
        />
        <Button size="icon-xs" onClick={() => void send(draft)} disabled={running || !draft.trim()} loading={sending} aria-label={t.montage.send} className="absolute right-5 bottom-5 rounded-full">
          <ArrowUp />
        </Button>
      </div>
    </Panel>
  );
}
