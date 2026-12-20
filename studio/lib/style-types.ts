import type { AgentEvent } from "./types";

export interface StyleMetrics {
  readonly duration: number;
  readonly shots: readonly { readonly start: number; readonly end: number }[];
  readonly shot: { readonly count: number; readonly average: number; readonly median: number; readonly first_cut: number | null };
  readonly palette: readonly { readonly hex: string; readonly share: number }[];
  readonly brightness: number;
  readonly saturation: number;
  readonly motion: number;
  readonly face: { readonly present: number; readonly size: number };
  readonly sound: { readonly audio: boolean; readonly loudness?: number | undefined; readonly words_per_minute?: number | undefined };
}

export interface StyleCard {
  readonly name: string;
  readonly summary: string;
  readonly mood: string;
  readonly pacing: string;
  readonly captions: string;
  readonly typography: string;
  readonly layouts: string;
  readonly motion: string;
  readonly transitions: string;
  readonly effects: string;
  readonly uses3d: string;
  readonly sound: string;
  readonly palette: readonly string[];
  readonly matches: readonly { readonly id: string; readonly why: string }[];
  readonly gaps: readonly { readonly what: string; readonly why: string; readonly build: string }[];
  readonly rules: readonly string[];
}

export interface StyleState {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly status: "draft" | "studying" | "analyzing" | "ready" | "failed";
  readonly metrics: StyleMetrics | null;
  readonly card: StyleCard | null;
  readonly sheet: boolean;
  readonly running: boolean;
  readonly events: readonly AgentEvent[];
  readonly builder: { readonly running: boolean; readonly events: readonly AgentEvent[] };
}
