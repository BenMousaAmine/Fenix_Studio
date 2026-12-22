import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { check, type CheckFinding, type CheckReport } from "./hyperframes.ts";
import { measure as measureBuild, type Measure } from "./measure.ts";
import { loudness } from "./media/ffmpeg.ts";
import { above, below, STANDARDS, type Level, type Owner } from "./standards.ts";

export const Timeline = z.object({
  duration: z.number(),
  footage: z.boolean().default(true),
  beats: z.array(z.number()).default([]),
  shots: z.array(z.object({ start: z.number(), end: z.number(), layout: z.string(), transition: z.string().optional(), punch: z.boolean().optional() })),
  captions: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })),
});

const StyleMetrics = z.object({
  shot: z.object({ average: z.number(), first_cut: z.number().nullable() }),
  face: z.object({ present: z.number() }),
});

export interface Issue {
  readonly area: Area;
  readonly code: string;
  readonly value: number;
  readonly target: string;
  readonly owner: Owner;
  readonly level: Level;
  readonly at?: number;
  readonly count?: number;
}

type Area = "hook" | "pacing" | "readability" | "safe" | "sound" | "presence" | "style" | "composition" | "typography" | "motion";

const OWNED: Readonly<Record<Area, Owner>> = {
  hook: "director",
  pacing: "director",
  readability: "director",
  safe: "director",
  sound: "sound-designer",
  presence: "director",
  style: "director",
  composition: "cinematographer",
  typography: "art-director",
  motion: "cinematographer",
};

type Found = Omit<Issue, "owner" | "level"> & { readonly owner?: Owner; readonly level?: Level };

interface Worst {
  readonly level: Level;
  readonly value: number;
  readonly at: number;
}

function worst(items: readonly (Worst | null)[], higher: boolean): (Worst & { readonly count: number }) | null {
  const found = items.filter((item): item is Worst => item !== null);
  const first = [...found].sort((a, b) => (higher ? b.value - a.value : a.value - b.value))[0];
  return first ? { ...first, level: found.some((item) => item.level === "block") ? "block" : "warn", count: found.length } : null;
}

const percent = (value: number): number => Math.round(value * 100);

export function judge(measure: Measure, findings: readonly Finding[]): Found[] {
  const rules = STANDARDS;
  const issues: Found[] = [];
  const full = measure.shots.filter((shot) => shot.composition !== null);
  const framed = (shot: (typeof full)[number]): Owner => (shot.kind?.endsWith("-3d") ? "cinematographer" : "director");
  for (const owner of ["cinematographer", "director"] as const) {
    const mine = full.filter((shot) => framed(shot) === owner);
    const empty = worst(mine.map((shot) => { const level = above(shot.composition?.empty ?? 0, rules.composition.emptyBand); return level ? { level, value: shot.composition?.empty ?? 0, at: shot.start } : null; }), true);
    if (empty) issues.push({ area: "composition", code: "empty_band", value: percent(empty.value), target: `≤ ${percent(rules.composition.emptyBand)}%`, owner, level: empty.level, at: empty.at, count: empty.count });
    const small = worst(mine.map((shot) => { const tall = below(shot.composition?.height ?? 1, rules.composition.subjectHeight); const wide = below(shot.composition?.width ?? 1, rules.composition.subjectWidth); return tall && wide ? { level: tall === "block" && wide === "block" && !staged(shot.kind) ? "block" : "warn", value: shot.composition?.height ?? 0, at: shot.start } : null; }), false);
    if (small) issues.push({ area: "composition", code: "subject_small", value: percent(small.value), target: `≥ ${percent(rules.composition.subjectHeight)}%`, owner, level: small.level, at: small.at, count: small.count });
    const off = worst(mine.filter((shot) => !shot.surround).map((shot) => { const level = above(shot.composition?.offset ?? 0, rules.composition.offset); return level ? { level, value: shot.composition?.offset ?? 0, at: shot.start } : null; }), true);
    if (off) issues.push({ area: "composition", code: "off_centre", value: percent(off.value), target: `≤ ${percent(rules.composition.offset)}%`, owner, level: off.level, at: off.at, count: off.count });
  }
  const faces = measure.shots.filter((shot) => shot.face !== null);
  const big = worst(faces.map((shot) => { const level = above(shot.face?.share ?? 0, rules.face.most); return level ? { level, value: shot.face?.share ?? 0, at: shot.start } : null; }), true);
  if (big) issues.push({ area: "composition", code: "face_big", value: percent(big.value), target: `${percent(rules.face.least)}-${percent(rules.face.most)}%`, owner: "director", level: big.level, at: big.at, count: big.count });
  const tiny = worst(faces.map((shot) => { const level = below(shot.face?.share ?? 1, rules.face.least); return level ? { level, value: shot.face?.share ?? 0, at: shot.start } : null; }), false);
  if (tiny) issues.push({ area: "composition", code: "face_small", value: percent(tiny.value), target: `${percent(rules.face.least)}-${percent(rules.face.most)}%`, owner: "director", level: tiny.level, at: tiny.at, count: tiny.count });
  const eyes = worst(faces.map((shot) => { const value = shot.face?.eyes ?? rules.face.eyesTop; const level = above(value, rules.face.eyesBottom) ?? below(value, rules.face.eyesTop); return level ? { level, value, at: shot.start } : null; }), true);
  if (eyes) issues.push({ area: "composition", code: "eyes_off", value: percent(eyes.value), target: `${percent(rules.face.eyesTop)}-${percent(rules.face.eyesBottom)}%`, owner: "director", level: eyes.level, at: eyes.at, count: eyes.count });
  for (const role of ["label", "caption", "title"] as const) {
    const sized = worst(measure.texts.filter((text) => text.role === role).map((text) => { const level = below(text.size * (1 + rules.text.estimate), rules.text[role]); return level ? { level, value: text.size, at: text.at } : null; }), false);
    if (sized) issues.push({ area: "typography", code: `${role}_small`, value: Math.round(sized.value), target: `≥ ${rules.text[role]} px`, level: sized.level, at: sized.at, count: sized.count });
  }
  if (measure.colour.families.length > rules.text.families) issues.push({ area: "typography", code: "fonts_many", value: measure.colour.families.length, target: `≤ ${rules.text.families}`, level: "warn" });
  if (measure.colour.hues > rules.text.colours) issues.push({ area: "typography", code: "colours_many", value: measure.colour.hues, target: `≤ ${rules.text.colours}`, level: "warn" });
  const unread = findings.filter((finding) => finding.code.endsWith("line_unread")).length;
  if (unread > 0) issues.push({ area: "typography", code: "text_short", value: unread, target: "0", owner: "director", level: "warn", count: unread });
  if (measure.motion.per15 !== null) {
    const level = below(measure.motion.per15, rules.motion.shotsPer15);
    if (level) issues.push({ area: "motion", code: "few_3d_shots", value: measure.motion.shots3d, target: `≥ ${rules.motion.shotsPer15} / 15 s`, level, at: measure.shots.find((shot) => shot.kind?.endsWith("-3d"))?.start ?? 0 });
  }
  const thin = worst(measure.motion.closeups.map((shot) => { const level = below(shot.share, rules.motion.closeShare); return level ? { level, value: shot.share, at: shot.at } : null; }), false);
  if (thin) issues.push({ area: "motion", code: "closeup_small", value: percent(thin.value), target: `≥ ${percent(rules.motion.closeShare)}%`, level: thin.level, at: thin.at, count: thin.count });
  const covered = worst(measure.motion.closeups.map((shot) => { const level = above(shot.hidden, rules.motion.closeHidden); return level ? { level, value: shot.hidden, at: shot.at } : null; }), true);
  if (covered) issues.push({ area: "motion", code: "closeup_hidden", value: percent(covered.value), target: `≤ ${percent(rules.motion.closeHidden)}%`, level: covered.level, at: covered.at, count: covered.count });
  return issues;
}


const STILL = 4.5;
const staged = (kind: string | null): boolean => kind === "stage-3d" || (kind?.startsWith("./") ?? false);
const OF_THE_TAKE: ReadonlySet<string> = new Set(["face_big", "eyes_off"]);

const clamp = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));
const round = (value: number): number => Math.round(value * 100) / 100;

export interface Finding {
  readonly severity: string;
  readonly code: string;
}

export interface StyleTarget {
  readonly average: number;
  readonly firstCut: number | null;
  readonly face: number;
}

export function standardFindings(measure: Measure): CheckFinding[] {
  const rules = STANDARDS;
  const found: CheckFinding[] = [];
  const said = new Set<string>();
  for (const text of measure.texts) {
    const limit = rules.text[text.role];
    const level = below(text.size * (1 + rules.text.estimate), limit);
    const key = `${text.role}|${text.text}`;
    if (!level || said.has(key)) continue;
    said.add(key);
    found.push({
      section: "standards",
      severity: level === "block" ? "error" : "warning",
      code: `${text.role}_small`,
      message: `"${text.text}" is about ${Math.round(text.size)} px on screen, under the ${limit} px a ${text.role} needs: use fewer or shorter words so the kit can keep it large`,
      times: [text.at],
      where: `shot ${text.shot + 1}`,
    });
  }
  for (const shot of measure.shots) {
    if (!shot.composition) continue;
    const tall = below(shot.composition.height, rules.composition.subjectHeight);
    const wide = below(shot.composition.width, rules.composition.subjectWidth);
    if (!tall || !wide) continue;
    found.push({
      section: "standards",
      severity: tall === "block" && wide === "block" && !staged(shot.kind) ? "error" : "warning",
      code: "subject_small",
      message: `the subject fills ${percent(shot.composition.height)}% of the height and ${percent(shot.composition.width)}% of the width of the safe area; it needs ${percent(rules.composition.subjectHeight)}% of the height or ${percent(rules.composition.subjectWidth)}% of the width`,
      times: [shot.start],
      where: `shot ${shot.index + 1}${shot.kind ? ` (${shot.kind})` : ""}`,
    });
  }
  return found;
}

const Identity = z.object({ look: z.object({ preset: z.string(), strays: z.array(z.string()) }).optional() });
type Identity = z.output<typeof Identity>["look"];

export function identityFindings(measure: Measure, look: Identity): CheckFinding[] {
  if (!look) return [];
  const { families, hues } = measure.colour;
  const { text } = STANDARDS;
  const error = (code: string, message: string, where = ""): CheckFinding => ({ section: "identity", severity: "error", code, message, times: [], where });
  return [
    ...look.strays.map((id) => error("own_colour", `this scene has a "color" of its own, but the look "${look.preset}" gives every scene its colours: leave "color" out, or change the accent of the look`, `scenes.${id}`)),
    ...(families.length > text.families ? [error("fonts_many", `the video uses ${families.length} type families (${families.join(", ")}), the limit is ${text.families}`)] : []),
    ...(hues > text.colours ? [error("colours_many", `the words use ${hues} colours besides the neutrals, the limit is ${text.colours}`)] : []),
  ];
}

const CALM = 4;
const TRANSIT = { before: 0.17, after: 0.55 } as const;

export function inTransit(finding: Pick<CheckFinding, "times">, shots: z.output<typeof Timeline>["shots"]): boolean {
  const moving = shots.filter((shot) => shot.transition);
  return finding.times.length > 0 && finding.times.every((time) => moving.some((shot) => time >= shot.start - TRANSIT.before && time <= shot.start + TRANSIT.after));
}

export function transitionFindings(shots: z.output<typeof Timeline>["shots"]): CheckFinding[] {
  const whole = shots.filter((shot) => !shot.punch);
  let last = -CALM;
  return whole.flatMap((shot, k) => {
    if (!shot.transition) return [];
    const close = k - last < CALM;
    last = k;
    return close ? [{ section: "cutting", severity: "error", code: "transitions_many", message: `this transition ("${shot.transition}") comes less than ${CALM} shots after the last one: keep the stronger of the two and make the other a cut`, times: [shot.start], where: `shot ${k + 1}` }] : [];
  });
}

export async function checkBuild(buildDir: string): Promise<CheckReport> {
  const dir = path.resolve(buildDir);
  const report = await check(dir);
  const { measure } = await measureBuild(dir);
  const { shots } = Timeline.parse(JSON.parse(await readFile(path.join(dir, "timeline.json"), "utf8")));
  const { look } = Identity.parse(JSON.parse(await readFile(path.join(dir, "meta.json"), "utf8")));
  const seen = [...report.findings, ...standardFindings(measure)].filter((finding) => !inTransit(finding, shots));
  const findings = [...seen, ...identityFindings(measure, look), ...transitionFindings(shots)];
  const passed = report.ok || (report.findings.some((finding) => inTransit(finding, shots)) && seen.every((finding) => finding.severity !== "error"));
  return { ok: passed && findings.every((finding) => finding.severity !== "error"), findings };
}

export function assess(timeline: z.input<typeof Timeline>, findings: readonly Finding[], voice: number | null, style: StyleTarget | null, measure: Measure | null = null, tooClose = false) {
  const shots = timeline.shots;
  const footage = timeline.footage ?? true;
  const beats = timeline.beats ?? [];
  const firstBeat = beats[0] ?? timeline.duration;
  const stillness = Math.max(...[...beats, timeline.duration].map((beat, i) => beat - (beats[i - 1] ?? 0)));
  const lengths = shots.map((shot) => shot.end - shot.start);
  const whole = shots.filter((shot) => !shot.punch).length;
  const firstCut = shots[1]?.start ?? timeline.duration;
  const average = lengths.reduce((sum, value) => sum + value, 0) / Math.max(1, whole);
  const longest = Math.max(...lengths, 0);
  const speakerSeconds = shots.filter((shot) => shot.layout !== "full").reduce((sum, shot) => sum + shot.end - shot.start, 0);
  const speaker = speakerSeconds / Math.max(0.1, timeline.duration);
  const words = timeline.captions.map((caption) => caption.text.split(/\s+/).filter(Boolean).length);
  const longCaptions = words.filter((count) => count > 3).length / Math.max(1, words.length);
  const errors = findings.filter((finding) => finding.severity === "error");
  const safeErrors = errors.filter((finding) => finding.code === "outside_safe_zone").length;
  const issues: Found[] = [];
  if (!footage && firstBeat > 1.0) issues.push({ area: "hook", code: "first_beat_late", value: round(firstBeat), target: "≤ 1.0 s" });
  if (!footage && stillness > STILL) issues.push({ area: "pacing", code: "still_too_long", value: round(stillness), target: `≤ ${STILL} s` });
  if (footage && firstCut > 1.0) issues.push({ area: "hook", code: "first_cut_late", value: round(firstCut), target: "≤ 1.0 s" });
  if (footage && average > 1.6) issues.push({ area: "pacing", code: "shots_slow", value: round(average), target: "1.1-1.4 s" });
  if (footage && average < 0.9) issues.push({ area: "pacing", code: "shots_fast", value: round(average), target: "1.1-1.4 s" });
  if (footage && longest > 3) issues.push({ area: "pacing", code: "shot_too_long", value: round(longest), target: "≤ 3 s" });
  if (longCaptions > 0.2) issues.push({ area: "readability", code: "captions_long", value: round(longCaptions * 100), target: "≤ 3 words" });
  if (safeErrors > 0) issues.push({ area: "safe", code: "safe_errors", value: safeErrors, target: "0" });
  if (errors.length > safeErrors) issues.push({ area: "safe", code: "check_errors", value: errors.length - safeErrors, target: "0" });
  if (voice !== null && Math.abs(voice + 14) > 1.5) issues.push({ area: "sound", code: "voice_loudness", value: voice, target: "-14 LUFS" });
  if (footage && speaker < 0.65) issues.push({ area: "presence", code: "speaker_low", value: round(speaker * 100), target: "70-90%" });
  if (footage && speaker > 0.95) issues.push({ area: "presence", code: "speaker_high", value: round(speaker * 100), target: "70-90%" });
  if (style && footage) {
    if (Math.abs(average - style.average) > 0.35) issues.push({ area: "style", code: "style_pacing", value: round(average), target: `${round(style.average)} s` });
    if (style.firstCut !== null && Math.abs(firstCut - style.firstCut) > 0.5) {
      issues.push({ area: "style", code: "style_first_cut", value: round(firstCut), target: `${round(style.firstCut)} s` });
    }
    if (Math.abs(speaker - style.face) > 0.15) issues.push({ area: "style", code: "style_speaker", value: round(speaker * 100), target: `${Math.round(style.face * 100)}%` });
  }
  if (measure) issues.push(...judge(measure, findings));
  const owned = issues.map((issue): Issue => ({ ...issue, owner: issue.owner ?? OWNED[issue.area], level: tooClose && OF_THE_TAKE.has(issue.code) ? "warn" : (issue.level ?? "block") }));
  const marks = (area: Area): number => clamp(100 - owned.filter((issue) => issue.area === area).reduce((sum, issue) => sum + (issue.level === "block" ? 20 : 8), 0));
  const scores = {
    hook: clamp(100 - Math.max(0, (footage ? firstCut : firstBeat) - 1) * 60),
    pacing: !footage ? clamp(100 - Math.max(0, stillness - STILL) * 25) : clamp(100 - Math.max(0, Math.abs(average - 1.25) - 0.15) * 120 - Math.max(0, longest - 3) * 15),
    readability: clamp(100 - longCaptions * 150),
    safe: clamp(100 - safeErrors * 25 - (errors.length - safeErrors) * 15),
    sound: voice !== null ? clamp(100 - Math.max(0, Math.abs(voice + 14) - 1) * 20) : 100,
    ...(footage ? { presence: clamp(100 - Math.max(0, 0.7 - speaker) * 200 - Math.max(0, speaker - 0.9) * 200) } : {}),
    ...(style && footage ? { style: clamp(100 - issues.filter((issue) => issue.area === "style").length * 25) } : {}),
    ...(measure ? { composition: marks("composition"), typography: marks("typography"), motion: marks("motion") } : {}),
  };
  const values = Object.values(scores);
  return {
    score: clamp(values.reduce((sum, value) => sum + value, 0) / values.length),
    scores,
    metrics: {
      duration: timeline.duration,
      shots: shots.length,
      average: round(average),
      first_cut: round(firstCut),
      longest: round(longest),
      speaker: round(speaker * 100),
      voice,
      errors: errors.length,
      warnings: findings.filter((finding) => finding.severity === "warning").length,
    },
    issues: owned,
  };
}

const Take = z.object({ advice: z.array(z.object({ id: z.string(), verdict: z.string() })) });

async function filmedTooClose(dir: string): Promise<boolean> {
  return readFile(path.join(dir, "..", "input", "intake.json"), "utf8")
    .then((text) => Take.parse(JSON.parse(text)).advice.some((item) => item.verdict === "redo" && ["distance", "framing"].includes(item.id)))
    .catch(() => false);
}

export async function review(buildDir: string, outFile: string, stylePath?: string): Promise<{ score: number; issues: number }> {
  const dir = path.resolve(buildDir);
  const timeline = Timeline.parse(JSON.parse(await readFile(path.join(dir, "timeline.json"), "utf8")));
  const report = await check(dir);
  const voice = await loudness(path.join(dir, "assets", "voice.wav")).catch(() => null);
  const metrics = stylePath ? StyleMetrics.parse(JSON.parse(await readFile(path.resolve(stylePath), "utf8"))) : null;
  const style = metrics ? { average: metrics.shot.average, firstCut: metrics.shot.first_cut, face: metrics.face.present } : null;
  const measured = await measureBuild(dir, path.join(path.dirname(path.resolve(outFile)), "measure.json"));
  const result = assess(timeline, report.findings, voice?.integrated ?? null, style, measured.measure, await filmedTooClose(dir));
  await writeFile(outFile, `${JSON.stringify(result, null, 1)}\n`);
  return { score: result.score, issues: result.issues.length };
}
