import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { encode, mastering, postText } from "../kit/deliver.ts";
import { complaints, pickFinish } from "../kit/export.ts";
import { trialOnly, type Library } from "../kit/library.ts";
import { bestEngine, finishTimes } from "../kit/pace.ts";
import { parsePlan } from "../kit/plan/schema.ts";
import { agreement, kept, lasting, verify } from "../kit/verify.ts";

const run = promisify(execFile);
const ffmpeg = (...args: string[]): Promise<unknown> => run("ffmpeg", ["-v", "error", "-y", ...args]);

const motion = (seconds: number): ReadonlyMap<string, string> => new Map([["motion/scene-a.json", JSON.stringify({ spec: { duration: seconds }, fps: 30 })]]);

test("the engine is chosen on the time it takes, and the plan or the person can force it", () => {
  const short = finishTimes(motion(5));
  const long = finishTimes(motion(40));
  assert.equal(finishTimes(new Map([["index.html", ""]])), null);
  assert.equal(short?.frames, 150);
  assert.equal(bestEngine(short, 1), "cycles");
  assert.equal(bestEngine(short, 3), "eevee");
  assert.equal(bestEngine(long, 1), "eevee");
  assert.equal(pickFinish("auto", undefined, short, 1, true), "cycles");
  assert.equal(pickFinish("auto", "eevee", short, 1, true), "eevee");
  assert.equal(pickFinish("raster", "eevee", short, 1, true), "raster");
  assert.equal(pickFinish("auto", undefined, null, 1, true), "raster");
  assert.equal(pickFinish("auto", undefined, short, 1, false), "raster");
  assert.equal(pickFinish("cycles", undefined, null, 1, false), "raster");
  assert.throws(() => pickFinish("cycles", undefined, short, 1, false), /Blender/);
});

test("a mix already right is copied, the others are brought to -14 LUFS", () => {
  assert.deepEqual(mastering({ integrated: -14.1, truePeak: -2 }), ["-c:a", "copy"]);
  assert.match(mastering({ integrated: -20, truePeak: -8 }).join(" "), /volume=6\.00dB/);
  assert.match(mastering({ integrated: -14, truePeak: -0.2 }).join(" "), /alimiter/);
});

test("the words of the mix are compared with what the voice alone lets understand", () => {
  assert.equal(agreement("Wi-Fi, e poi?", "wifi e poi"), 1);
  assert.equal(kept("poco e spesso", "poco e spesso", "poco e spesso"), 1);
  assert.equal(kept("si rilascia spesso", "si rilancia spesso", "si rilancia spesso"), 1);
  assert.ok(kept("dieci piccoli aggiornamenti", "zzz zzz zzz", "dieci piccoli aggiornamenti") < 0.2);
});

test("a text that only passes outside the safe area is not a defect, one that stays there is", () => {
  assert.deepEqual(lasting([4.75]), []);
  assert.deepEqual(lasting([1, 4.75]), []);
  assert.deepEqual(lasting([7.25, 7.5, 7.75]), [7.25]);
  assert.deepEqual(lasting([]), []);
});

test("a video for resale refuses sounds that are only for trials", () => {
  const item = { file: "a", duration: 1, source: "s", licence: "l" };
  const library: Library = { root: "", sounds: new Map([["mine", { ...item, onset: 0, resale: true }], ["mixkit", { ...item, onset: 0, resale: false }]]), tracks: new Map([["free", { ...item, resale: true }], ["trial", { ...item, resale: false }]]) };
  assert.deepEqual(trialOnly(library, ["mine", "mixkit", "mixkit"], "trial"), ["trial", "mixkit"]);
  assert.deepEqual(trialOnly(library, ["mine"], "free"), []);
});

test("the text to publish fits the limit of each platform", () => {
  const post = { title: "a".repeat(120), description: "Testo #uno" };
  assert.equal([...postText(post, "shorts").split("\n")[0]!].length, 100);
  assert.equal(postText(post, "reels").split("\n")[0]!.length, 120);
  assert.equal(postText({ title: "Solo titolo", description: "" }, "all"), "Solo titolo\n");
});

test("a plan can name its cover and its finish", () => {
  const plan = { version: 1, title: "t", duration: 2, cover: 1.2, finish: "eevee", shots: [{ at: 0, layout: "full", scene: "a" }] };
  assert.equal(parsePlan(plan).cover, 1.2);
  assert.throws(() => parsePlan({ ...plan, finish: "octane" }));
});

test("a finished file passes, and one broken on purpose says what is wrong and when", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fenix-deliver-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const at = (name: string): string => path.join(dir, name);
  await ffmpeg("-f", "lavfi", "-i", "gradients=s=1080x1920:d=3:r=30:c0=0x121B2F:c1=0x0B1120:seed=3", "-f", "lavfi", "-i", "sine=f=330:d=3", "-af", "volume=-12dB", "-c:v", "libx264", "-crf", "4", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", at("raw.mp4"));
  await encode(at("raw.mp4"), at("good.mp4"), false);
  const good = await verify(at("good.mp4"));
  assert.equal(good.ok, true, complaints(good));
  await ffmpeg("-i", at("good.mp4"), "-vf", "drawbox=t=fill:c=black:enable='between(t,1,2)'", "-af", "volume=-8dB", "-c:v", "libx264", "-crf", "14", "-preset", "ultrafast", "-profile:v", "high", at("bad.mp4"));
  const bad = await verify(at("bad.mp4"));
  const failed = new Map(bad.checks.filter((item) => !item.ok).map((item) => [item.id, item]));
  assert.equal(bad.ok, false);
  assert.ok(Math.abs((failed.get("black")?.at[0] ?? 0) - 1) < 0.1);
  assert.ok(failed.has("loudness") && failed.has("frozen"));
  assert.match(complaints(bad), /black: 1, it must be 0 \(at/);
});
