import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "inline-flex select-none items-center gap-2 text-body-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-[var(--fenix-opacity-disabled)]",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
