"use client";

import { Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { CrewInfo, CrewRole, CrewStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { tokens } from "./messages";

const DOT: Record<CrewStatus, string> = {
  idle: "bg-muted-foreground/40",
  running: "animate-pulse bg-primary",
  done: "bg-success",
  failed: "bg-destructive",
};

function span(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const spent = (role: CrewRole): number => role.input + role.output;

export function CrewRow({ crew }: { crew: CrewInfo }) {
  const { t } = useI18n();
  const labels = t.montage.crew;
  const names: Readonly<Record<string, string>> = labels.roles;
  const total = crew.roles.reduce((sum, role) => sum + spent(role), 0);
  const seconds = crew.roles.reduce((sum, role) => sum + role.seconds, 0);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2">
      <h2 className="flex items-center gap-2 pr-1 text-body-sm font-semibold">
        <Users className="size-4 text-primary" />
        {labels.title}
      </h2>
      {crew.roles.map((role) => (
        <Popover key={role.id}>
          <PopoverTrigger className="inline-flex h-8 items-center gap-2 rounded-full border border-border px-3 text-caption outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className={cn("size-2 rounded-full", DOT[role.status])} />
            <span className="font-medium">{names[role.id] ?? role.id}</span>
            <span className="text-muted-foreground">{role.runs > 0 ? format(labels.cost, { tokens: tokens(spent(role)), time: span(role.seconds) }) : labels.status[role.status]}</span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{names[role.id] ?? role.id}</span>
              <span className="text-caption text-muted-foreground">
                {labels.status[role.status]}
                {role.model ? ` · ${role.model}` : ""}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-caption tabular-nums">
              <dt className="font-sans text-muted-foreground">{labels.turns}</dt>
              <dd className="text-right">{role.runs}</dd>
              <dt className="font-sans text-muted-foreground">{labels.time}</dt>
              <dd className="text-right">{span(role.seconds)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.first}</dt>
              <dd className="text-right">{role.first === null ? "–" : tokens(role.first)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.context}</dt>
              <dd className="text-right">{tokens(role.context)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.input}</dt>
              <dd className="text-right">{tokens(role.input)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.cached}</dt>
              <dd className="text-right">{tokens(role.cached)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.output}</dt>
              <dd className="text-right">{tokens(role.output)}</dd>
              <dt className="font-sans text-muted-foreground">{labels.price}</dt>
              <dd className="text-right">${role.cost.toFixed(2)}</dd>
            </dl>
            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <h3 className="text-caption font-medium text-muted-foreground">{labels.notes}</h3>
              <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-caption">{role.notes ?? labels.noNotes}</p>
            </div>
          </PopoverContent>
        </Popover>
      ))}
      {total > 0 && <span className="ml-auto font-mono text-caption text-muted-foreground tabular-nums">{format(labels.total, { tokens: tokens(total), time: span(seconds) })}</span>}
    </div>
  );
}
