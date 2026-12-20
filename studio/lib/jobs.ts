import "server-only";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { KIT_CLI, ROOT } from "./paths";
import type { JobKind } from "./types";

const Progress = z.object({
  target: z.string(),
  index: z.number(),
  targets: z.number(),
  phase: z.enum(["3d", "video", "check", "voice", "copy", "upload", "restore"]),
  quality: z.enum(["raster", "eevee", "cycles"]),
  done: z.number(),
  total: z.number(),
});

const Job = z.object({
  kind: z.enum(["prepare", "build", "check", "render", "agent", "study", "review", "export", "voice", "archive", "restore"]),
  status: z.enum(["running", "done", "failed"]),
  startedAt: z.number(),
  endedAt: z.number().optional(),
  pid: z.number().optional(),
  error: z.string().optional(),
  progress: Progress.extend({ since: z.number() }).optional(),
});

export type Job = z.infer<typeof Job>;

const TAIL_CHARS = 4000;
const PROGRESS = "@progress ";

const jobFile = (dir: string): string => path.join(dir, "job.json");

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function readJob(dir: string): Promise<Job | null> {
  const job = await readFile(jobFile(dir), "utf8").then(
    (text) => Job.parse(JSON.parse(text)),
    () => null,
  );
  if (job?.status === "running" && (job.pid === undefined || !alive(job.pid))) {
    const failed: Job = { ...job, status: "failed", endedAt: Date.now(), error: job.error ?? "interrupted" };
    await writeFile(jobFile(dir), JSON.stringify(failed));
    return failed;
  }
  return job;
}

export interface JobOptions {
  readonly onDone?: (ok: boolean) => Promise<void>;
  readonly onLine?: (line: string) => void;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
}

export async function runJob(dir: string, kind: JobKind, command: string, args: readonly string[], options: JobOptions = {}): Promise<Job> {
  const { onDone, onLine, cwd, env } = options;
  const current = await readJob(dir);
  if (current?.status === "running") throw new Error("a job is already running for this project");
  const archived = await stat(path.join(dir, "archive.json")).then(
    () => true,
    () => false,
  );
  if (archived && kind !== "restore") throw new Error("this project is archived: bring it back first");
  const log = createWriteStream(path.join(dir, "job.log"));
  const child = spawn(command, [...args], { cwd: cwd ?? ROOT, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let tail = "";
  let pending = "";
  let finished = false;
  let writes = Promise.resolve();
  let progress: Job["progress"];
  let savedAt = 0;
  const save = (next: Job): Promise<void> => {
    writes = writes.then(() => writeFile(jobFile(dir), JSON.stringify(next)));
    return writes;
  };
  const advance = (line: string): void => {
    let raw: unknown;
    try {
      raw = JSON.parse(line.slice(PROGRESS.length));
    } catch {
      return;
    }
    const parsed = Progress.safeParse(raw);
    if (!parsed.success || finished) return;
    const next = parsed.data;
    const same = progress && progress.index === next.index && progress.phase === next.phase;
    progress = { ...next, since: same && progress ? progress.since : Date.now() };
    if (same && next.done < next.total && Date.now() - savedAt < 1000) return;
    savedAt = Date.now();
    void save({ ...job, progress });
  };
  const collect = (chunk: Buffer): void => {
    log.write(chunk);
    tail = (tail + chunk.toString("utf8")).slice(-TAIL_CHARS);
  };
  child.stdout.on("data", (chunk: Buffer) => {
    collect(chunk);
    pending += chunk.toString("utf8");
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith(PROGRESS)) advance(line);
      else if (line.trim()) onLine?.(line);
    }
  });
  child.stderr.on("data", collect);
  const job: Job = { kind, status: "running", startedAt: Date.now(), ...(child.pid === undefined ? {} : { pid: child.pid }) };
  await save(job);
  const finish = async (ok: boolean, error?: string): Promise<void> => {
    if (finished) return;
    finished = true;
    log.end();
    const done: Job = { ...job, status: ok ? "done" : "failed", endedAt: Date.now(), ...(ok ? {} : { error: error ?? tail.split("\n").filter((line) => !line.startsWith(PROGRESS)).join("\n").trim() }) };
    await save(done);
    if (onDone) await onDone(ok).catch(() => undefined);
  };
  child.on("error", (error) => void finish(false, error.message));
  child.on("close", (code) => void finish(code === 0));
  return job;
}

export async function stopJob(dir: string, kind: JobKind): Promise<void> {
  const job = await readJob(dir);
  if (job?.status === "running" && job.kind === kind && job.pid !== undefined) process.kill(job.pid);
}

export function runKit(dir: string, kind: JobKind, args: readonly string[], onDone?: (ok: boolean) => Promise<void>): Promise<Job> {
  return runJob(dir, kind, process.execPath, [KIT_CLI, ...args], { env: { FENIX_PROGRESS: "1" }, ...(onDone ? { onDone } : {}) });
}
