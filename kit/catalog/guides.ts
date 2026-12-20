import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sceneKinds } from "../scenes/index.ts";
import { FENIX_BLOCKS, type FenixBlock } from "./fenix.ts";

export const GUIDES_DIR = fileURLToPath(new URL("../../docs/guides", import.meta.url));

const NOTE = "Generated from kit/catalog/fenix.ts by `fenix guides`. Do not edit: change the catalog and run the command again.";
const INTRO =
  '`scenes` maps an id (lowercase, digits, dashes) to `{ "use": kind, "props": {...}, "cues": {...} }`. Cues are times (one, or a list where marked "list"). Unmarked cues are optional. Keep texts short: the kit scales a scene between 80% and 120% to fit the safe area and refuses it if it does not fit at 80%.';
const BLANK = "- `blank` (split or full): nothing; no props.";
const TONES = "Tones everywhere: `plain`, `concept` (the idea; teal unless the look says otherwise), `loss` (the problem, the cost), `payoff` (the result).";

const full = (block: FenixBlock): boolean => sceneKinds.get(block.kind)?.slots.includes("full") ?? false;

function slots(block: FenixBlock): string {
  const found = sceneKinds.get(block.kind)?.slots ?? [];
  return [...(found.includes("panel") ? ["split"] : []), ...(found.includes("full") ? ["full"] : [])].join(" or ");
}

function reference(title: string, blocks: readonly FenixBlock[]): string {
  return [`# ${title}`, "", NOTE, "", INTRO, "", ...blocks.map((block) => `- \`${block.kind}\` ${block.guide}`), BLANK, "", TONES, ""].join("\n");
}

export function sceneGuides(): Readonly<Record<string, string>> {
  return {
    "scenes.md": reference("Scenes", FENIX_BLOCKS),
    "scenes-3d.md": reference("Scenes for videos without footage", FENIX_BLOCKS.filter(full)),
    "scenes-index.md": ["# Scene kinds", "", NOTE, "", ...FENIX_BLOCKS.map((block) => `- \`fenix/${block.kind}\` (${slots(block)}): ${block.description.en}`), ""].join("\n"),
  };
}

export async function writeGuides(): Promise<string[]> {
  await mkdir(GUIDES_DIR, { recursive: true });
  const files = Object.entries(sceneGuides());
  await Promise.all(files.map(([name, text]) => writeFile(path.join(GUIDES_DIR, name), text)));
  return files.map(([name]) => name);
}
