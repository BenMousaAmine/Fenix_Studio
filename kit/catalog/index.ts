import { execFile } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import { LOOKS } from "../theme/looks/index.ts";
import { FENIX_BLOCKS, type LocalText } from "./fenix.ts";

const run = promisify(execFile);

export const CATALOG_DIR = fileURLToPath(new URL(".", import.meta.url));
export const PREVIEWS_DIR = fileURLToPath(new URL("./previews", import.meta.url));
const HYPERFRAMES_FILE = fileURLToPath(new URL("./hyperframes.json", import.meta.url));
const CATALOG_FILE = fileURLToPath(new URL("./catalog.json", import.meta.url));
const BIN = fileURLToPath(new URL("../../node_modules/.bin/hyperframes", import.meta.url));

export const CATEGORIES = ["look", "fenix", "3d", "transition", "text", "overlay", "captions", "background", "data", "ui", "effect"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface CatalogItem {
  readonly id: string;
  readonly source: "fenix" | "hyperframes";
  readonly type: "look" | "scene" | "block" | "component";
  readonly name: string;
  readonly title: Partial<LocalText> & { readonly en: string };
  readonly description: Partial<LocalText> & { readonly en: string };
  readonly tags: readonly string[];
  readonly categories: readonly Category[];
  readonly orientation: "vertical" | "horizontal" | "square" | "any";
  readonly duration: number | null;
  readonly preview: { readonly video?: string; readonly poster?: string };
  readonly look?: CatalogLook;
}

export interface CatalogLook {
  readonly home: "dark" | "light";
  readonly ground: Readonly<Record<"dark" | "light", string>>;
  readonly accent: Readonly<Record<"dark" | "light", string>>;
  readonly sheet: string;
}

const HyperframesItem = z.object({
  name: z.string(),
  type: z.enum(["block", "component"]),
  title: z.string(),
  description: z.string().default(""),
  tags: z.array(z.string()).default([]),
  dimensions: z.object({ width: z.number(), height: z.number() }).optional(),
  duration: z.number().optional(),
  preview: z.object({ video: z.string().optional(), poster: z.string().optional() }).optional(),
});

const RULES: readonly [Category, readonly string[]][] = [
  ["3d", ["three-js", "3d-object", "3d", "webgl"]],
  ["transition", ["transition", "transition-primitive", "transitions-dev-port"]],
  ["text", ["typography", "text", "title-card", "kinetic", "handwritten"]],
  ["overlay", ["overlay", "lower-third", "hud"]],
  ["captions", ["captions", "caption-style"]],
  ["background", ["background", "texture", "shader", "webgpu-shader"]],
  ["data", ["data", "chart", "map", "number", "stat", "compare"]],
  ["ui", ["mock-ui", "ui-props", "ui", "chat", "social", "product-demo", "showcase", "app", "cursor", "notifications"]],
  ["effect", ["effect", "vfx", "camera", "motion-primitive", "reveal"]],
];

function categoriesOf(tags: readonly string[], fenix: boolean): Category[] {
  const found = RULES.filter(([, keys]) => tags.some((tag) => keys.includes(tag) || keys.some((key) => tag.startsWith(`${key}-`)))).map(([category]) => category);
  return fenix ? ["fenix", ...found] : found;
}

function orientationOf(width: number | undefined, height: number | undefined): CatalogItem["orientation"] {
  if (!width || !height) return "any";
  if (height > width * 1.1) return "vertical";
  if (width > height * 1.1) return "horizontal";
  return "square";
}

export async function refreshHyperframes(): Promise<number> {
  const { stdout } = await run(BIN, ["catalog", "--json"], {
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_NO_UPDATE_CHECK: "1", DO_NOT_TRACK: "1" },
  });
  const items = z.array(HyperframesItem).parse(JSON.parse(stdout));
  await writeFile(HYPERFRAMES_FILE, `${JSON.stringify(items, null, 1)}\n`);
  return items.length;
}

async function exists(file: string): Promise<boolean> {
  return stat(file).then(
    () => true,
    () => false,
  );
}

export async function buildCatalog(): Promise<CatalogItem[]> {
  const hyperframes = z.array(HyperframesItem).parse(JSON.parse(await readFile(HYPERFRAMES_FILE, "utf8")));
  const fenix = await Promise.all(
    FENIX_BLOCKS.map(async (block): Promise<CatalogItem> => {
      const video = (await exists(`${PREVIEWS_DIR}/${block.kind}.mp4`)) ? `fenix:${block.kind}.mp4` : undefined;
      const poster = (await exists(`${PREVIEWS_DIR}/${block.kind}.jpg`)) ? `fenix:${block.kind}.jpg` : undefined;
      return {
        id: `fenix/${block.kind}`,
        source: "fenix",
        type: "scene",
        name: block.kind,
        title: block.title,
        description: block.description,
        tags: [...block.tags, block.layout],
        categories: categoriesOf(block.tags, true),
        orientation: block.layout === "full" ? "vertical" : "square",
        duration: block.duration,
        preview: { ...(video ? { video } : {}), ...(poster ? { poster } : {}) },
      };
    }),
  );
  const looks = Object.values(LOOKS).map(
    ({ name, title, intent, home, palettes }): CatalogItem => ({
      id: `look/${name}`,
      source: "fenix",
      type: "look",
      name,
      title,
      description: intent,
      tags: ["look", home],
      categories: ["look"],
      orientation: "vertical",
      duration: null,
      preview: { video: `fenix:look-${name}.mp4`, poster: `fenix:look-${name}-poster.jpg` },
      look: { home, ground: { dark: palettes.dark.ground, light: palettes.light.ground }, accent: { dark: palettes.dark.concept, light: palettes.light.concept }, sheet: `fenix:look-${name}.jpg` },
    }),
  );
  const items: CatalogItem[] = [
    ...looks,
    ...fenix,
    ...hyperframes.map(
      (item): CatalogItem => ({
        id: `hyperframes/${item.name}`,
        source: "hyperframes",
        type: item.type,
        name: item.name,
        title: { en: item.title },
        description: { en: item.description },
        tags: item.tags,
        categories: categoriesOf(item.tags, false),
        orientation: orientationOf(item.dimensions?.width, item.dimensions?.height),
        duration: item.duration ?? null,
        preview: { ...(item.preview?.video ? { video: item.preview.video } : {}), ...(item.preview?.poster ? { poster: item.preview.poster } : {}) },
      }),
    ),
  ];
  await writeFile(CATALOG_FILE, `${JSON.stringify(items)}\n`);
  return items;
}
