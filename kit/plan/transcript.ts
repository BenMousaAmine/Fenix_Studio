import { z } from "zod";
import { PlanError, zodIssues } from "./errors.ts";

const Transcript = z.object({
  segments: z.array(
    z.object({
      words: z.array(
        z.object({
          word: z.string(),
          start: z.number().nonnegative(),
          end: z.number().nonnegative(),
        }),
      ),
    }),
  ),
});

export interface Word {
  readonly index: number;
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

export function parseTranscript(raw: unknown): Word[] {
  const result = Transcript.safeParse(raw);
  if (!result.success) throw new PlanError("transcript", zodIssues(result.error));
  return result.data.segments
    .flatMap((segment) => segment.words)
    .map((word, index) => ({ index, text: word.word.trim(), start: word.start, end: word.end }));
}
