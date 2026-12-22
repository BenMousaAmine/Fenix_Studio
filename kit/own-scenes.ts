import { stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PlanError } from "./plan/errors.ts";
import type { Plan } from "./plan/schema.ts";
import type { SceneKind } from "./scenes/types.ts";

const isKind = (value: unknown): value is SceneKind => {
  const kind = value as Partial<SceneKind> | null;
  return typeof kind === "object" && kind !== null && Array.isArray(kind.slots) && typeof kind.render === "function" && typeof kind.box === "function" && typeof kind.props === "object" && typeof kind.cues === "object";
};

export async function ownScenes(plan: Plan, planDir: string): Promise<Map<string, SceneKind>> {
  const uses = Object.entries(plan.scenes).filter(([, scene]) => scene.use.startsWith("./") || scene.use.startsWith("../"));
  const found = new Map<string, SceneKind>();
  for (const [id, { use }] of uses) {
    if (found.has(use)) continue;
    const file = path.resolve(planDir, use.endsWith(".ts") ? use : `${use}.ts`);
    const fail = (message: string): never => {
      throw new PlanError("plan", [{ path: `scenes.${id}.use`, message }]);
    };
    const info = await stat(file).catch(() => null);
    if (!info) fail(`there is no ${file}`);
    const loaded = await import(`${pathToFileURL(file).href}?at=${info!.mtimeMs}`).catch((error: unknown) => fail(`${path.basename(file)} does not load: ${error instanceof Error ? error.message : String(error)}`));
    const scene = (loaded as { scene?: unknown }).scene;
    if (!isKind(scene)) fail(`${path.basename(file)} must export "scene", made with defineScene`);
    found.set(use, { ...(scene as SceneKind), name: use });
  }
  return found;
}
