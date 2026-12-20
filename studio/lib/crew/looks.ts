import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const LOOK_NAMES = ["fenix", "editorial", "technical", "warm"] as const;
export type LookName = (typeof LOOK_NAMES)[number];

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const Pick = z.object({
  preset: z.enum(LOOK_NAMES).nullable().catch(null),
  mode: z.enum(["dark", "light"]).nullable().catch(null),
  background: Hex.nullable().catch(null),
  accent: Hex.nullable().catch(null),
});

export type LookPick = z.infer<typeof Pick>;

export const LookPatch = z.object({ preset: z.enum(LOOK_NAMES).nullable(), mode: z.enum(["dark", "light"]).nullable(), background: Hex.nullable(), accent: Hex.nullable() }).partial();

export interface LookState {
  readonly by: "person" | "art-director" | "scenario" | null;
  readonly current: LookPick | null;
  readonly proposed: LookName | null;
  readonly why: string;
}

const EMPTY: LookPick = { preset: null, mode: null, background: null, accent: null };

const choiceFile = (dir: string): string => path.join(dir, "scenario", "look.json");
const proposalFile = (dir: string): string => path.join(dir, "crew", "look.json");
const reasonFile = (dir: string): string => path.join(dir, "crew", "look.md");

async function pick(file: string, inside?: "look"): Promise<LookPick | null> {
  const raw = await readFile(file, "utf8")
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => null);
  const found = Pick.safeParse(inside ? z.object({ [inside]: z.unknown() }).safeParse(raw).data?.[inside] : raw);
  return found.success && (found.data.preset !== null || found.data.mode !== null) ? found.data : null;
}

export async function readLook(dir: string): Promise<LookState> {
  const [chosen, proposal, written] = await Promise.all([pick(choiceFile(dir)), pick(proposalFile(dir)), pick(path.join(dir, "scenario.json"), "look")]);
  const proposed = proposal?.preset ? proposal : null;
  const why = proposed ? await readFile(reasonFile(dir), "utf8").catch(() => "") : "";
  return {
    by: chosen ? "person" : proposed ? "art-director" : written ? "scenario" : null,
    current: chosen ?? proposed ?? written,
    proposed: proposed?.preset ?? null,
    why: why.trim(),
  };
}

export async function chooseLook(dir: string, patch: z.infer<typeof LookPatch>): Promise<void> {
  const { current } = await readLook(dir);
  const base = patch.preset !== undefined && patch.preset !== current?.preset ? EMPTY : (current ?? EMPTY);
  const next = Pick.parse({ ...base, ...patch });
  await mkdir(path.dirname(choiceFile(dir)), { recursive: true });
  await writeFile(choiceFile(dir), `${JSON.stringify({ ...next, mode: next.mode ?? (next.preset === null ? "dark" : null) }, null, 1)}\n`);
}

export async function forgetLook(dir: string): Promise<void> {
  await rm(choiceFile(dir), { force: true });
}

export function planLook(look: LookPick): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(look).filter((entry): entry is [string, string] => entry[1] !== null));
}
