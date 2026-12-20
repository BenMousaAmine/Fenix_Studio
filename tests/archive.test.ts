import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { archiveProject, readArchive, restoreProject, weigh, type Destination } from "../kit/archive.ts";

const every = (answer: (file: string) => boolean) => async (files: readonly string[]): Promise<boolean[]> => files.map(answer);
const yes = every(() => true);

const BIG = 1_500_000;
const FAST = { every: 5, stall: 60 };

async function project(t: TestContext): Promise<{ dir: string; root: string }> {
  const base = await mkdtemp(path.join(os.tmpdir(), "fenix-archive-"));
  t.after(() => rm(base, { recursive: true, force: true }));
  const dir = path.join(base, "projects", "demo-1a2b");
  const files: Record<string, string | Buffer> = {
    "project.json": JSON.stringify({ title: "Demo: uno/due" }),
    "plan.json": "{}",
    "job.log": "log",
    "source/video.mov": Buffer.alloc(BIG, 1),
    "input/plate.mp4": Buffer.alloc(BIG, 2),
    "input/words.json": "[]",
    "renders/video-all.mp4": Buffer.alloc(BIG, 3),
    "work/master.mov": Buffer.alloc(BIG, 4),
    "work/analysis.json": "{}",
    "build/index.html": "<html></html>",
    "preview/proxy.mp4": Buffer.alloc(BIG, 5),
  };
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), content);
  }
  return { dir, root: path.join(base, "drive") };
}

async function tree(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name))).sort();
}

test("an archived project keeps what is light, and comes back identical", async (t) => {
  const { dir, root } = await project(t);
  const before = await tree(dir);
  const source = await readFile(path.join(dir, "source/video.mov"));
  assert.equal((await weigh(dir)).freed, BIG * 4 + 13);

  let asked = 0;
  const archive = await archiveProject(dir, { root, uploaded: every(() => ++asked > 4), release: yes }, undefined, FAST);
  assert.deepEqual(await tree(dir), ["archive.json", "input/words.json", "job.log", "plan.json", "preview/proxy.mp4", "project.json", "work/analysis.json"]);
  const away = await tree(archive.folder);
  assert.ok(["source/video.mov", "input/plate.mp4", "renders/video-all.mp4", "archive.json", "plan.json"].every((file) => away.includes(file)));
  assert.ok(!away.some((file) => file.startsWith("build") || file === "work/master.mov" || file === "job.log"));
  await assert.rejects(archiveProject(dir, { root, uploaded: yes, release: yes }, undefined, FAST), /already archived/);

  let rebuilt = "";
  await restoreProject(dir, async (plan) => {
    rebuilt = plan;
  });
  assert.equal(rebuilt, path.join(dir, "plan.json"));
  assert.deepEqual(await tree(dir), before.filter((file) => !file.startsWith("build") && file !== "work/master.mov"));
  assert.ok(source.equals(await readFile(path.join(dir, "source/video.mov"))));
  assert.equal(await readArchive(dir), null);
});

test("nothing is deleted when the upload is not confirmed or a file changes meanwhile", async (t) => {
  const { dir, root } = await project(t);
  const before = await tree(dir);
  await assert.rejects(archiveProject(dir, { root, uploaded: every((file) => !file.endsWith("video.mov")), release: yes }, undefined, FAST), /not moving/);
  assert.deepEqual(await tree(dir), before);
  await assert.rejects(archiveProject(dir, { root, uploaded: yes, release: every((file) => !file.endsWith("plate.mp4")) }, undefined, FAST), /not confirmed as safe/);
  assert.deepEqual(await tree(dir), before);

  let touched = false;
  const busy: Destination = {
    root,
    release: yes,
    uploaded: async (files) => {
      if (!touched) await appendFile(path.join(dir, "plan.json"), " ");
      touched = true;
      return files.map(() => true);
    },
  };
  await assert.rejects(archiveProject(dir, busy, undefined, FAST), /changed while/);
  assert.deepEqual(await tree(dir), before);
});

test("a damaged archive is refused and stays archived", async (t) => {
  const { dir, root } = await project(t);
  const archive = await archiveProject(dir, { root, uploaded: yes, release: yes }, undefined, FAST);
  const plate = path.join(archive.folder, "input/plate.mp4");
  await writeFile(plate, Buffer.alloc(BIG, 9));
  await assert.rejects(restoreProject(dir, async () => undefined), /different from the original/);
  assert.ok(await readArchive(dir));
  assert.equal(await stat(path.join(dir, "input/plate.mp4")).catch(() => null), null);
  await writeFile(plate, Buffer.alloc(BIG, 2));
  await restoreProject(dir, async () => undefined);
  assert.equal((await stat(path.join(dir, "input/plate.mp4"))).size, BIG);
});
