import { access, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const Told = z.object({
  idea: z.object({ image: z.string().catch(""), rule: z.string().catch("") }).optional().catch(undefined),
  cast: z.array(z.object({ name: z.string().min(1) })).catch([]),
});

const Marks = z.object({ look: z.string().nullable().catch(null), made: z.string().nullable().catch(null) });
export type Marks = z.infer<typeof Marks>;

const marksFile = (dir: string): string => path.join(dir, "crew", "idea.json");
const ASIDE = ["plan.json", "decisions.json", "critique.json"] as const;

const json = (file: string): Promise<unknown> => readFile(file, "utf8").then(JSON.parse).catch(() => null);

const there = (file: string): Promise<boolean> => access(file).then(() => true, () => false);

async function told(dir: string, file: string): Promise<z.infer<typeof Told> | null> {
  const parsed = Told.safeParse(await json(path.join(dir, file)));
  return parsed.success ? parsed.data : null;
}

export async function ideaOf(dir: string, file = "scenario.json"): Promise<string | null> {
  return (await told(dir, file))?.idea?.image.trim() || null;
}

export async function ideaLine(dir: string): Promise<string | null> {
  const idea = (await told(dir, "scenario.json"))?.idea;
  return idea?.image ? [idea.image, idea.rule].filter(Boolean).join(" ") : null;
}

export async function readMarks(dir: string): Promise<Marks> {
  const parsed = Marks.safeParse(await json(marksFile(dir)));
  return parsed.success ? parsed.data : { look: null, made: null };
}

export async function mark(dir: string, change: Partial<Marks>): Promise<void> {
  const next = { ...(await readMarks(dir)), ...change };
  await mkdir(path.dirname(marksFile(dir)), { recursive: true });
  await writeFile(marksFile(dir), `${JSON.stringify(next, null, 1)}\n`);
}

export async function missingCast(dir: string): Promise<string[] | null> {
  const cast = (await told(dir, "scenario.json"))?.cast ?? [];
  if (cast.length === 0) return null;
  const made = await Promise.all(cast.map(({ name }) => there(path.join(dir, "models", name, "parts.json"))));
  return cast.flatMap(({ name }, i) => (made[i] ? [] : [name]));
}

export async function setAside(dir: string, now: Date): Promise<boolean> {
  const idea = await ideaOf(dir);
  if (!idea || (await readMarks(dir)).made === idea) return false;
  await mark(dir, { made: idea });
  if (!(await there(path.join(dir, "plan.json")))) return false;
  const shelf = path.join(dir, "previous", now.toISOString().slice(0, 19).replaceAll(":", "-"));
  await mkdir(shelf, { recursive: true });
  for (const name of ASIDE) if (await there(path.join(dir, name))) await rename(path.join(dir, name), path.join(shelf, name));
  return true;
}
