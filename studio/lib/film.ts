import "server-only";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { projectDir, PROJECTS } from "./paths";
import { capture } from "./preview";
import type { FilmInfo } from "./types";

const run = promisify(execFile);

const FRAMES = 22;
const RETRY_MS = 600_000;
const FILMS = path.join(PROJECTS, ".film");

interface Desk {
  last: Promise<void>;
  readonly waiting: Set<string>;
  readonly failed: Map<string, number>;
}

const desk = ((globalThis as { __fenixFilms?: Desk }).__fenixFilms ??= { last: Promise.resolve(), waiting: new Set(), failed: new Map() });

export function filmFile(id: string, version: string): string {
  projectDir(id);
  if (!/^\d+$/.test(version)) throw new Error(`invalid film version: ${version}`);
  return path.join(FILMS, `${id}.${version}.jpg`);
}

async function versions(id: string): Promise<string[]> {
  const names = await readdir(FILMS).catch(() => []);
  return names.filter((name) => name.startsWith(`${id}.`) && name.endsWith(".jpg")).map((name) => name.slice(id.length + 1, -".jpg".length));
}

async function shoot(id: string, version: string, duration: number): Promise<void> {
  const work = await mkdtemp(path.join(os.tmpdir(), "fenix-film-"));
  try {
    const times = Array.from({ length: FRAMES }, (_, index) => Math.min(duration - 0.05, ((index + 0.5) / FRAMES) * duration));
    const frames = await capture(id, times, path.join(work, "frames"));
    if (frames.length !== FRAMES) throw new Error(`${frames.length} frames of ${FRAMES}`);
    const strip = path.join(work, "film.jpg");
    await run("ffmpeg", ["-v", "error", "-y", "-pattern_type", "glob", "-i", path.join(work, "frames", "*.png"), "-vf", `scale=120:214,tile=${FRAMES}x1`, "-frames:v", "1", "-q:v", "3", strip]);
    await mkdir(FILMS, { recursive: true });
    const old = await versions(id);
    const part = `${filmFile(id, version)}.part`;
    await copyFile(strip, part);
    await rename(part, filmFile(id, version));
    await Promise.all(old.filter((item) => item !== version).map((item) => rm(filmFile(id, item), { force: true })));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function order(id: string, version: string, duration: number): void {
  const key = `${id}.${version}`;
  if (desk.waiting.has(key)) return;
  desk.waiting.add(key);
  desk.last = desk.last
    .then(() => shoot(id, version, duration))
    .catch((error: unknown) => {
      desk.failed.set(key, Date.now());
      console.error(`film for ${id} failed`, error);
    })
    .finally(() => desk.waiting.delete(key));
}

export async function filmState(id: string, built: number | null, duration: number | null, busy: boolean): Promise<{ film: FilmInfo | null; filming: boolean }> {
  if (built === null || duration === null) return { film: null, filming: false };
  const version = String(Math.round(built));
  const ready = await versions(id);
  const shown = ready.includes(version) ? version : ready[0];
  const film = shown === undefined ? null : { src: `/api/projects/${id}/film?v=${shown}`, count: FRAMES };
  const failed = desk.failed.get(`${id}.${version}`) ?? 0;
  if (shown === version || Date.now() - failed < RETRY_MS) return { film, filming: false };
  if (!busy) order(id, version, duration);
  return { film, filming: !busy };
}
