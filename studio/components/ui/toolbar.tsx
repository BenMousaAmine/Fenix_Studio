"use client";

import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import { cn } from "@/lib/utils";

type ToolbarProps = ToolbarPrimitive.Root.Props & {
  material?: "solid" | "frosted" | "liquid";
};

function Toolbar({ className, material = "solid", ...props }: ToolbarProps) {
  return (
    <ToolbarPrimitive.Root
      data-slot="toolbar"
      data-material={material === "frosted" ? "frosted-regular" : material === "liquid" ? "liquid-regular" : undefined}
      data-refraction={material === "liquid" ? "auto" : undefined}
      className={cn(
        "flex w-fit items-center gap-1 rounded-xl p-1 data-[orientation=vertical]:flex-col",
        material === "solid" && "border border-border bg-card shadow-xs",
        className,
      )}
      {...props}
    />
  );
}

function ToolbarButton({ className, ...props }: ToolbarPrimitive.Button.Props) {
  return (
    <ToolbarPrimitive.Button
      data-slot="toolbar-button"
      className={cn(
        "fenix-press inline-flex h-8 min-w-8 select-none items-center justify-center gap-1.5 rounded-lg px-2 text-body-sm font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:opacity-[var(--fenix-opacity-disabled)] data-pressed:bg-accent data-pressed:text-foreground [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function ToolbarGroup({ className, ...props }: ToolbarPrimitive.Group.Props) {
  return <ToolbarPrimitive.Group data-slot="toolbar-group" className={cn("flex items-center gap-0.5", className)} {...props} />;
}

function ToolbarSeparator({ className, ...props }: ToolbarPrimitive.Separator.Props) {
  return (
    <ToolbarPrimitive.Separator
      data-slot="toolbar-separator"
      className={cn("mx-0.5 h-5 w-px bg-border data-[orientation=vertical]:mx-0 data-[orientation=vertical]:my-0.5 data-[orientation=vertical]:h-px data-[orientation=vertical]:w-5", className)}
      {...props}
    />
  );
}

export { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator };
