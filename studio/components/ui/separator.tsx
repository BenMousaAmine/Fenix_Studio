"use client";

import type { ReactNode } from "react";
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import { cn } from "@/lib/utils";

type SeparatorProps = SeparatorPrimitive.Props & {
  label?: ReactNode;
};

function Separator({ className, orientation = "horizontal", label, ...props }: SeparatorProps) {
  if (label && orientation === "horizontal") {
    return (
      <div data-slot="separator-label" className={cn("flex w-full items-center gap-3 text-footnote text-muted-foreground", className)}>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <span className="shrink-0">{label}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
    );
  }
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn("shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px data-[orientation=vertical]:self-stretch", className)}
      {...props}
    />
  );
}

export { Separator };
