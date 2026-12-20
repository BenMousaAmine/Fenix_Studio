"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";

type SegmentedMaterial = "solid" | "liquid";
type SegmentedSize = "sm" | "md" | "lg";

type SegmentedContextValue = {
  layoutId: string;
  value: unknown;
  material: SegmentedMaterial;
  size: SegmentedSize;
};

const SegmentedContext = createContext<SegmentedContextValue | null>(null);

function useSegmented(): SegmentedContextValue {
  const context = useContext(SegmentedContext);
  if (!context) throw new Error("SegmentedControlItem must be used inside SegmentedControl.");
  return context;
}

type SegmentedControlProps<Value> = Omit<RadioGroupPrimitive.Props<Value>, "value" | "onValueChange"> & {
  value: Value;
  onValueChange: (value: Value) => void;
  material?: SegmentedMaterial;
  size?: SegmentedSize;
};

const sizeClasses: Record<SegmentedSize, string> = {
  sm: "h-8 text-footnote",
  md: "h-9 text-body-sm",
  lg: "h-11 text-body",
};

function SegmentedControl<Value>({
  className,
  value,
  onValueChange,
  material = "solid",
  size = "md",
  children,
  ...props
}: SegmentedControlProps<Value>) {
  const layoutId = useId();
  return (
    <SegmentedContext.Provider value={{ layoutId, value, material, size }}>
      <RadioGroupPrimitive
        data-slot="segmented-control"
        data-material={material === "liquid" ? "liquid-regular" : undefined}
        data-refraction={material === "liquid" ? "auto" : undefined}
        value={value}
        onValueChange={(next) => onValueChange(next as Value)}
        className={cn(
          "inline-grid w-fit auto-cols-fr grid-flow-col items-stretch gap-0.5 rounded-xl p-0.5",
          material === "solid" && "bg-muted",
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {children}
      </RadioGroupPrimitive>
    </SegmentedContext.Provider>
  );
}

type SegmentedControlItemProps = Omit<RadioPrimitive.Root.Props, "children"> & {
  children: ReactNode;
};

function SegmentedControlItem({ className, value, children, ...props }: SegmentedControlItemProps) {
  const context = useSegmented();
  const selected = Object.is(context.value, value);
  return (
    <RadioPrimitive.Root
      data-slot="segmented-control-item"
      value={value}
      className={cn(
        "relative inline-flex cursor-default select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius-xl)-2px)] px-3.5 font-medium text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:text-foreground data-disabled:opacity-[var(--fenix-opacity-disabled)] [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {selected && (
        <motion.span
          layoutId={context.layoutId}
          transition={spring.snappy}
          aria-hidden="true"
          className={cn(
            "absolute inset-0 rounded-[inherit] shadow-sm",
            context.material === "solid" ? "bg-card" : "bg-card/70 ring-1 ring-[var(--fenix-material-rim)]",
          )}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </RadioPrimitive.Root>
  );
}

export { SegmentedControl, SegmentedControlItem };
