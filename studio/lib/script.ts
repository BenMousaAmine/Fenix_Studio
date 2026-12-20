import "server-only";
import { execFile } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { insideProject, KIT_CLI, projectDir, ROOT } from "./paths";
import type { ScriptState } from "./types";

const run = promisify(execFile);

export async function writeScript(id: string, script: Omit<ScriptState, "corrections">): Promise<void> {
  await writeFile(insideProject(id, "script.json"), `${JSON.stringify(script, null, 1)}\n`);
  await run(process.execPath, [KIT_CLI, "words", projectDir(id)], { cwd: ROOT });
  const built = await stat(insideProject(id, "build/index.html")).catch(() => null);
  if (built) await run(process.execPath, [KIT_CLI, "build", insideProject(id, "plan.json")], { cwd: ROOT });
}
