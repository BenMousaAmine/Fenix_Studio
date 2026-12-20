import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const Sound = z.object({
  file: z.string().min(1),
  onset: z.number().nonnegative(),
  duration: z.number().positive(),
  source: z.string(),
  licence: z.string(),
  resale: z.boolean().optional(),
});

const Track = z.object({
  file: z.string().min(1),
  duration: z.number().positive(),
  source: z.string(),
  licence: z.string(),
  resale: z.boolean().optional(),
});

export type Sound = z.output<typeof Sound>;
export type Track = z.output<typeof Track>;

export interface Library {
  readonly root: string;
  readonly sounds: ReadonlyMap<string, Sound>;
  readonly tracks: ReadonlyMap<string, Track>;
}

export const DEFAULT_LIBRARY = fileURLToPath(new URL("../library", import.meta.url));

async function manifest<T extends z.ZodType>(file: string, entry: T): Promise<Map<string, z.output<T>>> {
  const parsed = z.record(z.string(), entry).parse(JSON.parse(await readFile(file, "utf8")));
  return new Map(Object.entries(parsed));
}

export async function loadLibrary(root = process.env["FENIX_LIBRARY"] ?? DEFAULT_LIBRARY): Promise<Library> {
  return {
    root,
    sounds: await manifest(path.join(root, "sfx", "manifest.json"), Sound),
    tracks: await manifest(path.join(root, "music", "manifest.json"), Track),
  };
}

export function soundPath(library: Library, sound: Sound): string {
  return path.join(library.root, "sfx", sound.file);
}

export function trackPath(library: Library, track: Track): string {
  return path.join(library.root, "music", track.file);
}

export function trialOnly(library: Library, sounds: readonly string[], track: string | null): string[] {
  const used = [...new Set(sounds)].filter((name) => library.sounds.get(name)?.resale !== true);
  return track !== null && library.tracks.get(track)?.resale !== true ? [track, ...used] : used;
}
