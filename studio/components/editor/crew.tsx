"use client";

import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/lib/i18n/client";
import { format } from "@/lib/i18n/messages";
import type { CrewInfo, CrewRole, CrewStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { tokens } from "./messages";

const DOT: Record<CrewStatus, string> = {
  idle: "bg-foreground/30",
  running: "animate-pulse bg-primary",
  done: "bg-success",
  failed: "bg-destructive",
};

function span(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const spent = (role: CrewRole): number => role.input + role.output;

function Figures({ role }: { role: CrewRole }) {
  const { t } = useI18n();
  const labels = t.montage.crew;
  const rows: readonly (readonly [string, string])[] = [
    [labels.turns, String(role.runs)],
    [labels.time, span(role.seconds)],
    [labels.first, role.first === null ? "–" : tokens(role.first)],
    [labels.context, tokens(role.context)],
    [labels.input, tokens(role.input)],
    [labels.cached, tokens(role.cached)],
    [labels.output, tokens(role.output)],
    [labels.price, `$${role.cost.toFixed(2)}`],
  ];
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-footnote">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-mono tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Member({ role }: { role: CrewRole }) {
  const { t } = useI18n();
  const labels = t.montage.crew;
  const names: Readonly<Record<string, string>> = labels.roles;
  return (
    <details name="crew" className="group">
      <summary className="-mx-2 grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 rounded-lg px-2 py-1.5 outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className={cn("size-2 rounded-full", DOT[role.status])} />
        <span className="text-body-sm font-medium">{names[role.id] ?? role.id}</span>
        <span className="font-mono text-caption text-muted-foreground tabular-nums">{role.runs > 0 ? format(labels.cost, { tokens: tokens(spent(role)), time: span(role.seconds) }) : labels.status[role.status]}</span>
        <ChevronDown className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 pt-2 pb-3 pl-4.5">
        <p className="text-footnote text-muted-foreground">
          {labels.status[role.status]}
          {role.model ? ` · ${role.model}` : ""}
        </p>
        <Figures role={role} />
        <div className="flex flex-col gap-1">
          <h3 className="text-footnote text-muted-foreground">{labels.notes}</h3>
          <p className="max-h-48 overflow-y-auto text-footnote leading-relaxed whitespace-pre-wrap [scrollbar-width:thin]">{role.notes ?? labels.noNotes}</p>
        </div>
      </div>
    </details>
  );
}

export function Crew({ crew }: { crew: CrewInfo }) {
  const { t } = useI18n();
  const labels = t.montage.crew;
  const total = crew.roles.reduce((sum, role) => sum + spent(role), 0);
  const seconds = crew.roles.reduce((sum, role) => sum + role.seconds, 0);
  return (
    <Popover>
      <PopoverTrigger render={<Button size="xs" variant="ghost" />}>
        <span aria-hidden="true" className="flex gap-1">
          {crew.roles.map((role) => (
            <span key={role.id} className={cn("size-2 rounded-full", DOT[role.status])} />
          ))}
        </span>
        {labels.title}
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[70dvh] w-96 gap-0 overflow-y-auto">
        {crew.roles.map((role) => (
          <Member key={role.id} role={role} />
        ))}
        {total > 0 && <p className="mt-2 border-t border-border pt-3 text-footnote text-muted-foreground tabular-nums">{format(labels.total, { tokens: tokens(total), time: span(seconds) })}</p>}
      </PopoverContent>
    </Popover>
  );
}
