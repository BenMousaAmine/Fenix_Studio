export const REFRACTION_MAX_AREA = 720_000;

export const GLASS_MODE_MAX_ASPECT = 3;

export const REFRACTION_BLOCKING_QUERIES = [
  "(prefers-reduced-transparency: reduce)",
  "(prefers-contrast: more)",
  "(forced-colors: active)",
] as const;

type NavigatorWithBrands = Navigator & {
  userAgentData?: { brands: ReadonlyArray<{ brand: string }> };
};

function isChromium(): boolean {
  const brands = (navigator as NavigatorWithBrands).userAgentData?.brands ?? [];
  return brands.some((entry) => entry.brand === "Chromium");
}

export function canRefract(root: HTMLElement): boolean {
  if (!isChromium()) return false;
  if (root.dataset.transparency === "reduced") return false;
  return !REFRACTION_BLOCKING_QUERIES.some((query) => window.matchMedia(query).matches);
}

export function syncRefraction(root: HTMLElement): void {
  root.dataset.refraction = canRefract(root) ? "on" : "off";
}

export function syncSurface(element: HTMLElement, maxAspect = Number.POSITIVE_INFINITY): void {
  const { width, height } = element.getBoundingClientRect();
  const aspect = Math.max(width, height) / Math.max(Math.min(width, height), 1);
  element.dataset.refraction = width * height <= REFRACTION_MAX_AREA && aspect <= maxAspect ? "auto" : "off";
}

const HYDRATION_FALLBACK_MS = 1500;

function isHydrated(element: Element): boolean {
  return Object.keys(element).some((key) => key.startsWith("__reactFiber$"));
}

export function createHydrationGate(apply: (element: HTMLElement) => void) {
  const start = performance.now();
  const pending = new Set<HTMLElement>();
  let frame = 0;
  const ready = (element: HTMLElement) => isHydrated(element) || performance.now() - start > HYDRATION_FALLBACK_MS;
  const flush = () => {
    frame = 0;
    pending.forEach((element) => {
      if (element.isConnected && !ready(element)) return;
      pending.delete(element);
      if (element.isConnected) apply(element);
    });
    if (pending.size) frame = window.requestAnimationFrame(flush);
  };
  return {
    ready,
    defer(element: HTMLElement) {
      pending.add(element);
      if (!frame) frame = window.requestAnimationFrame(flush);
    },
    cancel() {
      window.cancelAnimationFrame(frame);
      pending.clear();
    },
  };
}

export function startAfterLoad(start: () => () => void): () => void {
  let stop: (() => void) | undefined;
  let idle = 0;
  let timer = 0;
  const run = () => {
    stop = start();
  };
  const begin = () => {
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(run);
    else timer = window.setTimeout(run, 0);
  };
  if (document.readyState === "complete") begin();
  else window.addEventListener("load", begin, { once: true });
  return () => {
    window.removeEventListener("load", begin);
    if (idle) window.cancelIdleCallback(idle);
    window.clearTimeout(timer);
    stop?.();
  };
}
