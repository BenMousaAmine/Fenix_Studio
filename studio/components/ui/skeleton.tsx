import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn("fenix-shimmer rounded-lg bg-muted", className)} {...props} />;
}

export { Skeleton };
