import type { z } from "zod";

export interface Issue {
  readonly path: string;
  readonly message: string;
}

export class PlanError extends Error {
  readonly issues: readonly Issue[];

  constructor(subject: string, issues: readonly Issue[]) {
    const count = `${issues.length} ${issues.length === 1 ? "problem" : "problems"}`;
    const lines = issues.map((issue) => `  ${issue.path}: ${issue.message}`);
    super(`${subject} is invalid (${count}):\n${lines.join("\n")}`);
    this.name = "PlanError";
    this.issues = issues;
  }
}

export function formatPath(path: readonly PropertyKey[]): string {
  const joined = path.reduce<string>((acc, key) => {
    if (typeof key === "number") return `${acc}[${key}]`;
    return acc ? `${acc}.${String(key)}` : String(key);
  }, "");
  return joined || "(root)";
}

export function zodIssues(error: z.ZodError, prefix: readonly PropertyKey[] = []): Issue[] {
  return error.issues.map((issue) => ({
    path: formatPath([...prefix, ...issue.path]),
    message: issue.message,
  }));
}
