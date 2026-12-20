import { test } from "node:test";
import assert from "node:assert/strict";
import { fit, inset, placeCaption, safeBands } from "../kit/compile/safe.ts";

test("safe bands are the area every chosen platform leaves free", () => {
  assert.deepEqual(safeBands(["reels", "tiktok", "shorts"]), [
    { top: 288, bottom: 840, left: 120, right: 888 },
    { top: 840, bottom: 1248, left: 120, right: 780 },
  ]);
  assert.deepEqual(safeBands(["reels"]), [{ top: 268.8, bottom: 1248, left: 64.8, right: 1015.2 }]);
});

test("the safety margin trims only the outer edges of the safe area", () => {
  assert.deepEqual(inset(safeBands(["reels", "tiktok", "shorts"]), 12), [
    { top: 300, bottom: 840, left: 132, right: 876 },
    { top: 840, bottom: 1236, left: 132, right: 768 },
  ]);
});

test("content keeps full size when it fits and shrinks only as much as needed", () => {
  const all = safeBands(["reels", "tiktok", "shorts"]);
  assert.deepEqual(fit({ width: 600, height: 400, textHeight: 400 }, all, { top: 0, bottom: 864 }, 0.8), { x: 240, y: 376, scale: 1 });
  assert.equal(fit({ width: 820, height: 500, textHeight: 500 }, all, { top: 0, bottom: 864 }, 0.8)?.scale, 0.93);
  assert.equal(fit({ width: 820, height: 500, textHeight: 500 }, safeBands(["reels"]), { top: 0, bottom: 864 }, 0.8)?.scale, 1);
  assert.equal(fit({ width: 820, height: 900, textHeight: 900 }, all, { top: 0, bottom: 864 }, 0.8), null);
});

test("graphics below the text may leave the safe bands", () => {
  const all = safeBands(["reels", "tiktok", "shorts"]);
  const placed = fit({ width: 768, height: 690, textHeight: 400 }, all, { top: 409, bottom: 1880 }, 0.8);
  assert.deepEqual(placed, { x: 120, y: 425, scale: 1 });
});

test("captions move left of the TikTok buttons and shrink only when they must", () => {
  const all = safeBands(["reels", "tiktok", "shorts"]);
  assert.deepEqual(placeCaption("uno", 62, 943, 98, all), { center: 540, size: 62 });
  assert.deepEqual(placeCaption("aggiornamenti", 62, 943, 98, all), { center: 476, size: 62 });
  assert.deepEqual(placeCaption("ogni problema ha", 62, 943, 98, all), { center: 451, size: 55 });
  assert.deepEqual(placeCaption("ogni problema ha", 62, 340, 98, all), { center: 521, size: 62 });
  assert.deepEqual(placeCaption("Quale di queste ti manca?", 62, 340, 98, inset(all, 12)), { center: 506, size: 40 });
});
