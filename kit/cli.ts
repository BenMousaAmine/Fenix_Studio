import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { archiveProject, googleDrive, restoreProject, weigh, type Phase } from "./archive.ts";
import { build } from "./build.ts";
import { buildCatalog, refreshHyperframes } from "./catalog/index.ts";
import { writeGuides } from "./catalog/guides.ts";
import { renderPreviews } from "./catalog/previews.ts";
import { hyperframes } from "./hyperframes.ts";
import { PlanError } from "./plan/errors.ts";
import { FPS, prepare, regrade, rewords } from "./prepare.ts";
import { study } from "./study.ts";
import { checkBuild, review } from "./review.ts";
import { exportVideo } from "./export.ts";
import { verify } from "./verify.ts";
import { cad } from "./cad.ts";
import { finish } from "./finish.ts";
import { look } from "./look.ts";
import { specimen } from "./specimen.ts";
import { LOOK_NAMES } from "./theme/looks/index.ts";
import { measure } from "./measure.ts";
import { narrate, speak } from "./narrate.ts";
import type { Platform } from "./plan/schema.ts";

const USAGE = `usage:
  fenix prepare <video> --out <project-dir> [--lang it] [--matte]
  fenix grade <project-dir>
  fenix words <project-dir>
  fenix build <plan.json> [--out <dir>]
  fenix check <project-dir>
  fenix render <project-dir> [--output <file.mp4>]
  fenix finish <plan.json> --quality eevee|cycles [--out <dir>]
  fenix study <video> --out <style-dir> [--lang it]
  fenix measure <build-dir> [--out <measure.json>]
  fenix review <build-dir> --out <review.json> [--style <metrics.json>]
  fenix export <plan.json> --out <dir> [--each] [--finish auto|raster|eevee|cycles] [--product]
  fenix verify <file.mp4> [--build <build-dir>]
  fenix cad <model.py|file.step|file.glb> --out <model-dir> [--params '{"arm":170}']
  fenix look <build-dir|model-dir> [--at 1.2,3.4]
  fenix speak <voice/script.json>
  fenix narrate <voice/script.json>
  fenix archive <project-dir> [--weigh]
  fenix restore <project-dir>
  fenix catalog [--refresh]
  fenix guides
  fenix previews [<scene kind>]
  fenix specimen <look> [--out <dir>]`;

function voiceProgress(done: number, total: number): void {
  if (process.env["FENIX_PROGRESS"]) console.log(`@progress ${JSON.stringify({ target: "voice", index: 0, targets: 1, phase: "voice", quality: "raster", done, total })}`);
}

function archiveProgress(phase: Phase, done: number, total: number): void {
  if (process.env["FENIX_PROGRESS"]) console.log(`@progress ${JSON.stringify({ target: "archive", index: 0, targets: 1, phase, quality: "raster", done, total })}`);
}

async function main(argv: readonly string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: { out: { type: "string" }, output: { type: "string" }, lang: { type: "string", default: "it" }, refresh: { type: "boolean", default: false }, matte: { type: "boolean", default: false }, platforms: { type: "string" }, style: { type: "string" }, each: { type: "boolean", default: false }, params: { type: "string" }, quality: { type: "string" }, finish: { type: "string", default: "auto" }, at: { type: "string" }, weigh: { type: "boolean", default: false }, product: { type: "boolean", default: false }, build: { type: "string" } },
  });
  const [command, target] = positionals;
  if (command === "catalog") {
    if (values.refresh) console.log(`hyperframes catalog: ${await refreshHyperframes()} items`);
    const items = await buildCatalog();
    console.log(`catalog: ${items.length} items, ${items.filter((item) => item.source === "fenix").length} fenix, ${items.filter((item) => item.preview.video).length} with a preview video`);
    return 0;
  }
  if (command === "guides") {
    console.log(`guides: ${(await writeGuides()).join(", ")}`);
    return 0;
  }
  if (command === "previews") {
    const done = await renderPreviews(target ? [target] : []);
    console.log(`previews: ${done.join(", ")}`);
    await buildCatalog();
    return 0;
  }
  if (!command || !target) {
    console.error(USAGE);
    return 2;
  }
  switch (command) {
    case "prepare": {
      if (!values.out) {
        console.error(USAGE);
        return 2;
      }
      const result = await prepare(target, values.out, values.lang, values.matte);
      const seconds = (frames: number): string => (frames / FPS).toFixed(2);
      console.log(`prepared ${result.dir}`);
      console.log(`  source ${result.source.toFixed(2)} s${result.hdr ? `, HDR ${result.hdr} tone-mapped to SDR` : ""}`);
      console.log(`  cut ${seconds(result.frames)} s, ${result.frames} frames in ${result.keeps.length} pieces`);
      for (const [a, b] of result.keeps) console.log(`    keep ${seconds(a)}-${seconds(b)} s`);
      for (const item of result.dropped) {
        console.log(`    dropped ${item.reason} ${item.start.toFixed(2)}-${item.end.toFixed(2)} s: "${item.text}"`);
      }
      console.log(`  ${result.words} words, ${result.uncertain} uncertain; face in ${result.faces.found}/${result.faces.samples} samples`);
      for (const item of result.advice.filter((advice) => advice.verdict !== "good")) console.log(`  footage ${item.verdict === "redo" ? "to film again" : "acceptable"}: ${item.id} ${item.value}`);
      const { before, after } = result.grade;
      console.log(`  colour: burnt ${(before.blown * 100).toFixed(1)}% -> ${(after.blown * 100).toFixed(1)}%, skin hue ${before.skin_hue?.toFixed(0) ?? "-"} -> ${after.skin_hue?.toFixed(0) ?? "-"}, between cuts ${((after.skin_spread ?? 0) * 100).toFixed(1)}%`);
      if (result.person) console.log("  speaker cut out: input/person.webm (use it as input.person for behind shots)");
      console.log("  edit cut.json and run prepare again to change the cut; read input/transcript.txt to write plan.json");
      return 0;
    }
    case "words": {
      const { words, corrections } = await rewords(target);
      console.log(`wrote the words of ${target}: ${words} words, ${corrections} corrected`);
      return 0;
    }
    case "grade": {
      const { grade, sheet: picture } = await regrade(target);
      const { before, after } = grade;
      console.log(`graded ${target}: burnt ${(before.blown * 100).toFixed(1)}% -> ${(after.blown * 100).toFixed(1)}%, skin light ${before.skin_light?.toFixed(0) ?? "-"} -> ${after.skin_light?.toFixed(0) ?? "-"}, skin hue ${before.skin_hue?.toFixed(0) ?? "-"} -> ${after.skin_hue?.toFixed(0) ?? "-"}, between cuts ${((after.skin_spread ?? 0) * 100).toFixed(1)}%`);
      console.log(`  automatic ${JSON.stringify(grade.auto)}`);
      console.log(`  adjusted ${JSON.stringify(grade.adjust)}`);
      console.log(`  look: ${path.relative(process.cwd(), picture)}`);
      return 0;
    }
    case "finish": {
      const quality = values.quality;
      if (quality !== "eevee" && quality !== "cycles") {
        console.error(USAGE);
        return 2;
      }
      const out = values.out ?? path.join(path.dirname(path.resolve(target)), "build");
      const result = await finish(target, out, quality);
      console.log(`finished ${result.outDir} with ${quality}: run fenix render on it`);
      return 0;
    }
    case "archive": {
      if (values.weigh) {
        console.log(JSON.stringify(await weigh(target)));
        return 0;
      }
      const archive = await archiveProject(target, await googleDrive(), archiveProgress);
      console.log(`archived in ${archive.folder}: ${Math.round(archive.freed / 1e6)} MB freed`);
      return 0;
    }
    case "restore": {
      const archive = await restoreProject(target, async (plan) => void (await build(plan, path.join(path.dirname(plan), "build"))), archiveProgress);
      console.log(`restored ${archive.files.filter((file) => file.removed).length} files from ${archive.folder}`);
      return 0;
    }
    case "specimen": {
      const name = LOOK_NAMES.find((item) => item === target);
      if (!name) {
        console.error(`unknown look "${target}": use ${LOOK_NAMES.join(", ")}`);
        return 2;
      }
      const made = await specimen(name, values.out);
      if (!values.out) await buildCatalog();
      console.log(`specimen ${name}: ${path.relative(process.cwd(), made.sheet)}, ${path.relative(process.cwd(), made.video)}`);
      return 0;
    }
    case "look": {
      const times = (values.at ?? "").split(",").filter(Boolean).map(Number);
      if (times.some((time) => !Number.isFinite(time))) {
        console.error(USAGE);
        return 2;
      }
      const seen = await look(target, times);
      console.log(`look: ${path.relative(process.cwd(), seen.file)} (${seen.times.length} frames at ${seen.times.join(", ")} s)`);
      return 0;
    }
    case "speak": {
      const made = await speak(target, voiceProgress);
      console.log(`spoke ${made} new lines`);
      return 0;
    }
    case "narrate": {
      const voice = await narrate(target, voiceProgress);
      console.log(`narration ${voice.duration.toFixed(2)} s, ${voice.words} words (voice.wav, words.json, transcript.txt, timing.json)`);
      for (const doubt of voice.doubts) console.log(`  line ${doubt.line}: only ${Math.round(doubt.matched * 100)}% of the words were heard, listen to it again`);
      return 0;
    }
    case "cad": {
      if (!values.out) {
        console.error(USAGE);
        return 2;
      }
      const result = await cad(target, values.out, values.params);
      console.log(`model ${result.dir}: ${result.parts} parts in ${result.groups} groups (model.glb, parts.json)`);
      if (result.unknownMaterials.length > 0) console.log(`  unknown materials (grey): ${result.unknownMaterials.join(", ")}`);
      console.log(`  ${result.gate.triangles} triangles, ${Math.round(result.gate.eased * 100)}% of edges eased, ${result.gate.materials} materials, ${result.gate.surfaces} surface details`);
      for (const problem of result.problems) console.log(`  error: ${problem}`);
      for (const advice of result.advice) console.log(`  to improve: ${advice}`);
      return result.problems.length > 0 ? 1 : 0;
    }
    case "measure": {
      const result = await measure(target, values.out);
      const texts = result.measure.texts.map((text) => text.size);
      console.log(`measure: ${result.file} (${result.measure.shots.length} shots, ${texts.length} texts${texts.length > 0 ? `, smallest ${Math.min(...texts)} px` : ""})`);
      return 0;
    }
    case "review": {
      if (!values.out) {
        console.error(USAGE);
        return 2;
      }
      const result = await review(target, values.out, values.style);
      console.log(`review: score ${result.score}, ${result.issues} issues`);
      return 0;
    }
    case "verify": {
      const verdict = await verify(target, values.build ?? null);
      await writeFile(path.join(path.dirname(path.resolve(target)), "verify.json"), `${JSON.stringify(verdict, null, 1)}\n`);
      console.log(`verify ${verdict.ok ? "passed" : "failed"}: ${verdict.file}`);
      for (const item of verdict.checks) console.log(`  ${item.ok ? "ok" : "NO"} ${item.id}: ${item.value} (${item.target})${item.at.length > 0 ? ` at ${item.at.join(", ")} s` : ""}`);
      return verdict.ok ? 0 : 1;
    }
    case "export": {
      if (!values.out) {
        console.error(USAGE);
        return 2;
      }
      const choice = values.finish;
      if (choice !== "auto" && choice !== "raster" && choice !== "eevee" && choice !== "cycles") {
        console.error(USAGE);
        return 2;
      }
      const files = await exportVideo(target, values.out, { each: values.each, finish: choice, product: values.product });
      console.log(`exported ${files.length} files`);
      return 0;
    }
    case "study": {
      if (!values.out) {
        console.error(USAGE);
        return 2;
      }
      const result = await study(target, values.out, values.lang);
      console.log(`studied ${result.dir}: ${result.shots} shots, ${result.average} s on average`);
      return 0;
    }
    case "build": {
      const out = values.out ?? path.join(path.dirname(path.resolve(target)), "build");
      const platforms = values.platforms ? (values.platforms.split(",").filter((p): p is Platform => p === "reels" || p === "tiktok" || p === "shorts")) : undefined;
      const result = await build(target, out, platforms);
      const { plan } = result;
      console.log(`built ${result.outDir}`);
      console.log(`  ${plan.frames} frames (${(plan.frames / plan.fps).toFixed(3)} s), ${plan.shots.length} shots, ${plan.scenes.length} scenes, ${plan.captions.length} captions, ${result.sfx.length} sfx`);
      if (result.voice) console.log(`  voice ${result.voice.integrated} LUFS, TP ${result.voice.truePeak}`);
      if (result.music) console.log(`  music ${result.music.integrated} LUFS, TP ${result.music.truePeak}`);
      console.log(`  safe area: ${plan.platforms.join(", ")}`);
      for (const layout of result.layouts) {
        const panel = layout.slot === "panel" ? `, panel ${layout.height}px` : "";
        console.log(`  scene ${layout.id}: ${Math.round(layout.scale * 100)}%${panel}`);
      }
      for (const warning of result.warnings) console.log(`  warning: ${warning}`);
      return 0;
    }
    case "check": {
      const report = await checkBuild(path.resolve(target));
      const count = (severity: string): number => report.findings.filter((f) => f.severity === severity).length;
      console.log(`check ${report.ok ? "passed" : "failed"}: ${count("error")} errors, ${count("warning")} warnings`);
      for (const f of report.findings) {
        const when = f.times.length > 0 ? ` (at ${f.times.join(", ")} s)` : "";
        const where = f.where && f.severity !== "info" ? ` [${f.where}]` : "";
        console.log(`  ${f.severity} ${f.section}/${f.code}: ${f.message}${when}${where}`);
      }
      return report.ok ? 0 : 1;
    }
    case "render":
      return hyperframes(
        ["render", "--quiet", "--workers", "4", ...(values.output ? ["--output", path.resolve(values.output)] : [])],
        path.resolve(target),
      );
    default:
      console.error(USAGE);
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof PlanError ? error.message : error);
    process.exitCode = 1;
  },
);
