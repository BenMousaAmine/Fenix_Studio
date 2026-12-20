import type { LookName } from "./crew/looks.ts";
import type { Span } from "./cut";

export const SPOKEN = ["it", "en", "fr"] as const;
export type Spoken = (typeof SPOKEN)[number];

export type ProjectStatus = "draft" | "preparing" | "prepared" | "failed" | "edited" | "exported" | "archived";
export type JobKind = "prepare" | "build" | "check" | "render" | "agent" | "study" | "review" | "export" | "voice" | "archive" | "restore";
export type PrepareStep = "master" | "voice" | "transcript" | "cut";
export type ChunkStatus = "keep" | "trimmed" | "noise" | "short" | "restart";

export type ProjectKind = "footage" | "3d";

export const DURATIONS = [10, 15, 20, 30] as const;

export interface ProjectInfo {
  readonly id: string;
  readonly title: string;
  readonly brief: string;
  readonly language: Spoken;
  readonly source: string | null;
  readonly kind: ProjectKind;
  readonly duration: number | null;
  readonly createdAt: string;
}

export const FINISHES = ["auto", "raster", "eevee", "cycles"] as const;
export type FinishChoice = (typeof FINISHES)[number];

export interface JobProgress {
  readonly target: string;
  readonly index: number;
  readonly targets: number;
  readonly phase: "3d" | "video" | "check" | "voice" | "copy" | "upload" | "restore";
  readonly quality: "raster" | "eevee" | "cycles";
  readonly done: number;
  readonly total: number;
  readonly since: number;
}

export interface ArchiveInfo {
  readonly at: string;
  readonly sent: number;
  readonly back: number;
}

export interface ArchiveWeight {
  readonly sent: number;
  readonly freed: number;
}

export interface JobInfo {
  readonly kind: JobKind;
  readonly status: "running" | "done" | "failed";
  readonly error?: string | undefined;
  readonly progress?: JobProgress | undefined;
}

export interface WordInfo {
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly uncertain: boolean;
  readonly chunk: number;
}

export interface ChunkInfo {
  readonly start: number;
  readonly end: number;
  readonly status: ChunkStatus;
  readonly cut?: number | undefined;
}

export interface WordCorrection {
  readonly at: number;
  readonly heard: string;
  readonly written: string;
  readonly by: "script" | "person";
  readonly refused: boolean;
}

export interface ScriptState {
  readonly text: string;
  readonly fixes: readonly { readonly at: number; readonly word: string }[];
  readonly refused: readonly number[];
  readonly corrections: readonly WordCorrection[];
}

export interface CutState {
  readonly duration: number;
  readonly keeps: readonly Span[];
  readonly words: readonly WordInfo[];
  readonly chunks: readonly ChunkInfo[];
  readonly script: ScriptState;
}

export interface PreviewInfo {
  readonly interval: number;
  readonly count: number;
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly peaks: readonly number[];
  readonly peakStep: number;
}

export type AgentEvent =
  | { readonly kind: "user"; readonly text: string; readonly at: number; readonly images?: readonly string[] | undefined }
  | { readonly kind: "text"; readonly text: string; readonly at: number }
  | { readonly kind: "tool"; readonly name: string; readonly detail: string; readonly at: number; readonly sheet?: string | undefined }
  | { readonly kind: "result"; readonly ok: boolean; readonly text: string; readonly context: number; readonly output: number; readonly at: number }
  | { readonly kind: "error"; readonly text: string; readonly at: number };

export const SHOT_LAYOUTS = ["split", "card", "full", "inset", "speaker", "lower", "behind"] as const;
export type ShotLayout = (typeof SHOT_LAYOUTS)[number];

export interface TimelineShot {
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly layout: ShotLayout;
  readonly scene: string | null;
  readonly kind: string | null;
}

export interface Timeline {
  readonly duration: number;
  readonly shots: readonly TimelineShot[];
  readonly captions: readonly { readonly start: number; readonly end: number; readonly text: string; readonly tone: string }[];
  readonly sfx: readonly { readonly sound: string; readonly at: number }[];
  readonly finish?: { readonly eevee: number; readonly cycles: number; readonly best: "raster" | "eevee" | "cycles" } | undefined;
}

export interface Decision {
  readonly shot: number;
  readonly at: number;
  readonly what: string;
  readonly why: string;
  readonly alternatives: readonly string[];
}

export interface ConceptBeat {
  readonly at: number;
  readonly scene: string;
  readonly text: string;
}

export interface Concept {
  readonly id: string;
  readonly title: string;
  readonly idea: string;
  readonly why: string;
  readonly music: string;
  readonly beats: readonly ConceptBeat[];
}

export type CrewStatus = "idle" | "running" | "done" | "failed";

export interface CrewRole {
  readonly id: string;
  readonly status: CrewStatus;
  readonly model: string;
  readonly runs: number;
  readonly seconds: number;
  readonly first: number | null;
  readonly context: number;
  readonly input: number;
  readonly cached: number;
  readonly output: number;
  readonly cost: number;
  readonly notes: string | null;
}

export interface CrewInfo {
  readonly roles: readonly CrewRole[];
}

export interface FilmInfo {
  readonly src: string;
  readonly count: number;
}

export interface MontageState {
  readonly timeline: Timeline | null;
  readonly film: FilmInfo | null;
  readonly filming: boolean;
  readonly decisions: readonly Decision[];
  readonly concepts: readonly Concept[];
  readonly built: number | null;
  readonly events: readonly AgentEvent[];
}

export interface ScenarioLook {
  readonly preset: LookName | null;
  readonly mode: "dark" | "light" | null;
  readonly background: string | null;
  readonly accent: string | null;
  readonly mood: string;
}

export type VoiceMode = "none" | "recorded" | "generated";

export interface ScenarioVoice {
  readonly mode: VoiceMode;
  readonly speaker: string | null;
  readonly style: string;
}

export interface ScenarioBeat {
  readonly from: number;
  readonly to: number;
  readonly say: string;
  readonly see: string;
  readonly words: string;
  readonly effect: string;
  readonly sound: string;
  readonly scene: string;
}

export interface ScenarioCard {
  readonly title: string;
  readonly pitch: string;
  readonly audience: string;
  readonly duration: number;
  readonly look: ScenarioLook;
  readonly music: string;
  readonly post: { readonly title: string; readonly description: string };
  readonly voice: ScenarioVoice;
  readonly beats: readonly ScenarioBeat[];
  readonly questions: readonly { readonly ask: string; readonly options: readonly string[] }[];
  readonly alternatives: readonly { readonly title: string; readonly idea: string }[];
  readonly sources: readonly { readonly title: string; readonly url: string }[];
}

export interface VoiceTake {
  readonly url: string;
  readonly seconds: number;
}

export interface VoiceState {
  readonly lines: readonly { readonly beat: number; readonly text: string; readonly take: VoiceTake | null }[];
  readonly whole: VoiceTake | null;
  readonly ready: boolean;
  readonly running: boolean;
  readonly progress: JobProgress | null;
  readonly error: string | null;
}

export interface VoiceSample {
  readonly id: string;
  readonly name: string;
  readonly note: { readonly en: string; readonly it: string; readonly fr: string };
  readonly samples: Readonly<Record<Spoken, string>>;
}

export interface ScenarioState {
  readonly card: ScenarioCard | null;
  readonly confirmed: boolean;
  readonly changed: boolean;
  readonly running: boolean;
  readonly events: readonly AgentEvent[];
  readonly refs: readonly string[];
  readonly voice: VoiceState;
  readonly look: {
    readonly by: "person" | "art-director" | "scenario" | null;
    readonly proposed: LookName | null;
    readonly why: string;
    readonly deciding: boolean;
  };
}

export interface ReviewComment {
  readonly id: string;
  readonly at: number;
  readonly text: string;
  readonly status: "open" | "sent";
}

export interface ReviewIssue {
  readonly area: string;
  readonly code: string;
  readonly value: number;
  readonly target: string;
  readonly owner?: string | undefined;
  readonly level?: "block" | "warn" | undefined;
  readonly at?: number | undefined;
  readonly count?: number | undefined;
}

export interface CritiqueDefect {
  readonly owner: string;
  readonly area: string;
  readonly at: number | null;
  readonly level: "block" | "warn";
  readonly see: string;
  readonly change: string;
}

export interface Critique {
  readonly blind: string;
  readonly first_look: readonly string[];
  readonly brief_match: boolean;
  readonly match_why: string;
  readonly scores: Readonly<Record<string, number>>;
  readonly defects: readonly CritiqueDefect[];
  readonly summary: string;
}

export interface Judgement {
  readonly rounds: number;
  readonly sent: readonly { readonly owner: string; readonly round: number; readonly defects: readonly string[] }[];
  readonly open: readonly { readonly owner: string; readonly text: string }[];
  readonly waiting: readonly { readonly owner: string; readonly text: string }[];
}

export interface ReviewReport {
  readonly score: number;
  readonly scores: Readonly<Record<string, number>>;
  readonly metrics: Readonly<Record<string, number | null>>;
  readonly issues: readonly ReviewIssue[];
}

export interface ExportFile {
  readonly target: string;
  readonly url: string;
  readonly size: number;
  readonly refused: boolean;
  readonly cover: string | null;
  readonly post: string | null;
  readonly checks: readonly FileCheck[];
}

export const FILE_CHECKS = ["format", "duration", "bitrate", "colour", "loudness", "peak", "black", "frozen", "bands", "sound_sync", "picture_sync", "words", "safe"] as const;

export interface FileCheck {
  readonly id: (typeof FILE_CHECKS)[number];
  readonly ok: boolean;
  readonly value: string;
  readonly target: string;
  readonly at: readonly number[];
}

export interface FinishState {
  readonly comments: readonly ReviewComment[];
  readonly review: ReviewReport | null;
  readonly critique: Critique | null;
  readonly judgement: Judgement | null;
  readonly exports: readonly ExportFile[];
}

export const TAKE_TOPICS = ["distance", "framing", "eyes", "highlights", "shadows", "skin", "backdrop", "sharpness", "resolution", "noise", "echo", "clipping"] as const;

export interface TakeAdvice {
  readonly id: (typeof TAKE_TOPICS)[number];
  readonly verdict: "good" | "fair" | "redo";
  readonly value: number;
}

export interface ShelfItem {
  readonly id: string;
  readonly title: string;
  readonly thumb: string | null;
}

export interface ProjectState {
  readonly project: ProjectInfo;
  readonly status: ProjectStatus;
  readonly job: JobInfo | null;
  readonly prepare: readonly { readonly step: PrepareStep; readonly done: boolean }[];
  readonly cut: CutState | null;
  readonly takes: readonly TakeAdvice[];
  readonly preview: PreviewInfo | null;
  readonly scenario: ScenarioState;
  readonly montage: MontageState;
  readonly crew: CrewInfo | null;
  readonly finish: FinishState;
  readonly archive: ArchiveInfo | null;
  readonly thumb: boolean;
}
