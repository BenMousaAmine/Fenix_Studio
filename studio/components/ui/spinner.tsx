import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type SpinnerVariant = "ring" | "dots" | "bars" | "orbit" | "pulse";

type SpinnerProps = ComponentProps<"svg"> & {
  label?: string;
  variant?: SpinnerVariant;
};

const delays = ["0s", "-0.16s", "-0.32s"];

function Spinner({ className, label = "Loading", variant = "ring", ...props }: SpinnerProps) {
  if (variant === "ring") {
    return (
      <LoaderCircle
        role="status"
        aria-label={label}
        data-slot="spinner"
        className={cn("size-4 animate-spin motion-reduce:animate-[spin_1.6s_linear_infinite]", className)}
        {...props}
      />
    );
  }
  const base = cn("relative inline-flex size-4 shrink-0 items-center justify-center", className);
  if (variant === "dots") {
    return (
      <span role="status" aria-label={label} data-slot="spinner" data-variant="dots" className={cn(base, "gap-[10%]")}>
        {delays.map((delay) => (
          <span key={delay} className="size-[24%] rounded-full bg-current animate-[fenix-dot_1s_ease-in-out_infinite] motion-reduce:animate-[fenix-dot_2.4s_ease-in-out_infinite]" style={{ animationDelay: delay }} />
        ))}
      </span>
    );
  }
  if (variant === "bars") {
    return (
      <span role="status" aria-label={label} data-slot="spinner" data-variant="bars" className={cn(base, "gap-[12%]")}>
        {delays.map((delay) => (
          <span key={delay} className="h-full w-[18%] rounded-full bg-current animate-[fenix-bar_0.9s_ease-in-out_infinite] motion-reduce:animate-[fenix-bar_2.4s_ease-in-out_infinite]" style={{ animationDelay: delay }} />
        ))}
      </span>
    );
  }
  if (variant === "orbit") {
    return (
      <span role="status" aria-label={label} data-slot="spinner" data-variant="orbit" className={base}>
        <span className="absolute inset-0 rounded-full border-2 border-current opacity-20" />
        <span className="absolute inset-0 animate-spin motion-reduce:animate-[spin_2.4s_linear_infinite]">
          <span className="absolute left-1/2 top-0 size-[28%] -translate-x-1/2 rounded-full bg-current" />
        </span>
      </span>
    );
  }
  return (
    <span role="status" aria-label={label} data-slot="spinner" data-variant="pulse" className={base}>
      <span className="absolute inset-0 rounded-full bg-current opacity-40 animate-ping motion-reduce:animate-none" />
      <span className="relative size-[55%] rounded-full bg-current" />
    </span>
  );
}

export { Spinner };
export type { SpinnerVariant };
