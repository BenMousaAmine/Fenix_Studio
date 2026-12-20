import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { speakerDrop } from "../kit/compile/camera.ts";
import { gradeFor, readAdjust } from "../kit/grade.ts";
import { advise, type Measured, TOPICS } from "../kit/intake.ts";
import { masterWidth, voiceChain } from "../kit/media/ffmpeg.ts";
import { python, PYTHON } from "../kit/prepare.ts";

const run = promisify(execFile);
const good: Measured = {
  face: { found: 1, share: 0.36, headroom: 0.2, eyes: 0.36, chin: 0.56, aside: 0.5, distance: 1.1 },
  picture: { blown: 0.002, crushed: 0.01, skin_light: 64, skin_hue: 55, skin_drift: 2, backdrop: 4, sharpness: 420, softest: 300 },
  sound: { floor: -62, voice: -22, gap: 40, tail: 0.12, clipped: 0 },
};
const phone = { width: 2160, height: 3840, hdr: true };
const verdicts = (measured: Measured, source = phone): Record<string, string> => Object.fromEntries(advise(measured, source).map((item) => [item.id, item.verdict]));

test("a take inside the standards has nothing to film again", async () => {
  assert.deepEqual([...new Set(Object.values(verdicts(good)))], ["good"]);
  assert.deepEqual(Object.keys(verdicts(good)), [...TOPICS]);
  const studio = await readFile(new URL("../studio/lib/types.ts", import.meta.url), "utf8");
  assert.ok(studio.includes(`TAKE_TOPICS = [${TOPICS.map((topic) => `"${topic}"`).join(", ")}]`), "Studio and the kit name the same topics");
});

test("a selfie from 25 cm is to film again, and the light gets a warning", () => {
  const selfie: Measured = { ...good, face: { found: 1, share: 0.8, headroom: 0.2, eyes: 0.61, chin: 1, aside: 0.67, distance: 0.25 }, picture: { ...good.picture, backdrop: 16 } };
  const found = verdicts(selfie);
  assert.deepEqual([found["distance"], found["framing"], found["eyes"], found["backdrop"]], ["redo", "redo", "redo", "fair"]);
  assert.equal(verdicts(good, { ...phone, width: 720 })["resolution"], "redo");
  assert.equal(verdicts({ ...good, sound: { ...good.sound, floor: -40 } })["noise"], "redo");
});

test("the master keeps more detail only when the original has it", () => {
  assert.equal(masterWidth(2160), 1440);
  assert.equal(masterWidth(1080), 1080);
  assert.equal(masterWidth(1280), 1080);
});

test("more noise means more cleaning, within limits", () => {
  const strength = (floor: number): number => Number(/afftdn=nr=([\d.]+)/.exec(voiceChain({ floor, voice: -24 }))?.[1]);
  assert.ok(strength(-65) < strength(-57) && strength(-57) < strength(-50));
  assert.equal(strength(-90), 8);
  assert.equal(strength(-20), 24);
});

test("a close shot never cuts a head that was whole, and leaves a good framing alone", () => {
  const face = { top: 420, bottom: 1100, eyes: 690, centerX: 540 };
  assert.equal(speakerDrop(face, 1), 0);
  assert.equal(speakerDrop(null, 1.5), 0);
  assert.equal(speakerDrop({ top: 700, bottom: 1700, eyes: 1170, centerX: 540 }, 1.12), 0);
  const drop = speakerDrop({ top: 500, bottom: 1300, eyes: 800, centerX: 540 }, 1.5);
  const top = 1920 + 1.5 * (500 - 1920) + drop;
  assert.ok(top >= 0 && drop <= 0.5 * 1920);
});

test("a warm cast and a burnt wall are corrected, and the hand of the colorist wins", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-grade-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, "work"), { recursive: true });
  const master = path.join(dir, "work", "master.mov");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xFFE9B8:s=540x960:d=2:r=30", "-vf", "drawbox=x=150:y=250:w=240:h=400:c=0xE8A860:t=fill", "-c:v", "libx264", "-crf", "8", "-pix_fmt", "yuv420p", master]);
  const face = { fps: 5, w: 540, h: 960, samples: Array.from({ length: 10 }, (_, i) => [i / 5, 250, 650, 150, 390, 380, 540]) };
  const job = { dir, master, face, keeps: [[0, 30], [30, 58]] as const, fps: 30, sharpness: 400 };
  const python_ = (args: readonly string[]): Promise<string> => python(PYTHON.media, "grade.py", args);
  const { grade, files } = await gradeFor(job, python_);
  assert.ok(grade.auto.temperature < -0.1, `temperature ${grade.auto.temperature}`);
  assert.ok((grade.after.skin_chroma ?? 99) < (grade.before.skin_chroma ?? 0) * 0.75, `skin colour ${grade.before.skin_chroma} -> ${grade.after.skin_chroma}`);
  assert.ok(Math.abs((grade.after.skin_hue ?? 0) - (grade.before.skin_hue ?? 0)) < 6);
  assert.ok((grade.after.skin_spread ?? 1) < 0.05);
  assert.equal(files.cubes.length, 2);
  assert.match(await readFile(files.cubes[1]!, "utf8"), /LUT_3D_SIZE 33/);
  const saved = JSON.parse(await readFile(path.join(dir, "grade.json"), "utf8")) as Record<string, unknown>;
  await writeFile(path.join(dir, "grade.json"), JSON.stringify({ ...saved, adjust: { sharpen: 0.9 } }));
  const again = await gradeFor(job, python_);
  assert.equal(again.files.sharpen, 0.9);
  assert.deepEqual(again.grade.adjust, { sharpen: 0.9 });
  await writeFile(path.join(dir, "grade.json"), JSON.stringify({ adjust: { exposure: 9 } }));
  await assert.rejects(readAdjust(dir));
});
