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

export function StatusBadge({ status, t }: { status: ProjectStatus; t: Messages }) {
  return (
    <Badge variant={VARIANTS[status]} dot>
      {t.status[status]}
    </Badge>
  );
}
