"use client";

import { useEffect, useState } from "react";
import { GlassFilter } from "@/components/glass-surface";
import { buildGlassMap, defaultOptics, type GlassMap, type GlassOptics } from "@/lib/glass-optics";
import { canRefract, createHydrationGate, REFRACTION_BLOCKING_QUERIES, REFRACTION_MAX_AREA, startAfterLoad } from "@/lib/refraction";

const LAYER_SELECTOR = [
  '[data-slot="site-header"]',
  '[data-slot="sidebar-inner"]',
  '[data-material="frosted-regular"]',
  '[data-material="frosted-thick"]',
  "[data-glass-layer]",
  ':root[data-glass-controls] [data-slot="segmented-control"]:not([data-material])',
  ':root[data-glass-controls] [data-slot="tabs-list"][data-variant="segment"]',
  ':root[data-glass-scope="everything"] [data-slot="card"][data-material="solid"]',
].join(", ");

const NESTED_SELECTOR = '[data-material="glass"], [data-slot="card"], [data-material^="frosted"], [data-slot="sidebar-inner"]';

const ROOT_ATTRIBUTES = ["data-liquid-glass", "data-glass-lens", "data-glass-controls", "data-glass-scope", "data-transparency", "style", "class"];

type LensSpec = { id: string; map: GlassMap; width: number; height: number; optics: GlassOptics };

function readOptics(root: HTMLElement): GlassOptics | null {
  if (!root.hasAttribute("data-liquid-glass") || !canRefract(root)) return null;
  const level = root.dataset.glassLens;
  if (level !== "soft" && level !== "strong") return null;
  const strong = level === "strong";
  const preset = root.dataset.liquidGlass;
  const blur = Number.parseFloat(root.style.getPropertyValue("--lg-blur")) || 16;
  const specular = Number.parseFloat(root.style.getPropertyValue("--lg-specular")) || 0.6;
  return {
    ...defaultOptics,
    refraction: strong ? 1.75 : 1.5,
    thickness: strong ? 38 : 26,
    bevel: strong ? 26 : 18,
    dispersion: preset === "prism" ? 0.9 : strong ? 0.4 : 0.18,
    frost: Math.round((blur / 6) * 10) / 10,
    specular,
    saturation: preset === "ice" ? 1.25 : preset === "crystal" ? 1.9 : 1.7,
  };
}

function isLayerElement(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement) || !element.matches(LAYER_SELECTOR)) return false;
  return !element.parentElement?.closest(NESTED_SELECTOR) || element.matches('[data-slot="segmented-control"], [data-slot="tabs-list"]');
}

function LiquidGlassLens() {
  const [specs, setSpecs] = useState<ReadonlyArray<LensSpec>>([]);

  useEffect(
    () =>
      startAfterLoad(() => {
        const root = document.documentElement;
        const assigned = new Map<HTMLElement, string>();
        const lenses = new Map<string, LensSpec>();
        let optics = readOptics(root);
        let frame = 0;
        let dirty = false;

        const publish = () => {
          if (!dirty) return;
          dirty = false;
          const used = new Set(assigned.values());
          lenses.forEach((_, id) => {
            if (!used.has(id)) lenses.delete(id);
          });
          setSpecs([...lenses.values()]);
        };

        const release = (element: HTMLElement) => {
          if (!assigned.has(element)) return;
          assigned.delete(element);
          element.removeAttribute("data-lg-lens");
          element.style.removeProperty("--lg-lens-filter");
          dirty = true;
        };

        const gate = createHydrationGate((element) => {
          sync(element);
          publish();
        });

        const sync = (element: HTMLElement) => {
          if (!gate.ready(element)) return gate.defer(element);
          const width = element.offsetWidth;
          const height = element.offsetHeight;
          if (!optics || !element.isConnected || width < 8 || height < 8 || width * height > REFRACTION_MAX_AREA) return release(element);
          const radius = Math.min(Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, width / 2, height / 2);
          const short = Math.min(width, height);
          const local: GlassOptics = { ...optics, bevel: Math.max(4, Math.min(optics.bevel, short * 0.42)), thickness: Math.min(optics.thickness, short * 0.9) };
          const id = `fenix-lg-${width}x${height}r${Math.round(radius)}-${[local.refraction, local.thickness, local.bevel, local.dispersion, local.frost, local.specular, local.saturation].map((value) => Math.round(value * 100)).join("-")}`;
          if (!lenses.has(id)) {
            const map = buildGlassMap(width, height, radius, local);
            if (!map.href) return release(element);
            lenses.set(id, { id, map, width, height, optics: local });
            dirty = true;
          }
          if (assigned.get(element) !== id) {
            assigned.set(element, id);
            element.setAttribute("data-lg-lens", "");
            element.style.setProperty("--lg-lens-filter", `url(#${id})`);
            dirty = true;
          }
        };

        const sizeObserver = new ResizeObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.target instanceof HTMLElement) sync(entry.target);
          });
          publish();
        });

        const scan = () => {
          frame = 0;
          assigned.forEach((_, element) => {
            if (!element.isConnected || !isLayerElement(element)) {
              sizeObserver.unobserve(element);
              release(element);
            }
          });
          if (optics) {
            document.querySelectorAll(LAYER_SELECTOR).forEach((element) => {
              if (!isLayerElement(element)) return;
              sizeObserver.observe(element);
              sync(element);
            });
          }
          publish();
        };

        const schedule = () => {
          if (!frame) frame = window.requestAnimationFrame(scan);
        };

        const refresh = () => {
          optics = readOptics(root);
          assigned.forEach((_, element) => release(element));
          schedule();
        };

        const queries = REFRACTION_BLOCKING_QUERIES.map((query) => window.matchMedia(query));
        queries.forEach((query) => query.addEventListener("change", refresh));
        const rootObserver = new MutationObserver(refresh);
        rootObserver.observe(root, { attributes: true, attributeFilter: ROOT_ATTRIBUTES });
        const treeObserver = new MutationObserver(schedule);
        treeObserver.observe(document.body, { childList: true, subtree: true });
        schedule();

        return () => {
          window.cancelAnimationFrame(frame);
          gate.cancel();
          queries.forEach((query) => query.removeEventListener("change", refresh));
          rootObserver.disconnect();
          treeObserver.disconnect();
          sizeObserver.disconnect();
          assigned.forEach((_, element) => release(element));
        };
      }),
    [],
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed left-0 top-0 size-0 overflow-hidden">
      {specs.map((spec) => (
        <GlassFilter key={spec.id} id={spec.id} map={spec.map} width={spec.width} height={spec.height} optics={spec.optics} />
      ))}
    </div>
  );
}

export { LiquidGlassLens };
