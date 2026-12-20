"use client";

import { AlertTriangle, CheckCircle2, Eye, FileText, Globe, Hammer, PencilLine, Search, ShieldCheck, Sparkles } from "lucide-react";
import { WritingLoader } from "@/components/loaders/writing-loader";
import { useI18n } from "@/lib/i18n/client";
import { format, type Messages as Texts } from "@/lib/i18n/messages";
import type { AgentEvent } from "@/lib/types";

type ToolKind = keyof Texts["montage"]["tools"];

function toolKind(name: string, detail: string): ToolKind {
  if (name === "Read") return "read";
  if (name === "Edit") return "edit";
  if (name === "Write") return "write";
  if (name === "WebSearch") return "web";
  if (name === "Glob" || name === "Grep") return "search";
  if (name === "Bash" && detail.includes(" look ")) return "look";
  if (name === "Bash" && detail.includes(" check")) return "check";
  if (name === "Bash" && detail.includes(" build")) return "build";
  return "other";
}

const ICONS = { read: FileText, edit: PencilLine, write: PencilLine, build: Hammer, check: ShieldCheck, look: Eye, search: Search, web: Globe, other: Sparkles } as const;

export function tokens(count: number): string {
  return count >= 1000 ? `${Math.round(count / 1000)}k` : String(count);
}

export function Messages({ events, running, images, sheets, working }: { events: readonly AgentEvent[]; running: boolean; images: string | null; sheets?: string; working: string }) {
  const { t } = useI18n();
  return (
    <>
      {events.map((event, i) => {
        if (event.kind === "user") {
          return (
            <div key={i} className="flex max-w-[88%] flex-col gap-2 self-end rounded-xl bg-primary px-3 py-2 text-footnote leading-[1.45] wrap-anywhere whitespace-pre-wrap text-primary-foreground">
              {images && event.images && (
                <span className="flex flex-wrap gap-1.5">
                  {event.images.map((name) => (
                    <img key={name} src={`${images}/${name}`} alt="" className="size-16 rounded-lg object-cover" />
                  ))}
                </span>
              )}
              {event.text}
            </div>
          );
        }
        if (event.kind === "text") {
          return (
            <div key={i} className="max-w-[94%] rounded-xl bg-foreground/10 px-3 py-2 text-footnote leading-[1.45] wrap-anywhere whitespace-pre-wrap">
              {event.text}
            </div>
          );
        }
        if (event.kind === "tool") {
          const kind = toolKind(event.name, event.detail);
          const Icon = ICONS[kind];
          if (event.sheet && sheets) {
            return (
              <a key={i} href={`${sheets}/${event.sheet}`} target="_blank" rel="noreferrer" className="max-w-[94%] shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10 transition-shadow hover:ring-primary" title={t.montage.seen}>
                <img src={`${sheets}/${event.sheet}`} alt={t.montage.seen} className="block w-full" />
              </a>
            );
          }
          return (
            <div key={i} className="flex items-center gap-2 px-1 text-caption text-muted-foreground">
              <Icon className="size-3.5 shrink-0" />
              <span className="shrink-0 font-medium text-foreground/80">{t.montage.tools[kind]}</span>
              <span className="truncate font-mono">{event.detail}</span>
            </div>
          );
        }
        if (event.kind === "result") {
          return (
            <div key={i} className="flex items-center gap-2 px-1 text-caption text-muted-foreground">
              {event.ok ? <CheckCircle2 className="size-3.5 text-success-text" /> : <AlertTriangle className="size-3.5 text-danger-text" />}
              {event.ok ? t.montage.done : t.montage.failed} · {format(t.montage.tokens, { count: tokens(event.context) })}
            </div>
          );
        }
        return (
          <div key={i} className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-caption text-danger-text">
            <AlertTriangle className="size-3.5" />
            {event.text}
          </div>
        );
      })}
      {running && (
        <div className="self-center py-2 [--loader-size:6.5rem]">
          <WritingLoader label={working} />
        </div>
      )}
    </>
  );
}
