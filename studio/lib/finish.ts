import "server-only";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { askCritic, judged } from "./agent";
import { readCritique, readJudgement } from "./crew/pipeline.ts";
import type { Locale } from "./i18n/messages";
import { runKit } from "./jobs";
import { projectDir } from "./paths";
import { styleDir } from "./styles";
import type { FinishChoice, FinishState, ProjectInfo, ReviewComment } from "./types";

const Comments = z.array(z.object({ id: z.string(), at: z.number(), text: z.string(), status: z.enum(["open", "sent"]) }));
const Report = z.object({
  score: z.number(),
  scores: z.record(z.string(), z.number()),
  metrics: z.record(z.string(), z.number().nullable()),
  issues: z.array(z.object({ area: z.string(), code: z.string(), value: z.number(), target: z.string(), owner: z.string().optional(), level: z.enum(["block", "warn"]).optional(), at: z.number().optional(), count: z.number().optional() })),
});

const file = (id: string, ...parts: string[]): string => path.join(projectDir(id), ...parts);

export async function readComments(id: string): Promise<ReviewComment[]> {
  return readFile(file(id, "comments.json"), "utf8").then(
    (text) => Comments.parse(JSON.parse(text)),
    () => [],
  );
}

export async function saveComments(id: string, comments: readonly ReviewComment[]): Promise<void> {
  await writeFile(file(id, "comments.json"), `${JSON.stringify(comments, null, 1)}\n`);
}

export async function finishState(id: string): Promise<FinishState> {
  const review = await readFile(file(id, "review.json"), "utf8").then(
    (text) => Report.parse(JSON.parse(text)),
    () => null,
  );
  const names = await readdir(file(id, "renders")).catch(() => []);
  const exports = await Promise.all(
    names
      .filter((name) => /^video-(all|reels|tiktok|shorts)\.mp4$/.test(name))
      .map(async (name) => ({
        target: name.replace(/^video-|\.mp4$/g, ""),
        url: `/api/projects/${id}/files/renders/${name}`,
        size: (await stat(file(id, "renders", name))).size,
      })),
  );
  const critique = await readCritique(projectDir(id));
  const judgement = await readJudgement(projectDir(id));
  return { comments: await readComments(id), review, critique: critique && critique.summary ? critique : null, judgement, exports };
}

export async function startReview(project: ProjectInfo, style: string | null, locale: Locale): Promise<void> {
  const { id } = project;
  const args = ["review", file(id, "build"), "--out", file(id, "review.json")];
  if (style) args.push("--style", path.join(styleDir(style), "metrics.json"));
  await runKit(projectDir(id), "review", args, async (ok) => {
    if (ok && judged(id)) await askCritic(project, locale);
  });
}

export async function startExport(id: string, each: boolean, finish: FinishChoice): Promise<void> {
  await runKit(projectDir(id), "export", ["export", file(id, "plan.json"), "--out", file(id, "renders"), "--finish", finish, ...(each ? ["--each"] : [])]);
}
