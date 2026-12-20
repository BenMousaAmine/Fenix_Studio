"use client";

import { useId, useRef, type ComponentProps, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useGlassFilter } from "@/hooks/use-glass-filter";
import { defaultOptics, type GlassMap, type GlassOptics } from "@/lib/glass-optics";

type GlassSurfaceProps = ComponentProps<"div"> & {
  radius?: number;
  optics?: Partial<GlassOptics>;
};

function GlassFilter({ id, map, width, height, optics }: { id: string; map: GlassMap; width: number; height: number; optics: GlassOptics }) {
  const spread = optics.dispersion * 0.16;
  const channels = [
    { name: "r", scale: map.scale * (1 - spread), matrix: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
    { name: "g", scale: map.scale, matrix: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" },
    { name: "b", scale: map.scale * (1 + spread), matrix: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" },
  ];
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" className="pointer-events-none absolute">
      <filter id={id} x="0" y="0" width={width} height={height} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation={optics.frost} result="frosted" />
        <feImage href={map.href} x="0" y="0" width={width} height={height} preserveAspectRatio="none" result="map" />
        {optics.dispersion > 0 ? (
          <>
            {channels.map((channel) => (
              <feDisplacementMap key={channel.name} in="frosted" in2="map" scale={channel.scale} xChannelSelector="R" yChannelSelector="G" result={`shift-${channel.name}`} />
            ))}
            {channels.map((channel) => (
              <feColorMatrix key={channel.name} in={`shift-${channel.name}`} type="matrix" values={channel.matrix} result={`only-${channel.name}`} />
            ))}
            <feBlend in="only-r" in2="only-g" mode="screen" result="red-green" />
            <feBlend in="red-green" in2="only-b" mode="screen" result="refracted" />
          </>
        ) : (
          <feDisplacementMap in="frosted" in2="map" scale={map.scale} xChannelSelector="R" yChannelSelector="G" result="refracted" />
        )}
        <feColorMatrix in="refracted" type="saturate" values={String(optics.saturation)} result="saturated" />
        <feColorMatrix in="map" type="matrix" values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 ${optics.specular} 0 0`} result="highlight" />
        <feComposite in="highlight" in2="saturated" operator="over" />
      </filter>
    </svg>
  );
}

function GlassSurface({ radius = 24, optics, className, style, children, ...props }: GlassSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const merged: GlassOptics = { ...defaultOptics, ...optics };
  const { map, size } = useGlassFilter(ref, radius, merged);
  const id = `fenix-glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const vars = {
    "--glass-tint": `${Math.round(merged.tint * 100)}%`,
    "--glass-specular": String(merged.specular),
    "--glass-filter": `url(#${id})`,
    "--m-blur": `${Math.round(8 + merged.frost * 3)}px`,
    "--m-saturate": String(merged.saturation),
    borderRadius: radius,
  } as CSSProperties;
  return (
    <div ref={ref} data-slot="glass-surface" data-material="glass" data-glass={map ? "refract" : "blur"} className={cn("relative isolate", className)} style={{ ...vars, ...style }} {...props}>
      {map && <GlassFilter id={id} map={map} width={size.width} height={size.height} optics={merged} />}
      <span data-slot="glass-rim" aria-hidden="true" />
      {children}
    </div>
  );
}

export { GlassFilter, GlassSurface };
export type { GlassSurfaceProps };
