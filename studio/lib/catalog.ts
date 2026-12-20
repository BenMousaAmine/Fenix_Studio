import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ROOT } from "./paths";
import type { CatalogItem } from "./catalog-types";

export const PREVIEWS = path.join(ROOT, "kit", "catalog", "previews");

const Text = z.object({ en: z.string(), it: z.string().optional(), fr: z.string().optional() });

const Item = z.object({
  id: z.string(),
  source: z.enum(["fenix", "hyperframes"]),
  type: z.enum(["look", "scene", "block", "component"]),
  name: z.string(),
  title: Text,
  description: Text,
  tags: z.array(z.string()),
  categories: z.array(z.string()),
  orientation: z.enum(["vertical", "horizontal", "square", "any"]),
  duration: z.number().nullable(),
  preview: z.object({ video: z.string().optional(), poster: z.string().optional() }),
  look: z
    .object({ home: z.enum(["dark", "light"]), ground: z.object({ dark: z.string(), light: z.string() }), accent: z.object({ dark: z.string(), light: z.string() }), sheet: z.string() })
    .optional(),
});

function resolveUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith("fenix:") ? `/api/catalog/files/${url.slice("fenix:".length)}` : url;
}

export async function readCatalog(): Promise<CatalogItem[]> {
  const raw = await readFile(path.join(ROOT, "kit", "catalog", "catalog.json"), "utf8").catch(() => "[]");
  return z
    .array(Item)
    .parse(JSON.parse(raw))
    .map((item) => ({
      ...item,
      preview: { video: resolveUrl(item.preview.video), poster: resolveUrl(item.preview.poster) },
      ...(item.look ? { look: { ...item.look, sheet: resolveUrl(item.look.sheet) ?? "" } } : {}),
    }));
}
