"use client";

import type { ComponentProps, ReactNode } from "react";
import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cn } from "@/lib/utils";

type ProgressTone = "primary" | "success" | "warning" | "danger";
type ProgressSize = "sm" | "md" | "lg";

const trackSizes: Record<ProgressSize, string> = { sm: "h-1", md: "", lg: "h-3" };
const toneClasses: Record<ProgressTone, string> = { primary: "", success: "bg-success", warning: "bg-warning", danger: "bg-destructive" };
const toneStrokes: Record<ProgressTone, string> = { primary: "stroke-primary", success: "stroke-success", warning: "stroke-warning", danger: "stroke-destructive" };

type ProgressProps = ProgressPrimitive.Root.Props & {
  size?: ProgressSize;
  tone?: ProgressTone;
  material?: "solid" | "glass";
};

function Progress({ className, children, size = "md", tone = "primary", material = "solid", ...props }: ProgressProps) {
  return (
    <ProgressPrimitive.Root data-slot="progress" data-size={size} data-tone={tone} className={cn("flex w-full flex-wrap items-center gap-x-3 gap-y-2", className)} {...props}>
      {children}
      <ProgressTrack
        data-material={material === "glass" ? "frosted-thin" : undefined}
        className={cn(trackSizes[size], material === "glass" && "border-[var(--m-rim)] bg-[var(--m-bg)] shadow-[inset_0_1px_2px_rgb(0_0_0/0.18)]")}
      >
        <ProgressIndicator className={toneClasses[tone]} />
      </ProgressTrack>
    </ProgressPrimitive.Root>
  );
}

type ProgressRingProps = Omit<ComponentProps<"div">, "children"> & {
  value: number;
  max?: number;
  size?: number;
  thickness?: number;
  tone?: ProgressTone;
  label: string;
  children?: ReactNode;
};

function ProgressRing({ value, max = 100, size = 64, thickness = 6, tone = "primary", label, children, className, style, ...props }: ProgressRingProps) {
  const ratio = Math.min(1, Math.max(0, value / max));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      data-slot="progress-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size, ...style }}
      {...props}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} className="stroke-fenix-gray-5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={cn("transition-[stroke-dashoffset] duration-[var(--fenix-duration-smooth)] ease-spring motion-reduce:transition-none", toneStrokes[tone])}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-footnote font-medium tabular-nums">{children ?? `${Math.round(ratio * 100)}%`}</span>
    </div>
  );
}

function ProgressTrack({ className, ...props }: ProgressPrimitive.Track.Props) {
  return (
    <ProgressPrimitive.Track
      data-slot="progress-track"
      className={cn("relative h-2 w-full basis-full overflow-hidden rounded-full bg-fenix-gray-5", className)}
      {...props}
    />
  );
}

function ProgressIndicator({ className, ...props }: ProgressPrimitive.Indicator.Props) {
  return (
    <ProgressPrimitive.Indicator
      data-slot="progress-indicator"
      className={cn(
        "block h-full rounded-full bg-primary transition-[width] duration-[var(--fenix-duration-smooth)] ease-spring data-indeterminate:w-1/3 data-indeterminate:animate-[fenix-indeterminate_1.4s_var(--fenix-ease-in-out)_infinite] motion-reduce:data-indeterminate:animate-none",
        className,
      )}
      {...props}
    />
  );
}

function ProgressLabel({ className, ...props }: ProgressPrimitive.Label.Props) {
  return <ProgressPrimitive.Label data-slot="progress-label" className={cn("text-body-sm font-medium", className)} {...props} />;
}

function ProgressValue({ className, ...props }: ProgressPrimitive.Value.Props) {
  return (
    <ProgressPrimitive.Value
      data-slot="progress-value"
      className={cn("ml-auto font-mono text-footnote tabular-nums text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Progress, ProgressIndicator, ProgressLabel, ProgressRing, ProgressTrack, ProgressValue };
