import assert from "node:assert/strict";
import { test } from "node:test";
import { moments } from "../kit/look.ts";
import { contrast, readable, themeFor } from "../kit/theme/look.ts";
import { neutral } from "../kit/theme/neutral.ts";

test("without a look the theme is the house one", () => {
  assert.equal(themeFor(null), neutral);
  assert.equal(themeFor({ mode: "dark" }), neutral);
});

test("every text and tone is readable on any background", () => {
  const looks = [
    { mode: "light" as const },
    { mode: "light" as const, background: "#F3E8D6", accent: "#C96F4A" },
    { mode: "light" as const, background: "#FFFFFF", accent: "#FFE500" },
    { mode: "dark" as const, background: "#101010", accent: "#1A1AFF" },
    { mode: "dark" as const, background: "#3B0A2A", accent: "#FF7AC6" },
    { mode: "light" as const, background: "#7A7A7A", accent: "#7B7B7B" },
  ];
  for (const look of looks) {
    const { ground, palette } = themeFor(look);
    assert.ok(contrast(palette.ink, ground) >= 4.4, `ink on ${ground}`);
    assert.ok(contrast(palette.muted, ground) >= 4.4, `muted on ${ground}`);
    for (const tone of [palette.concept, palette.loss, palette.payoff]) assert.ok(contrast(tone, ground) >= 3, `${tone} on ${ground}`);
  }
});

test("a colour that already reads well is kept as chosen", () => {
  assert.equal(readable("#C96F4A", "#FFFFFF", 3), "#C96F4A");
  assert.equal(themeFor({ mode: "light", background: "#F3E8D6", accent: "#9A4526" }).palette.concept, "#9A4526");
});

test("the background decides light or dark when it contradicts the mode", () => {
  assert.equal(themeFor({ mode: "light", background: "#101418" }).mode, "dark");
  assert.equal(themeFor({ mode: "dark", background: "#FAFAFA" }).mode, "light");
});

test("the sheet shows every shot and what appears, without repeating itself", () => {
  const shots = [0, 2.3, 3.9, 8.5, 11.6, 13.2].map((start, i, all) => ({ start, end: all[i + 1] ?? 16 }));
  const beats = [0.4, 2.3, 2.7, 3.9, 4, 4.4, 4.9, 5.1, 5.5, 5.6, 6.2, 7, 8.5, 8.6, 8.8, 9.4, 10.1, 11.6, 12.7, 13.9];
  const times = moments({ duration: 16, shots, beats });
  assert.equal(times.length, 12);
  for (const shot of shots) assert.ok(times.some((time) => time >= shot.start && time < shot.end), `shot at ${shot.start}`);
  assert.ok(times.every((time, i) => i === 0 || time - times[i - 1]! > 0.3));
  assert.deepEqual(moments({ duration: 3, shots: [{ start: 0, end: 3 }], beats: [] }), [2.8]);
});
