import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./paths";

const TASTE = path.join(ROOT, "taste", "gusto.md");

export async function readTaste(): Promise<string> {
  return readFile(TASTE, "utf8").catch(() => "");
}

export async function writeTaste(text: string): Promise<void> {
  await mkdir(path.dirname(TASTE), { recursive: true });
  await writeFile(TASTE, text.endsWith("\n") || text === "" ? text : `${text}\n`);
}
