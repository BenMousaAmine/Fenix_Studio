import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const KEEP = 14;
const OWN_LEAST = 0.6;
const ALIKE = 0.34;

const Scenario = z.object({
  title: z.string().catch(""),
  pitch: z.string().catch(""),
  idea: z.object({ image: z.string().catch(""), rule: z.string().catch("") }).optional().catch(undefined),
  beats: z.array(z.object({ see: z.string().catch("") })).catch([]),
});

const Plan = z.object({
  duration: z.number().optional(),
  scenes: z.record(z.string(), z.object({ use: z.string(), props: z.record(z.string(), z.unknown()).catch({}) })).catch({}),
  shots: z.array(z.object({ at: z.unknown(), scene: z.string().optional() })).catch([]),
});

type Plan = z.infer<typeof Plan>;

export interface Past {
  readonly id: string;
  readonly title: string;
  readonly idea: string;
  readonly opening: string;
  readonly ending: string;
  readonly kinds: readonly string[];
}

const json = (file: string): Promise<unknown> => readFile(file, "utf8").then(JSON.parse).catch(() => null);

const short = (text: string, most: number): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= most ? flat : `${flat.slice(0, most).replace(/\s+\S*$/, "")}…`;
};

export async function readPlan(dir: string): Promise<Plan | null> {
  const parsed = Plan.safeParse(await json(path.join(dir, "plan.json")));
  return parsed.success ? parsed.data : null;
}

export function kindsOf(plan: Plan): string[] {
  return plan.shots.flatMap((shot) => (shot.scene && plan.scenes[shot.scene] ? [plan.scenes[shot.scene]!.use] : []));
}

export async function pastVideos(projects: string, except: string): Promise<Past[]> {
  const names = (await readdir(projects).catch(() => [])).filter((name) => name !== except && /^[a-z0-9][a-z0-9-]*$/.test(name));
  const dated = await Promise.all(names.map(async (name) => ({ name, at: await stat(path.join(projects, name, "project.json")).then((info) => info.mtimeMs, () => 0) })));
  const recent = dated.filter((item) => item.at > 0).sort((a, b) => b.at - a.at).slice(0, KEEP);
  const read = await Promise.all(
    recent.map(async ({ name }): Promise<Past | null> => {
      const dir = path.join(projects, name);
      const scenario = Scenario.safeParse(await json(path.join(dir, "scenario.json")));
      const plan = await readPlan(dir);
      if (!scenario.success && !plan) return null;
      const told = scenario.success ? scenario.data : null;
      return {
        id: name,
        title: told?.title || name,
        idea: short(told?.idea?.image || told?.pitch || "", 220),
        opening: short(told?.beats[0]?.see ?? "", 130),
        ending: short(told?.beats.at(-1)?.see ?? "", 130),
        kinds: plan ? kindsOf(plan) : [],
      };
    }),
  );
  return read.filter((item): item is Past => item !== null && (item.idea !== "" || item.kinds.length > 0));
}

export function recall(past: readonly Past[]): string[] {
  return past.filter((item) => item.idea).map((item) => `- "${item.title}": ${item.idea}${item.opening ? ` Opens with: ${item.opening}` : ""}${item.ending ? ` Ends with: ${item.ending}` : ""}`);
}

function owns(scene: Plan["scenes"][string]): boolean {
  if (scene.use.startsWith("./")) return true;
  const actors = Object.values((scene.props["actors"] ?? {}) as Readonly<Record<string, { readonly model?: unknown }>>);
  const models = [scene.props["model"], ...actors.map((actor) => actor?.model)];
  return models.some((model) => typeof model === "string" && !model.startsWith("fenix:"));
}

const seconds = (value: unknown): number | null => (typeof value === "number" ? value : null);

export function ownShare(plan: Plan): number | null {
  const times = plan.shots.map((shot) => seconds(shot.at));
  if (times.length === 0 || times.some((time) => time === null)) {
    const used = plan.shots.flatMap((shot) => (shot.scene && plan.scenes[shot.scene] ? [plan.scenes[shot.scene]!] : []));
    return used.length === 0 ? null : used.filter(owns).length / used.length;
  }
  const end = plan.duration ?? times.at(-1)! + 2;
  const own = plan.shots.reduce((sum, shot, i) => {
    const scene = shot.scene ? plan.scenes[shot.scene] : undefined;
    return sum + (scene && owns(scene) ? (times[i + 1] ?? end) - times[i]! : 0);
  }, 0);
  return own / Math.max(0.1, end - times[0]!);
}

const condensed = (kinds: readonly string[]): string[] => kinds.filter((kind, i) => kind !== kinds[i - 1]);

export function apart(a: readonly string[], b: readonly string[]): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]! / Math.max(a.length, b.length, 1);
}

export function borrowed(plan: Plan, past: readonly Past[]): string[] {
  const share = ownShare(plan);
  const kinds = condensed(kindsOf(plan));
  const ready = kinds.filter((kind) => kind !== "stage-3d" && !kind.startsWith("./"));
  const twin = ready.length < 3 ? undefined : past.find((item) => item.kinds.length > 0 && apart(kinds, condensed(item.kinds)) <= ALIKE);
  return [
    ...(share !== null && share < OWN_LEAST ? [`only ${Math.round(share * 100)}% of the video shows things made for it, the rest is ready scenes (${[...new Set(ready)].join(", ")}); at least ${OWN_LEAST * 100}% must be the idea of the scenario, staged with stage-3d and the objects of its cast`] : []),
    ...(twin ? [`the video has the same sequence of scenes as "${twin.title}" (${condensed(twin.kinds).join(", ")}): it must have a structure of its own`] : []),
  ];
}
