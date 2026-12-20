import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const BIN = fileURLToPath(new URL("../node_modules/.bin/hyperframes", import.meta.url));

const QUIET = {
  HYPERFRAMES_NO_TELEMETRY: "1",
  HYPERFRAMES_NO_UPDATE_CHECK: "1",
  HYPERFRAMES_NO_AUTO_INSTALL: "1",
  HYPERFRAMES_SKIP_SKILLS: "1",
  DO_NOT_TRACK: "1",
};

const SECTIONS = ["lint", "runtime", "layout", "motion", "contrast", "craft", "audio"] as const;

const Finding = z.object({
  severity: z.string(),
  code: z.string().optional(),
  message: z.string().optional(),
  times: z.array(z.number()).optional(),
  selector: z.string().optional(),
  sourceFile: z.string().optional(),
  overflow: z.record(z.string(), z.number()).optional(),
});

const Section = z.object({ findings: z.array(Finding).default([]) }).optional();

const Report = z.object({
  ok: z.boolean(),
  error: z.object({ message: z.string() }).optional(),
  lint: Section,
  runtime: Section,
  layout: Section,
  motion: Section,
  contrast: Section,
  craft: Section,
  audio: Section,
});

export interface CheckFinding {
  readonly section: string;
  readonly severity: string;
  readonly code: string;
  readonly message: string;
  readonly times: readonly number[];
  readonly where: string;
}

export interface CheckReport {
  readonly ok: boolean;
  readonly findings: readonly CheckFinding[];
}

function spawnHyperframes(args: readonly string[], cwd: string, capture: boolean): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(BIN, args, {
      cwd,
      stdio: capture ? ["ignore", "pipe", "ignore"] : "inherit",
      env: { ...process.env, ...QUIET },
    });
    let stdout = "";
    child.stdout?.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout }));
  });
}

export async function snapshots(dir: string, times: readonly number[], out: string): Promise<string[]> {
  const { code } = await spawnHyperframes(["snapshot", "--at", times.join(","), "--no-end", "-o", out, "."], dir, true);
  const names = code === 0 ? (await readdir(out)).filter((name) => name.endsWith(".png")).sort() : [];
  if (names.length !== times.length) throw new Error(`could not capture the frames (${names.length} of ${times.length})`);
  return names.map((name) => path.join(out, name));
}

const Elements = z.object({
  frames: z.array(
    z.object({
      path: z.string(),
      time: z.number(),
      width: z.number(),
      height: z.number(),
      elements: z.array(z.object({ kind: z.string(), selector: z.string(), label: z.string().nullable(), box: z.tuple([z.number(), z.number(), z.number(), z.number()]) })),
    }),
  ),
});

export type FrameElements = z.infer<typeof Elements>["frames"][number];

export async function elements(dir: string, times: readonly number[], out: string): Promise<FrameElements[]> {
  const list = `${out}.json`;
  const { code } = await spawnHyperframes(["snapshot", "--at", times.join(","), "--no-end", "-o", out, "--elements", list, "."], dir, true);
  if (code !== 0) throw new Error("could not capture the frames to measure");
  const frames = Elements.parse(JSON.parse(await readFile(list, "utf8"))).frames;
  if (frames.length !== times.length) throw new Error(`could not capture the frames to measure (${frames.length} of ${times.length})`);
  return frames;
}

export async function hyperframes(args: readonly string[], cwd: string): Promise<number> {
  return (await spawnHyperframes(args, cwd, false)).code;
}

const Meta = z.object({ platforms: z.array(z.enum(["reels", "tiktok", "shorts"])).min(1) });

const PLATFORM_LABELS = { reels: "Instagram Reels", tiktok: "TikTok", shorts: "YouTube Shorts" } as const;

export function findingPlace(finding: z.input<typeof Finding>, cwd: string): string {
  const file = finding.sourceFile ? path.relative(cwd, path.resolve(cwd, finding.sourceFile)) : "";
  const overflow = Object.entries(finding.overflow ?? {})
    .map(([side, px]) => `${side} ${Math.round(px)}px`)
    .join(", ");
  return [file, finding.selector ?? "", overflow ? `overflow ${overflow}` : ""].filter(Boolean).join(" ");
}

export async function check(cwd: string, samples = 30): Promise<CheckReport> {
  const meta = Meta.parse(JSON.parse(await readFile(path.join(cwd, "meta.json"), "utf8")));
  const labels = meta.platforms.map((platform) => PLATFORM_LABELS[platform]);
  const { stdout } = await spawnHyperframes(["check", "--json", "--samples", String(samples), "--no-cache"], cwd, true);
  const report = Report.parse(JSON.parse(stdout));
  if (report.error) throw new Error(`hyperframes check: ${report.error.message}`);
  const relevant = (finding: z.output<typeof Finding>): boolean =>
    finding.code !== "outside_safe_zone" || labels.some((label) => (finding.message ?? "").includes(label));
  const findings = SECTIONS.flatMap((section) =>
    (report[section]?.findings ?? []).filter(relevant).map((finding) => ({
      section,
      severity: finding.code === "outside_safe_zone" ? "error" : finding.severity,
      code: finding.code ?? "",
      message: finding.message ?? "",
      times: finding.times ?? [],
      where: findingPlace(finding, cwd),
    })),
  );
  return { ok: report.ok && findings.every((finding) => finding.severity !== "error"), findings };
}
