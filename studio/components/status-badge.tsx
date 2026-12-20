import { Badge } from "@/components/ui/badge";
import type { Messages } from "@/lib/i18n/messages";
import type { ProjectStatus } from "@/lib/types";

const VARIANTS = {
  draft: "secondary",
  preparing: "info",
  prepared: "success",
  failed: "danger",
  edited: "primary",
  exported: "success",
  archived: "secondary",
} as const;

export function StatusBadge({ status, t, glass = false }: { status: ProjectStatus; t: Messages; glass?: boolean }) {
  return (
    <Badge variant={VARIANTS[status]} appearance={glass ? "glass" : "soft"} dot>
      {t.status[status]}
    </Badge>
  );
}
