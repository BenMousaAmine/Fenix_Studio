import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";

const run = promisify(execFile);
const CLOUD_STATE = fileURLToPath(new URL("../media/cloud_state.js", import.meta.url));
const CLOUD = path.join(os.homedir(), "Library", "CloudStorage");
const MINE = ["My Drive", "Il mio Drive", "Mon Drive"];
const RECORD = "archive.json";
const HEAVY = ["source", "input", "renders", "work"];
const HEAVY_BYTES = 1_000_000;
const SKIPPED = new Set([RECORD, "job.json", "job.log", ".DS_Store"]);

const Entry = z.object({ path: z.string().min(1), size: z.number(), sha256: z.string().length(64), removed: z.boolean() });
export const Archive = z.object({ version: z.literal(1), archivedAt: z.string(), folder: z.string().min(1), freed: z.number(), files: z.array(Entry) });
export type Archive = z.infer<typeof Archive>;

export interface Destination {
  readonly root: string;
  readonly uploaded: (files: readonly string[]) => Promise<readonly boolean[]>;
  readonly release: (files: readonly string[]) => Promise<readonly boolean[]>;
}

export type Phase = "copy" | "upload" | "restore";
export type Report = (phase: Phase, done: number, total: number) => void;

export interface Patience {
  readonly every: number;
  readonly stall: number;
}

interface Local {
  readonly path: string;
  readonly size: number;
  readonly modified: number;
  readonly sent: boolean;
  readonly removed: boolean;
}

async function cloud(action: "state" | "release", files: readonly string[]): Promise<readonly boolean[]> {
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-cloud-"));
  try {
    const list = path.join(work, "files.json");
    await writeFile(list, JSON.stringify(files));
    const { stdout } = await run("/usr/bin/osascript", ["-l", "JavaScript", CLOUD_STATE, action, list], { maxBuffer: 16 * 1024 * 1024 });
    const answers = z.array(z.boolean()).parse(JSON.parse(stdout));
    return files.map((_, i) => answers[i] === true);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function driveOpen(): Promise<void> {
  await run("/usr/bin/pgrep", ["-x", "Google Drive"]).catch(() => {
    throw new Error("Google Drive is closed: open it and try again");
  });
}

export async function googleDrive(): Promise<Destination> {
  const accounts = (await readdir(CLOUD).catch(() => [])).filter((name) => name.startsWith("GoogleDrive-"));
  if (accounts.length === 0) throw new Error("Google Drive is not set up on this computer");
  if (accounts.length > 1) throw new Error("there is more than one Google Drive account on this computer");
  await driveOpen();
  const account = path.join(CLOUD, accounts[0]!);
  const mine = (await readdir(account)).find((name) => MINE.includes(name));
  if (!mine) throw new Error("the personal folder of Google Drive was not found");
  return {
    root: path.join(account, mine, "FenixVideo", "Archivio"),
    uploaded: async (files) => {
      await driveOpen();
      return cloud("state", files);
    },
    release: (files) => cloud("release", files),
  };
}

async function sizeOf(file: string): Promise<number | null> {
  return stat(file).then(
    (info) => info.size,
    () => null,
  );
}

async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

async function survey(dir: string): Promise<Local[]> {
  const found: Local[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    const relative = path.relative(dir, path.join(entry.parentPath, entry.name));
    const top = relative.split(path.sep)[0]!;
    if (!entry.isFile() || SKIPPED.has(entry.name)) continue;
    const info = await stat(path.join(dir, relative));
    const heavy = HEAVY.includes(top) && info.size >= HEAVY_BYTES;
    found.push({
      path: relative,
      size: info.size,
      modified: info.mtimeMs,
      sent: top !== "build" && !(top === "work" && heavy),
      removed: top === "build" || heavy,
    });
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

const sum = (files: readonly { readonly size: number }[]): number => files.reduce((total, file) => total + file.size, 0);

export async function weigh(dir: string): Promise<{ readonly sent: number; readonly freed: number }> {
  const files = await survey(dir);
  return { sent: sum(files.filter((file) => file.sent)), freed: sum(files.filter((file) => file.removed)) };
}

export async function readArchive(dir: string): Promise<Archive | null> {
  const text = await readFile(path.join(dir, RECORD), "utf8").catch(() => null);
  return text === null ? null : Archive.parse(JSON.parse(text));
}

async function folderName(dir: string): Promise<string> {
  const { title } = z.object({ title: z.string() }).parse(JSON.parse(await readFile(path.join(dir, "project.json"), "utf8")));
  const clean = title.replace(/[/\\:*?"<>|\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80);
  return `${clean || "Video"} (${path.basename(dir)})`;
}

async function settle(files: readonly { readonly file: string; readonly size: number }[], destination: Destination, patience: Patience, report: Report): Promise<void> {
  const total = sum(files);
  let waiting = [...files];
  let moved = Date.now();
  for (;;) {
    const states = await destination.uploaded(waiting.map(({ file }) => file));
    const left = waiting.filter((_, i) => !states[i]);
    if (left.length < waiting.length) moved = Date.now();
    waiting = left;
    report("upload", total - sum(waiting), total);
    if (waiting.length === 0) return;
    if (Date.now() - moved > patience.stall) throw new Error(`the upload is not moving (${waiting.length} files left): nothing was deleted from this computer`);
    await sleep(patience.every);
  }
}

export async function archiveProject(projectDir: string, destination: Destination, report: Report = () => undefined, patience: Patience = { every: 3000, stall: 12 * 3_600_000 }): Promise<Archive> {
  const dir = path.resolve(projectDir);
  if (await readArchive(dir)) throw new Error("this project is already archived");
  const files = await survey(dir);
  const sent = files.filter((file) => file.sent);
  const folder = path.join(destination.root, await folderName(dir));
  const total = sum(sent);
  const hashes = new Map<string, string>();
  let done = 0;
  report("copy", 0, total);
  for (const file of sent) {
    const from = path.join(dir, file.path);
    const to = path.join(folder, file.path);
    const hash = await sha256(from);
    if ((await sizeOf(to)) !== file.size || (await sha256(to)) !== hash) {
      await mkdir(path.dirname(to), { recursive: true });
      await copyFile(from, to);
      if ((await sha256(to)) !== hash) throw new Error(`the copy of ${file.path} differs from the original: nothing was deleted from this computer`);
    }
    hashes.set(file.path, hash);
    done += file.size;
    report("copy", done, total);
  }
  const removed = files.filter((file) => file.removed);
  const archive: Archive = {
    version: 1,
    archivedAt: new Date().toISOString(),
    folder,
    freed: sum(removed),
    files: sent.map((file) => ({ path: file.path, size: file.size, sha256: hashes.get(file.path)!, removed: file.removed })),
  };
  const record = `${JSON.stringify(archive, null, 1)}\n`;
  await writeFile(path.join(folder, RECORD), record);
  await settle([...sent.map((file) => ({ file: path.join(folder, file.path), size: file.size })), { file: path.join(folder, RECORD), size: record.length }], destination, patience, report);
  let held = sent.filter((file) => file.removed).map((file) => path.join(folder, file.path));
  for (let attempt = 0; held.length > 0; attempt++) {
    const released = await destination.release(held);
    held = held.filter((_, i) => !released[i]);
    if (held.length === 0) break;
    if (attempt === 4) throw new Error(`${path.basename(held[0]!)} is not confirmed as safe in the cloud: nothing was deleted from this computer`);
    await sleep(patience.every);
  }
  for (const file of sent) {
    const now = await stat(path.join(dir, file.path)).catch(() => null);
    if (now?.size !== file.size || now.mtimeMs !== file.modified) throw new Error(`${file.path} changed while it was being archived: nothing was deleted from this computer`);
  }
  await writeFile(path.join(dir, RECORD), record);
  await rm(path.join(dir, "build"), { recursive: true, force: true });
  for (const file of removed) await rm(path.join(dir, file.path), { force: true });
  return archive;
}

export async function restoreProject(projectDir: string, rebuild: (planPath: string) => Promise<void>, report: Report = () => undefined): Promise<Archive> {
  const dir = path.resolve(projectDir);
  const archive = await readArchive(dir);
  if (!archive) throw new Error("this project is not archived");
  const files = archive.files.filter((file) => file.removed);
  const total = sum(files);
  let done = 0;
  report("restore", 0, total);
  for (const file of files) {
    const to = path.join(dir, file.path);
    if (path.relative(dir, to).startsWith("..")) throw new Error(`unexpected path in the archive: ${file.path}`);
    if ((await sizeOf(to)) !== file.size || (await sha256(to)) !== file.sha256) {
      const part = `${to}.part`;
      await mkdir(path.dirname(to), { recursive: true });
      await copyFile(path.join(archive.folder, file.path), part);
      if ((await sha256(part)) !== file.sha256) {
        await rm(part, { force: true });
        throw new Error(`${file.path} came back different from the original: the archive was left as it is`);
      }
      await rename(part, to);
    }
    done += file.size;
    report("restore", done, total);
  }
  const plan = path.join(dir, "plan.json");
  if ((await sizeOf(plan)) !== null) await rebuild(plan);
  await rm(path.join(dir, RECORD), { force: true });
  return archive;
}
