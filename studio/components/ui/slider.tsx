"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { cn } from "@/lib/utils";

type SliderProps = SliderPrimitive.Root.Props & {
  material?: "solid" | "glass";
};

function Slider({ className, defaultValue, value, min = 0, max = 100, material = "solid", ...props }: SliderProps) {
  const values = Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min];
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full", className)}
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none select-none items-center py-2 data-disabled:opacity-[var(--fenix-opacity-disabled)] data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col data-[orientation=vertical]:px-2">
        <SliderPrimitive.Track
          data-slot="slider-track"
          data-material={material === "glass" ? "frosted-thin" : undefined}
          className={cn(
            "relative grow select-none overflow-hidden rounded-full bg-fenix-gray-5 data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5",
            material === "glass" && "border-[var(--m-rim)] bg-[var(--m-bg)] shadow-[inset_0_1px_2px_rgb(0_0_0/0.18)] data-[orientation=horizontal]:h-2.5 data-[orientation=vertical]:w-2.5",
          )}
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="select-none bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          />
        </SliderPrimitive.Track>
        {values.map((_, index) => (
          <SliderPrimitive.Thumb
            key={index}
            data-slot="slider-thumb"
            className="block size-5 shrink-0 select-none rounded-full border border-fenix-gray-6 bg-fenix-white shadow-md outline-none transition-[scale,box-shadow] duration-[var(--fenix-duration-micro)] ease-spring hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 data-dragging:scale-110 motion-reduce:hover:scale-100 motion-reduce:data-dragging:scale-100"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
