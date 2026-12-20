"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

type SwitchProps = SwitchPrimitive.Root.Props & {
  size?: "sm" | "md" | "lg";
  material?: "solid" | "glass";
};

function Switch({ className, size = "md", material = "solid", ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      data-material={material === "glass" ? "frosted-thin" : undefined}
      className={cn(
        "group/switch peer relative inline-flex shrink-0 items-center rounded-full border border-transparent bg-fenix-gray-7 p-0.5 outline-none transition-colors duration-[var(--fenix-duration-micro)] focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-[var(--fenix-opacity-disabled)] data-[size=md]:h-6 data-[size=md]:w-10 data-[size=sm]:h-5 data-[size=sm]:w-8 data-[size=lg]:h-7 data-[size=lg]:w-12",
        material === "glass" && "border-[var(--m-rim)] bg-[var(--m-bg)] shadow-[inset_0_1px_2px_rgb(0_0_0/0.18)] data-checked:border-transparent data-checked:bg-primary/90",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-fenix-white shadow-sm transition-[translate,width] duration-[var(--fenix-duration-micro)] ease-spring group-data-[size=md]/switch:size-5 group-data-[size=sm]/switch:size-4 group-data-[size=md]/switch:data-checked:translate-x-4 group-data-[size=sm]/switch:data-checked:translate-x-3 group-data-[size=lg]/switch:size-6 group-data-[size=lg]/switch:data-checked:translate-x-5"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
