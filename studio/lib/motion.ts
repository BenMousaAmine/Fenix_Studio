import type { Transition } from "motion/react";

export type SpringToken = "micro" | "snappy" | "smooth" | "sheet" | "release" | "delight" | "effect";

export type SpringSpec = {
  duration: number;
  bounce: number;
};

export type SpringPhysics = {
  stiffness: number;
  damping: number;
  mass: number;
};

export const springSpecs: Record<SpringToken, SpringSpec> = {
  micro: { duration: 0.15, bounce: 0 },
  snappy: { duration: 0.25, bounce: 0 },
  smooth: { duration: 0.35, bounce: 0 },
  sheet: { duration: 0.5, bounce: 0 },
  release: { duration: 0.5, bounce: 0.2 },
  delight: { duration: 0.5, bounce: 0.3 },
  effect: { duration: 0.157, bounce: 0 },
};

export function toPhysics({ duration, bounce }: SpringSpec): SpringPhysics {
  const omega = (2 * Math.PI) / duration;
  return { stiffness: omega * omega, damping: 2 * omega * (1 - bounce), mass: 1 };
}

export function toTransition({ duration, bounce }: SpringSpec): Transition {
  return { type: "spring", visualDuration: duration / 1.2, bounce };
}

export const spring = {
  none: { duration: 0 },
  micro: toTransition(springSpecs.micro),
  snappy: toTransition(springSpecs.snappy),
  smooth: toTransition(springSpecs.smooth),
  sheet: toTransition(springSpecs.sheet),
  release: toTransition(springSpecs.release),
  delight: toTransition(springSpecs.delight),
  effect: toTransition(springSpecs.effect),
} satisfies Record<SpringToken | "none", Transition>;

export const exitFactor = 0.8;

export const stagger = 0.04;

export const gesture = {
  elastic: 0.2,
  toastVelocity: 0.11,
  sheetVelocity: 0.5,
  sheetDistance: 0.4,
  scrollLockMs: 100,
  minTarget: 44,
} as const;
