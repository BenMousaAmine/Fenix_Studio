"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n/client";
import type { ProjectState, ShelfItem } from "@/lib/types";
import { ArchiveDialog } from "./archive";

export function ProjectMenu({ state, shelf, away, onChanged }: { state: ProjectState; shelf: readonly ShelfItem[]; away: boolean; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const router = useRouter();
  const [archiving, setArchiving] = useState(false);
  const { id, title } = state.project;
  const busy = state.job?.status === "running" || state.scenario.running || state.scenario.voice.running;
  return (
    <>
      <DropdownMenu>
        <h1 className="min-w-0">
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={`${title}, ${t.projects.change}`} className="w-full max-w-60 min-w-0 shrink px-2 text-body-sm" />}>
            <span className="truncate font-semibold">{title}</span>
            <ChevronDown className="text-muted-foreground" />
          </DropdownMenuTrigger>
        </h1>
        <DropdownMenuContent className="max-h-[70dvh] w-72 overflow-y-auto">
          <DropdownMenuRadioGroup value={id} onValueChange={(next) => router.push(`/projects/${String(next)}`)}>
            {shelf.map((item) => (
              <DropdownMenuRadioItem closeOnClick key={item.id} value={item.id}>
                <span className="relative h-9 w-5 shrink-0 overflow-hidden rounded-[4px] bg-muted">{item.thumb && <img src={item.thumb} alt="" loading="lazy" className="size-full object-cover" />}</span>
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {!away && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={busy} onClick={() => setArchiving(true)}>
                <Cloud />
                {t.archive.title}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ArchiveDialog id={id} open={archiving} onOpenChange={setArchiving} onChanged={onChanged} />
    </>
  );
}
