import assert from "node:assert/strict";
import { test } from "node:test";
import { moments } from "../kit/look.ts";
import { contrast, readable } from "../kit/theme/colour.ts";
import { existsSync, readFileSync } from "node:fs";
import { FENIX_BLOCKS } from "../kit/catalog/fenix.ts";
import { fontFamilies } from "../kit/measure.ts";
import { parsePlan } from "../kit/plan/schema.ts";
import { sceneKinds } from "../kit/scenes/index.ts";
import { resolvePlan } from "../kit/plan/resolve.ts";
import { identityFindings } from "../kit/review.ts";
import { chipLines } from "../kit/scenes/assembly-3d.ts";
import { animator, fitFont, fitLines, textWidth } from "../kit/scenes/kit.ts";
import { specimenPlan } from "../kit/specimen.ts";
import { themeFor } from "../kit/theme/look.ts";
import { LOOK_NAMES, LOOKS } from "../kit/theme/looks/index.ts";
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

const TEXT = 4.5;

for (const preset of LOOK_NAMES) {
  for (const look of [{ preset }, { preset, mode: "dark" as const }, { preset, mode: "light" as const }, { preset, background: "#7A2E1A", accent: "#FFE500" }]) {
    test(`every text of the look ${JSON.stringify(look)} reads at ${TEXT} or more`, () => {
      const { ground, palette: p, sheet, on, tag, caption } = themeFor(look);
      const pairs: [string, string, string][] = [
        ...[p.ink, p.muted, p.concept, p.loss, p.payoff].flatMap((color): [string, string, string][] => [["tone on the ground", color, ground], ["tone on a card", color, p.surface]]),
        ["sheet", sheet.ink, sheet.page],
        ["soft", sheet.soft, sheet.page],
        ["field", sheet.faint, sheet.field],
        ["send", sheet.send, sheet.ink],
        ["card", ground, p.ink],
        ["concept", on.concept, p.concept],
        ["select", on.select, p.select],
        ["tag", on.tag, p.loss],
        ["success", on.success, p.success],
        ["kicker", tag.color, tag.background],
        ...(["plain", "concept", "loss", "payoff"] as const).map((tone): [string, string, string] => [`caption ${tone}`, caption.tones[tone], caption.fills?.[tone] ?? caption.box]),
      ];
      for (const [what, color, under] of pairs) assert.ok(contrast(color, under) >= TEXT, `${what}: ${color} on ${under} is ${contrast(color, under).toFixed(2)}`);
    });
  }
}

test("a look uses at most two families, all with their licence in the manifest", () => {
  const fonts = new URL("../kit/assets/fonts/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("MANIFEST.json", fonts), "utf8")) as Record<string, { resale: boolean; license_file: string }>;
  for (const preset of LOOK_NAMES) {
    const theme = themeFor({ preset });
    const named = new Set([...Object.values(theme.type), theme.caption.font]);
    assert.ok(named.size <= 2, `${preset}: ${[...named].join(", ")}`);
    assert.deepEqual([...named].sort(), theme.fonts.map((font) => font.family).sort());
    for (const { file } of theme.fonts) {
      if (file === "jetbrains-mono-latin.woff2") continue;
      assert.ok(manifest[file]?.resale, file);
      assert.ok(existsSync(new URL(manifest[file]!.license_file, fonts)), file);
    }
  }
});

test("the looks differ in more than colour", () => {
  const themes = LOOK_NAMES.map((preset) => themeFor({ preset }));
  const different = (pick: (theme: (typeof themes)[number]) => unknown): void => assert.equal(new Set(themes.map((theme) => JSON.stringify(pick(theme)))).size, themes.length);
  different((theme) => theme.type.display);
  different((theme) => theme.foot);
  different((theme) => theme.motion.arrive);
  different((theme) => theme.full.background);
  different((theme) => theme.shape.round);
  different((theme) => theme.stage.rigs);
  for (const preset of LOOK_NAMES) for (const language of ["en", "it", "fr"] as const) assert.ok(LOOKS[preset].intent[language].length > 40);
});

test("mode, background and accent retouch a preset without leaving it", () => {
  const plain = themeFor({ preset: "warm" });
  const touched = themeFor({ preset: "warm", accent: "#5B1038" });
  assert.equal(touched.palette.concept, "#5B1038");
  assert.equal(touched.type.display, plain.type.display);
  assert.equal(touched.ground, plain.ground);
  assert.equal(themeFor({ preset: "technical", mode: "light" }).mode, "light");
  assert.equal(themeFor({ preset: "fenix", background: "#101418" }).mode, "dark");
});

test("the plan accepts a preset and refuses an unknown one", () => {
  const plan = { version: 1, title: "t", duration: 2, scenes: { a: { use: "blank" } }, shots: [{ at: 0, layout: "full", scene: "a" }] };
  assert.equal(parsePlan({ ...plan, look: { preset: "warm" } }).look?.preset, "warm");
  assert.throws(() => parsePlan({ ...plan, look: { preset: "brutal" } }));
});

test("text is sized on the real widths of the font", () => {
  const advances = { A: 1, b: 0.5, " ": 0.25 };
  assert.equal(textWidth("Ab\nAAA", advances), 3);
  assert.equal(fitFont("AAA", 300, 200, 0, advances), Math.floor((300 * 0.985) / 3));
  assert.equal(fitFont("A", 300, 200, 0, advances), 200);
  assert.equal(fitLines("AA AA AA", 200, 50, 2, advances), 47);
});

test("a look changes how things arrive, not where they end up", () => {
  const script = (preset: (typeof LOOK_NAMES)[number] | null): string => {
    const tl = animator(themeFor(preset ? { preset } : null).motion);
    tl.fromTo("#a", { y: 30, opacity: 0, filter: "blur(8px)" }, { y: 12, opacity: 1, filter: "blur(0px)" }, 1, 0.3);
    return tl.script();
  };
  assert.equal(new Set([null, ...LOOK_NAMES].map(script)).size, LOOK_NAMES.length + 1);
  for (const preset of LOOK_NAMES) {
    const end = /tl\.fromTo\("#a", \{.*?\}, (\{.*?\}), 1\);/.exec(script(preset))?.[1];
    const to = JSON.parse(end ?? "{}") as Record<string, unknown>;
    assert.equal(to["y"], 12, preset);
    assert.equal(to["opacity"], 1, preset);
  }
});

const measured = (families: string[], hues: number) => ({ version: 1 as const, frame: [1080, 1920] as const, safe: { top: 288, bottom: 1248, left: 120, right: 780 }, estimated: [], shots: [], texts: [], motion: { seconds3d: 0, shots3d: 0, per15: null, still: 0, closeups: [] }, colour: { families, hues } });

test("the check blocks a video that leaves the identity of its look", () => {
  const codes = (families: string[], hues: number, strays: string[]): string[] => identityFindings(measured(families, hues), { preset: "warm", strays }).map((finding) => finding.code);
  assert.deepEqual(codes(["a", "b"], 3, []), []);
  assert.deepEqual(codes(["a", "b", "c"], 4, ["cube"]), ["own_colour", "fonts_many", "colours_many"]);
  assert.deepEqual(identityFindings(measured(["a", "b", "c", "d"], 6), undefined), []);
  assert.deepEqual(fontFamilies('x{font:700 10px/1 "Fenix Geist"}'), ["Fenix Geist"]);
});

test("the specimen shows every scene of the catalog once, with the captions of the look", () => {
  const { plan, captions, frames } = specimenPlan({ preset: "editorial" });
  const parsed = parsePlan(plan);
  assert.equal(parsed.shots.length, FENIX_BLOCKS.length);
  assert.deepEqual(frames.map((frame) => frame.label), FENIX_BLOCKS.map((block) => block.kind));
  assert.deepEqual([...new Set(captions.map((caption) => caption.tone))].sort(), ["concept", "loss", "payoff", "plain"]);
  const resolved = resolvePlan(parsed, { words: [], mediaDuration: parsed.duration ?? 0, sceneTypes: sceneKinds, sounds: new Set(), tracks: new Set() });
  assert.equal(resolved.scenes.length, FENIX_BLOCKS.length);
});

test("a label of a 3D part wider than the safe area goes on two balanced lines", () => {
  const theme = themeFor({ preset: "technical" });
  assert.deepEqual(chipLines("Motore: gira", theme, 636), ["Motore: gira"]);
  assert.deepEqual(chipLines("Mandrino: stringe la punta", theme, 636), ["Mandrino:", "stringe la punta"]);
  assert.deepEqual(chipLines("Supercalifragilistichespiralidoso", theme, 636), ["Supercalifragilistichespiralidoso"]);
});
