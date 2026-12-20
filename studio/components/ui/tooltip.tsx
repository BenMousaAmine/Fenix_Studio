"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";

function TooltipProvider({ delay = 400, ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />;
}

function Tooltip(props: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger(props: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

type TooltipContentProps = TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset"> & {
    material?: "solid" | "glass";
  };

function TooltipContent({ className, side = "top", sideOffset = 6, align = "center", alignOffset = 0, material = "solid", ...props }: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="isolate z-[var(--fenix-z-tooltip)]"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          data-material={material === "glass" ? "frosted-regular" : undefined}
          className={cn(
            "fenix-pop inline-flex w-fit max-w-xs items-center gap-1.5 rounded-lg bg-foreground px-2.5 py-1.5 text-footnote text-background shadow-md",
            material === "glass" && "rounded-xl border-[var(--m-rim)] bg-[var(--m-bg)] text-foreground",
            className,
          )}
          {...props}
        />
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
