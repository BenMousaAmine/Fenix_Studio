import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const KEEP = 400;
const TAIL_CHARS = 4000;

const Event = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), text: z.string(), at: z.number(), images: z.array(z.string()).optional() }),
  z.object({ kind: z.literal("text"), text: z.string(), at: z.number() }),
  z.object({ kind: z.literal("tool"), name: z.string(), detail: z.string(), at: z.number(), sheet: z.string().optional() }),
  z.object({ kind: z.literal("result"), ok: z.boolean(), text: z.string(), context: z.number(), output: z.number(), at: z.number() }),
  z.object({ kind: z.literal("error"), text: z.string(), at: z.number() }),
]);

export type CrewEvent = z.infer<typeof Event>;

const Usage = z
  .object({
    input_tokens: z.number().default(0),
    output_tokens: z.number().default(0),
    cache_creation_input_tokens: z.number().default(0),
    cache_read_input_tokens: z.number().default(0),
  })
  .partial();

const Line = z.object({
  type: z.string(),
  subtype: z.string().optional(),
  session_id: z.string().optional(),
  is_error: z.boolean().optional(),
  result: z.string().optional(),
  total_cost_usd: z.number().optional(),
  message: z
    .object({
      content: z.array(z.object({ type: z.string(), text: z.string().optional(), name: z.string().optional(), input: z.record(z.string(), z.unknown()).optional() })).optional(),
      usage: Usage.optional(),
    })
    .optional(),
  usage: Usage.optional(),
});

export interface Desk {
  readonly events: string;
  readonly session: string;
  readonly job: string;
  readonly log: string;
}

export const sharedDesk = (dir: string): Desk => ({
  events: path.join(dir, "agent", "events.jsonl"),
  session: path.join(dir, "agent", "session.json"),
  job: path.join(dir, "job.json"),
  log: path.join(dir, "job.log"),
});

export const ownDesk = (dir: string, role: string): Desk => ({
  events: path.join(dir, "agent", role, "events.jsonl"),
  session: path.join(dir, "agent", role, "session.json"),
  job: path.join(dir, "agent", role, "job.json"),
  log: path.join(dir, "agent", role, "job.log"),
});

export interface Launch {
  readonly desk: Desk;
  readonly cwd: string;
  readonly message: string;
  readonly images?: readonly string[];
  readonly system: string;
  readonly model: string;
  readonly tools: readonly string[];
  readonly builtins: readonly string[];
  readonly addDirs: readonly string[];
  readonly fresh?: boolean;
}

export interface Outcome {
  readonly ok: boolean;
  readonly text: string;
  readonly seconds: number;
  readonly first: number | null;
  readonly context: number;
  readonly input: number;
  readonly cached: number;
  readonly output: number;
  readonly cost: number;
}

export interface Running {
  readonly done: Promise<Outcome>;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function working(desk: Desk): Promise<boolean> {
  return readFile(desk.job, "utf8").then(
    (text) => {
      const job = z.object({ status: z.string(), pid: z.number().optional() }).safeParse(JSON.parse(text));
      return job.success && job.data.status === "running" && job.data.pid !== undefined && alive(job.data.pid);
    },
    () => false,
  );
}

export async function stop(desk: Desk): Promise<boolean> {
  if (!(await working(desk))) return false;
  const { pid, kind } = z.object({ pid: z.number(), kind: z.string() }).parse(JSON.parse(await readFile(desk.job, "utf8")));
  if (kind !== "agent") return false;
  process.kill(pid, "SIGTERM");
  for (let wait = 0; wait < 40 && alive(pid); wait++) await new Promise((resolve) => setTimeout(resolve, 100));
  return true;
}

export async function readEvents(desk: Desk): Promise<CrewEvent[]> {
  const raw = await readFile(desk.events, "utf8").catch(() => "");
  return raw
    .split("\n")
    .filter(Boolean)
    .slice(-KEEP)
    .flatMap((line) => {
      const parsed = Event.safeParse(JSON.parse(line));
      return parsed.success ? [parsed.data] : [];
    });
}

async function readSession(desk: Desk): Promise<string | null> {
  return readFile(desk.session, "utf8").then(
    (text) => z.object({ session: z.string() }).parse(JSON.parse(text)).session,
    () => null,
  );
}

function detail(name: string, input: Record<string, unknown> | undefined): string {
  const value = input?.["file_path"] ?? input?.["command"] ?? input?.["pattern"] ?? input?.["query"] ?? input?.["path"] ?? "";
  const textValue = typeof value === "string" ? value : "";
  if (name === "WebSearch") return textValue;
  return name === "Bash" ? textValue.replace("node ../../kit/cli.ts ", "fenix ") : path.basename(textValue);
}

function sheetOf(name: string, input: Record<string, unknown> | undefined): { sheet?: string } {
  const file = name === "Read" ? input?.["file_path"] : undefined;
  const found = typeof file === "string" ? /(?:^|\/)look\/(look-\d+\.jpg)$/.exec(file)?.[1] : undefined;
  return found ? { sheet: found } : {};
}

export async function launch(run: Launch): Promise<Running> {
  if (await working(run.desk)) throw new Error("busy");
  await Promise.all([run.desk.events, run.desk.session, run.desk.job, run.desk.log].map((file) => mkdir(path.dirname(file), { recursive: true })));
  let queue: Promise<void> = Promise.resolve();
  const push = (event: CrewEvent): void => {
    queue = queue.then(() => appendFile(run.desk.events, `${JSON.stringify(event)}\n`)).catch(() => undefined);
  };
  const images = run.images ?? [];
  push({ kind: "user", text: run.message, at: Date.now(), ...(images.length > 0 ? { images: [...images] } : {}) });
  const session = run.fresh ? null : await readSession(run.desk);
  const args = [
    "-p", images.length > 0 ? `${run.message}\n\nAttached images (open each one with Read and look at it): ${images.map((name) => `refs/${name}`).join(", ")}` : run.message,
    "--output-format", "stream-json", "--verbose",
    "--model", run.model,
    "--permission-mode", "dontAsk",
    "--tools", run.builtins.join(","),
    "--allowedTools", run.tools.join(" "),
    "--setting-sources", "",
    "--settings", '{"autoMemoryEnabled":false}',
    "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
    "--disable-slash-commands", "--no-chrome",
    ...run.addDirs.flatMap((dir) => ["--add-dir", dir]),
    "--system-prompt", run.system,
    ...(session ? ["--resume", session] : []),
  ];
  const startedAt = Date.now();
  const log = createWriteStream(run.desk.log);
  const child = spawn(process.env["FENIX_CLAUDE"] ?? "claude", args, { cwd: run.cwd, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" } });
  const job = { kind: "agent", status: "running", startedAt, ...(child.pid === undefined ? {} : { pid: child.pid }) };
  await writeFile(run.desk.job, JSON.stringify(job));
  let context = 0;
  let first: number | null = null;
  let output = 0;
  let resulted = false;
  let ok = false;
  let text = "";
  let cost = 0;
  let input = 0;
  let cached = 0;
  let spent = 0;
  let tail = "";
  let pending = "";
  const read = (line: string): void => {
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      return;
    }
    const parsed = Line.safeParse(raw);
    if (!parsed.success) return;
    const data = parsed.data;
    if (data.type === "system" && data.subtype === "init" && data.session_id) {
      void writeFile(run.desk.session, JSON.stringify({ session: data.session_id }));
    }
    if (data.type === "assistant" && data.message) {
      const usage = data.message.usage;
      if (usage) {
        context = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.output_tokens ?? 0);
        if (first === null && !session) first = context - (usage.output_tokens ?? 0);
        output += usage.output_tokens ?? 0;
      }
      for (const block of data.message.content ?? []) {
        if (block.type === "text" && block.text?.trim()) push({ kind: "text", text: block.text.trim(), at: Date.now() });
        if (block.type === "tool_use" && block.name) push({ kind: "tool", name: block.name, detail: detail(block.name, block.input), at: Date.now(), ...sheetOf(block.name, block.input) });
      }
    }
    if (data.type === "result") {
      resulted = true;
      ok = data.subtype === "success" && !data.is_error;
      text = data.result ?? "";
      cost = data.total_cost_usd ?? 0;
      input = (data.usage?.input_tokens ?? 0) + (data.usage?.cache_creation_input_tokens ?? 0);
      cached = data.usage?.cache_read_input_tokens ?? 0;
      spent = data.usage?.output_tokens ?? output;
      push({ kind: "result", ok, text, context, output, at: Date.now() });
    }
  };
  child.stdout.on("data", (chunk: Buffer) => {
    log.write(chunk);
    pending += chunk.toString("utf8");
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) read(line);
  });
  child.stderr.on("data", (chunk: Buffer) => {
    log.write(chunk);
    tail = (tail + chunk.toString("utf8")).slice(-TAIL_CHARS);
  });
  const done = new Promise<Outcome>((resolve) => {
    let finished = false;
    const finish = async (clean: boolean, error?: string): Promise<void> => {
      if (finished) return;
      finished = true;
      if (pending.trim()) read(pending);
      log.end();
      if (!clean && !resulted) push({ kind: "error", text: "stopped before finishing", at: Date.now() });
      await queue;
      const endedAt = Date.now();
      await writeFile(run.desk.job, JSON.stringify({ ...job, status: clean ? "done" : "failed", endedAt, ...(clean ? {} : { error: error ?? tail.trim() }) })).catch(() => undefined);
      resolve({ ok: clean && ok, text, seconds: Math.round((endedAt - startedAt) / 1000), first, context, input, cached, output: spent || output, cost });
    };
    child.on("error", (error) => void finish(false, error.message));
    child.on("close", (code) => void finish(code === 0));
  });
  return { done };
}
