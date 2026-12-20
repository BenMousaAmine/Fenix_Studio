import "server-only";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { runKit, stopJob } from "./jobs";
import { KIT_CLI, projectDir, ROOT } from "./paths";
import type { ArchiveInfo, ArchiveWeight } from "./types";

const run = promisify(execFile);

const Weight = z.object({ sent: z.number(), freed: z.number() });

const Record = z.object({ archivedAt: z.string(), files: z.array(z.object({ size: z.number(), removed: z.boolean() })) });

export async function archiveInfo(id: string): Promise<ArchiveInfo | null> {
  const text = await readFile(path.join(projectDir(id), "archive.json"), "utf8").catch(() => null);
  if (text === null) return null;
  const record = Record.parse(JSON.parse(text));
  const total = (files: readonly { readonly size: number }[]): number => files.reduce((sum, file) => sum + file.size, 0);
  return { at: record.archivedAt, sent: total(record.files), back: total(record.files.filter((file) => file.removed)) };
}

export async function weighProject(id: string): Promise<ArchiveWeight> {
  const { stdout } = await run(process.execPath, [KIT_CLI, "archive", projectDir(id), "--weigh"], { cwd: ROOT });
  return Weight.parse(JSON.parse(stdout));
}

export async function cancelArchive(id: string): Promise<void> {
  await stopJob(projectDir(id), "archive");
}

export async function startArchive(id: string, action: "archive" | "restore"): Promise<void> {
  await runKit(projectDir(id), action, [action, projectDir(id)]);
}
