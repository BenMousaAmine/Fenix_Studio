"use client";

import type { ComponentProps, ReactNode } from "react";
import { motion } from "motion/react";
import { ToolbarButton } from "@/components/ui/toolbar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function Panel({ label, side, className, children }: { label: string; side: "left" | "right"; className?: string; children: ReactNode }) {
  return (
    <motion.aside
      aria-label={label}
      data-material="frosted-thick"
      initial={{ opacity: 0, x: side === "left" ? -28 : 28 }}
      animate={{ opacity: 1, x: 0 }}
      transition={spring.smooth}
      className={cn("min-h-0 overflow-y-auto rounded-2xl p-4 [scrollbar-width:thin]", className)}
    >
      {children}
    </motion.aside>
  );
}

export function Stage({ left, right, children }: { left?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const columns = left && right ? "lg:grid-cols-[20rem_minmax(0,1fr)_20rem]" : left ? "lg:grid-cols-[20rem_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_23rem]";
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-2.5 px-2.5 pb-2.5 lg:grid lg:grid-rows-[minmax(0,1fr)]", columns)}>
      {left}
      <div className="order-first flex min-h-0 min-w-0 flex-col items-center justify-center gap-3 lg:order-none">{children}</div>
      {right}
    </div>
  );
}

export function Tool({ label, ...props }: ComponentProps<typeof ToolbarButton> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<ToolbarButton aria-label={label} {...props} />} />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 className="text-body font-semibold">{children}</h2>
      {aside}
    </div>
  );
}

export function Subheading({ children }: { children: ReactNode }) {
  return <h3 className="text-footnote text-muted-foreground">{children}</h3>;
}
