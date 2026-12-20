import { pictureArea } from "../kit/compile/safe.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { PlanError } from "../kit/plan/errors.ts";
import { resolvePlan } from "../kit/plan/resolve.ts";
import { parsePlan } from "../kit/plan/schema.ts";
import { parseTranscript } from "../kit/plan/transcript.ts";
import { sceneKinds } from "../kit/scenes/index.ts";
import { themeFor } from "../kit/theme/look.ts";
import { LOOK_NAMES } from "../kit/theme/looks/index.ts";
import { animator } from "../kit/scenes/kit.ts";
import { neutral } from "../kit/theme/neutral.ts";
import { FENIX_BLOCKS } from "../kit/catalog/fenix.ts";
import { Manifest } from "../kit/scenes/assembly-motion.ts";

const models = new Map([["fenix:drone", { url: "assets/models/drone.glb", manifest: Manifest.parse(JSON.parse(readFileSync(new URL("../kit/assets/models/drone/parts.json", import.meta.url), "utf8"))) }]]);

const Samples = z.record(z.string(), z.object({ use: z.string(), props: z.record(z.string(), z.unknown()).default({}) }));

function samples(file: string): Map<string, Record<string, unknown>> {
  const raw: unknown = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const scenes = Samples.parse(z.object({ scenes: z.unknown() }).parse(raw).scenes);
  return new Map(Object.values(scenes).map((scene) => [scene.use, scene.props]));
}

const props = new Map<string, Readonly<Record<string, unknown>>>([...samples("../examples/team-tech/plan.json"), ...samples("../examples/gallery/plan.json"), ...FENIX_BLOCKS.map((block) => [block.kind, block.props] as const)]);

test("every scene kind has a sample in the catalog or the example plans", () => {
  const missing = [...sceneKinds.keys()].filter((name) => name !== "blank" && !props.has(name));
  assert.deepEqual(missing, []);
});

const cream = themeFor({ mode: "light", background: "#F3E8D6", accent: "#C96F4A" });

const presets = LOOK_NAMES.flatMap((preset) => [themeFor({ preset }), { ...themeFor({ preset, mode: themeFor({ preset }).mode === "light" ? "dark" : "light" }), name: `${preset}, other mode` }]);

for (const theme of [neutral, cream, ...presets]) for (const [name, kind] of sceneKinds) {
  test(`${name} renders valid markup and script (${theme.name})`, () => {
    const cues = Object.fromEntries(Object.entries(kind.cues).map(([cue, spec]) => [cue, spec.many ? [0.5, 0.9] : [0.5]]));
    const id = `scene-${name}`;
    const slot = kind.slots[0] ?? "panel";
    const parsed = kind.props.parse(props.get(name) ?? {});
    const markup = kind.render(parsed, {
      id,
      width: 1080,
      height: slot === "panel" ? neutral.panel.minHeight : 1920,
      fps: 30,
      start: 0,
      duration: 2,
      theme,
      cues,
      box: kind.box(parsed, slot, theme),
      picture: slot === "panel" ? { left: 0, top: 0, right: 1080, bottom: neutral.panel.minHeight } : pictureArea(300),
      safe: slot === "panel" ? { left: 0, top: 0, right: 1080, bottom: neutral.panel.minHeight } : { left: 132, top: 300, right: 768, bottom: 1236 },
      content: { x: 130, y: 300, scale: 0.93 },
      models,
    });
    for (const part of [markup.css, markup.html, markup.script]) {
      assert.doesNotMatch(part, /undefined|NaN|\[object Object\]/);
    }
    assert.doesNotThrow(() => new Function("gsap", "tl", "window", markup.script));
    if (name !== "blank") assert.match(markup.html, new RegExp(`id="${id}-s"`));
  });
}

test("scene kinds cross-check props against their cues", () => {
  const words = parseTranscript(JSON.parse(readFileSync(new URL("../examples/team-tech/input/words.json", import.meta.url), "utf8")));
  const raw = {
    version: 1,
    title: "t",
    input: { video: "v", voice: "v", words: "w", face: "f" },
    scenes: {
      dep: {
        use: "notification-stack",
        props: { title: "Deploy", resting: 2, cards: [{ title: "a" }, { title: "b" }, { title: "c" }] },
        cues: { drops: [1, 1.5] },
      },
      hook: { use: "checklist-card", props: { title: ["3 ABITUDINI"], circle: "4", rows: ["a"] }, cues: { swap: 2.5 } },
    },
    shots: [
      { at: 0, layout: "split", scene: "dep" },
      { at: 2, layout: "split", scene: "hook" },
    ],
  };
  try {
    resolvePlan(parsePlan(raw), { words, mediaDuration: 4, sceneTypes: sceneKinds, sounds: new Set(), tracks: new Set() });
    assert.fail("the plan was accepted");
  } catch (error) {
    assert.ok(error instanceof PlanError, String(error));
    const lines = error.issues.map((issue) => `${issue.path}: ${issue.message}`);
    assert.deepEqual(lines, [
      'scenes.dep: cue "drops" has 2 times, but the limit is 1 (cards left to drop)',
      'scenes.hook.props.circle: "4" does not appear in the title',
    ]);
  }
});

test("what fades in later is hidden from the start", () => {
  const tl = animator();
  tl.fromTo("#a", { y: 10, opacity: 0 }, { y: 0, opacity: 1 }, 1, 0.3);
  tl.fromTo("#a", { opacity: 0 }, { opacity: 1 }, 3, 0.3);
  tl.fromTo("#b", { scale: 0 }, { scale: 1 }, 1, 0.3);
  const script = tl.script();
  assert.equal(script.split('gsap.set("#a", {"opacity":0});').length, 2);
  assert.ok(!script.includes('gsap.set("#b"'));
});
