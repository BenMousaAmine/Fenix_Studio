import assert from "node:assert/strict";
import { test } from "node:test";
import { cardFraming, cardLimit, frameShot } from "../kit/compile/camera.ts";
import { lowerClip } from "../kit/compile/lower.ts";
import { inset, safeBands } from "../kit/compile/safe.ts";
import { styledClips, styledComposition } from "../kit/compile/styled-captions.ts";
import { cutMarkup, cutsOf, readingShots } from "../kit/compile/transitions.ts";
import type { FaceStats } from "../kit/media/face.ts";
import { punchIn } from "../kit/plan/punch.ts";
import type { ResolvedCaption, ResolvedShot } from "../kit/plan/resolve.ts";
import { inTransit, transitionFindings } from "../kit/review.ts";
import { LOOKS } from "../kit/theme/looks/index.ts";
import { themeFor } from "../kit/theme/look.ts";
import { neutral } from "../kit/theme/neutral.ts";

const FPS = 30;
const bands = inset(safeBands(["reels", "tiktok", "shorts"]), neutral.safeMargin);
const face: FaceStats = { top: 560, bottom: 1100, eyes: 780, centerX: 540 };
const close: FaceStats = { top: 340, bottom: 1700, eyes: 1000, centerX: 700 };

function shot(layout: ResolvedShot["layout"], start: number, end: number, extra: Partial<ResolvedShot> = {}): ResolvedShot {
  return { start, end, layout, scene: layout === "speaker" || layout === "lower" ? null : `s${start}`, zoom: 1, push: 0, ...extra };
}

function caption(text: string, start: number, end: number, tone: ResolvedCaption["tone"] = "plain", closes = false): ResolvedCaption {
  const words = text.split(" ");
  return { start, end, text, tone, closes, words: words.map((word, i) => ({ text: word, at: start + Math.round(((end - start) * i) / words.length) })) };
}

test("a key word brings the face closer, in two sizes, and only where there is time for it", () => {
  const shots = [shot("speaker", 0, 120, { zoom: 1.1, push: 0.04 }), shot("split", 120, 200), shot("speaker", 200, 320)];
  const cut = punchIn(shots, [caption("uno", 40, 60, "concept"), caption("due", 130, 160, "loss"), caption("tre", 240, 300, "payoff"), caption("quattro", 312, 320, "loss")], FPS);
  assert.deepEqual(cut.map((item) => [item.start, item.end, item.punch ?? null]), [[0, 40, null], [40, 60, 0.1], [60, 120, 0], [120, 200, null], [200, 240, null], [240, 300, 0.18], [300, 320, 0]]);
  assert.ok(Math.abs(cut[1]!.zoom - (1.1 + (0.04 * 40) / 120 + 0.1)) < 1e-3);
  assert.deepEqual(punchIn(shots, [caption("uno", 40, 60)], FPS), shots);
});

test("a punch on a face that already fills the frame stays small enough to keep the chin", () => {
  const near = frameShot(shot("speaker", 0, 30, { zoom: 1.45, punch: 0.18 }), close, neutral, 880);
  assert.ok(near.camera.scale >= 1.27 && near.camera.scale < 1.4);
  assert.equal(frameShot(shot("speaker", 0, 30, { zoom: 1.28, punch: 0.18 }), face, neutral, 880).camera.scale, 1.28);
});

test("with the camera left to the kit, a face on one side comes back towards the middle without showing the edge", () => {
  const aside: FaceStats = { ...face, centerX: 760 };
  const left = frameShot(shot("speaker", 0, 30, { zoom: 1.2 }), aside, neutral, 880).camera;
  const kept = frameShot(shot("speaker", 0, 30, { zoom: 1.2, centred: true }), aside, neutral, 880).camera;
  const x = (camera: typeof left): number => camera.originX + camera.scale * (760 - camera.originX);
  assert.equal(x(left), 760);
  assert.ok(x(kept) < 700 && kept.originX <= 1080);
  assert.equal(frameShot(shot("speaker", 0, 30, { centred: true }), aside, neutral, 880).camera.originX, 760);
});

test("the head under a card never covers it, and the speaker shrinks only when needed", () => {
  const far = cardFraming(face, 860, neutral);
  assert.equal(far.scale, 1);
  assert.deepEqual(far.fade, { left: false, right: false });
  const near = cardFraming(close, 860, neutral);
  assert.ok(near.scale < 1);
  assert.deepEqual([near.originX, near.fade], [1080, { left: true, right: false }]);
  for (const [stats, framing] of [[face, far], [close, near]] as const) {
    const crown = 1920 + framing.scale * (stats.top - 1920) + framing.y;
    assert.ok(crown >= 860, `crown at ${crown}`);
  }
  assert.ok(cardLimit(close, neutral) > 600);
});

test("the look chooses the transition, and one without a graphic to move becomes a zoom", () => {
  const shots = [shot("speaker", 0, 40), shot("full", 40, 80, { transition: "look" }), shot("speaker", 80, 120, { transition: "wipe" }), shot("speaker", 120, 160, { transition: "push" }), shot("split", 160, 200)];
  const cuts = cutsOf(shots, themeFor({ preset: "editorial" }), FPS);
  assert.deepEqual(cuts.map((cut) => (cut ? [cut.style, cut.layer, cut.arriving] : null)), [null, ["wipe", "full", true], ["wipe", "full", false], ["zoom", null, false], null]);
  assert.deepEqual(Object.fromEntries(Object.entries(LOOKS).map(([name]) => [name, themeFor({ preset: name as keyof typeof LOOKS }).cutting.captions])), { fenix: "active", editorial: "subtitle", technical: "active", warm: "kinetic" });
  const read = readingShots(shots, cuts);
  assert.ok(read[2]!.start > 80 && read[1]!.end === read[2]!.start && read[1]!.start === 40);
  const markup = cutMarkup(cuts, shots, () => 880, FPS);
  assert.ok(markup.world && markup.lines.length > 0);
  assert.deepEqual(cutMarkup(cutsOf(shots.map(({ transition: _, ...rest }) => rest), neutral, FPS), shots, () => 880, FPS), { world: false, css: "", defs: "", overlay: "", lines: [] });
});

test("two showy transitions need four shots between them, and nothing is judged while it moves", () => {
  const list = (marks: readonly number[]): { start: number; end: number; layout: string; transition?: string }[] => Array.from({ length: 10 }, (_, i) => ({ start: i, end: i + 1, layout: "split", ...(marks.includes(i) ? { transition: "zoom" } : {}) }));
  assert.equal(transitionFindings(list([1, 5, 9])).length, 0);
  assert.deepEqual(transitionFindings(list([1, 3])).map((finding) => finding.times), [[3]]);
  assert.equal(inTransit({ times: [5.1, 5.3] }, list([5])), true);
  assert.equal(inTransit({ times: [5.1, 5.9] }, list([5])), false);
  assert.equal(inTransit({ times: [] }, list([5])), false);
});

test("styled captions follow the words, keep sentences apart and stay off the eyes and the mouth", () => {
  const shots = [shot("speaker", 0, 120), shot("split", 120, 200)];
  const views = shots.map((item) => frameShot(item, face, neutral, 880));
  const captions = [caption("che rendono", 0, 30), caption("un team veloce", 30, 60, "payoff", true), caption("Uno si rilascia", 60, 110), caption("poco e spesso", 130, 180, "concept")];
  const subtitle = styledClips(captions, shots, views, neutral, bands, "subtitle");
  assert.deepEqual(subtitle.clips.map((clip) => clip.words.map((word) => word.text).join(" ")), ["che rendono un team veloce", "Uno si rilascia", "poco e spesso"]);
  const kinetic = styledClips(captions, shots, views, neutral, bands, "kinetic");
  assert.ok(kinetic.clips.every((clip) => clip.words.length <= 3) && kinetic.clips[0]!.size > neutral.caption.size);
  for (const style of ["active", "kinetic", "subtitle"] as const) {
    const { clips, warnings } = styledClips(captions, shots, views, neutral, bands, style);
    assert.deepEqual(warnings, []);
    for (const clip of clips) {
      const view = views[clip.start < 120 ? 0 : 1]!;
      assert.ok(clip.y + clip.tall / 2 <= view.face!.eyes - 40 || clip.y - clip.tall / 2 >= view.face!.bottom, `${style} at ${clip.y}`);
    }
    assert.equal(styledComposition(clips, neutral, FPS, style), styledComposition(clips, neutral, FPS, style));
  }
});

test("a name finds its place away from the face and from the captions, or says there is none", () => {
  const named = shot("lower", 0, 60, { lower: { title: "Giulia Rossi", note: "Fisioterapista" } });
  const view = frameShot(named, { ...face, top: 400, bottom: 900, eyes: 620 }, neutral, 880);
  const low = lowerClip(named, view, neutral, bands, { top: 290, bottom: 390 });
  assert.ok(low && low.y > 900);
  const high = lowerClip(named, frameShot(named, { ...close, top: 620, eyes: 1300 }, neutral, 880), neutral, bands, { top: 290, bottom: 390 });
  assert.ok(high && high.y >= 400 && high.y + high.height <= 960);
  assert.equal(lowerClip(named, frameShot(named, { top: 300, eyes: 700, bottom: 1700, centerX: 540 }, neutral, 880), neutral, bands, { top: 290, bottom: 390 }), null);
});
