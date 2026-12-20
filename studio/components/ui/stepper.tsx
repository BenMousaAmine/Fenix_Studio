import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepperStep = {
  title: string;
  description?: string;
};

type StepperProps = {
  steps: ReadonlyArray<StepperStep>;
  current: number;
  status?: "active" | "error";
  orientation?: "horizontal" | "vertical";
  onStepClick?: (index: number) => void;
  label?: string;
  className?: string;
};

function Stepper({ steps, current, status = "active", orientation = "horizontal", onStepClick, label = "Progress", className }: StepperProps) {
  const vertical = orientation === "vertical";
  return (
    <nav aria-label={label} data-slot="stepper" className={className}>
      {!vertical && (
        <p className="mb-3 text-footnote text-muted-foreground sm:hidden">
          Step {Math.min(current + 1, steps.length)} of {steps.length} · <span className="font-medium text-foreground">{steps[current]?.title}</span>
        </p>
      )}
      <ol className={cn("flex", vertical ? "flex-col" : "items-start")}>
        {steps.map((step, index) => {
          const done = index < current;
          const active = index === current;
          const failed = active && status === "error";
          const clickable = Boolean(onStepClick) && done;
          const marker = (
            <span
              className={cn(
                "relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-footnote font-semibold tabular-nums transition-[background-color,border-color,color] duration-[var(--fenix-duration-snappy)]",
                done && "border-primary bg-primary text-primary-foreground",
                active && !failed && "border-primary bg-card text-primary shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_18%,transparent)]",
                failed && "border-destructive bg-card text-destructive shadow-[0_0_0_4px_color-mix(in_oklab,var(--destructive)_16%,transparent)]",
                !done && !active && "border-border bg-card text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4 stroke-3" aria-hidden="true" /> : failed ? <X className="size-4 stroke-3" aria-hidden="true" /> : index + 1}
            </span>
          );
          const text = (
            <span className={cn("flex min-w-0 flex-col", vertical ? "pb-6 pt-1" : "mt-2 hidden items-center text-center sm:flex")}>
              <span className={cn("text-body-sm font-medium", !done && !active && "text-muted-foreground", failed && "text-destructive")}>{step.title}</span>
              {step.description && <span className="text-caption text-muted-foreground">{step.description}</span>}
            </span>
          );
          return (
            <li
              key={step.title}
              aria-current={active ? "step" : undefined}
              className={cn("relative flex", vertical ? "gap-3" : "flex-1 flex-col items-center")}
            >
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn("absolute bg-border", vertical ? "left-4 top-9 h-[calc(100%-2.5rem)] w-0.5 -translate-x-1/2" : "left-[calc(50%+1.25rem)] right-[calc(-50%+1.25rem)] top-4 h-0.5 -translate-y-1/2")}
                >
                  <span
                    className={cn("absolute inset-0 origin-left bg-primary transition-transform duration-[var(--fenix-duration-smooth)] ease-spring motion-reduce:transition-none", vertical && "origin-top")}
                    style={{ transform: done ? "scale(1)" : vertical ? "scaleY(0)" : "scaleX(0)" }}
                  />
                </span>
              )}
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onStepClick?.(index)}
                  aria-label={`Back to ${step.title}`}
                  className={cn("flex rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50", vertical ? "gap-3" : "flex-col items-center")}
                >
                  {marker}
                  {text}
                </button>
              ) : (
                <span className={cn("flex", vertical ? "gap-3" : "flex-col items-center")}>
                  {marker}
                  {text}
                  <span className="sr-only">{done ? "completed" : active ? (failed ? "with an error" : "in progress") : "to do"}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { Stepper };
