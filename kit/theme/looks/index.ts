import { editorial } from "./editorial.ts";
import { fenix } from "./fenix.ts";
import type { LookPreset } from "./preset.ts";
import { technical } from "./technical.ts";
import { warm } from "./warm.ts";

export const LOOK_NAMES = ["fenix", "editorial", "technical", "warm"] as const;
export type LookName = (typeof LOOK_NAMES)[number];

export const LOOKS: Readonly<Record<LookName, LookPreset>> = { fenix, editorial, technical, warm };
