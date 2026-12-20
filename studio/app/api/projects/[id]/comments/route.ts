import { z } from "zod";
import { askDirector } from "@/lib/agent";
import { readComments, saveComments } from "@/lib/finish";
import { LOCALES } from "@/lib/i18n/messages";
import { readProject } from "@/lib/projects";

const Add = z.object({ at: z.number().min(0), text: z.string().trim().min(1).max(1000) });
const Apply = z.object({ apply: z.literal(true), locale: z.enum(LOCALES), intro: z.string().min(1).max(400) });
const Remove = z.object({ remove: z.string() });

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, "0")}`;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const comments = await readComments(id);
  const add = Add.safeParse(raw);
  if (add.success) {
    await saveComments(id, [...comments, { id: Math.random().toString(36).slice(2, 10), at: add.data.at, text: add.data.text, status: "open" as const }].sort((a, b) => a.at - b.at));
    return Response.json({ ok: true });
  }
  const remove = Remove.safeParse(raw);
  if (remove.success) {
    await saveComments(id, comments.filter((comment) => comment.id !== remove.data.remove));
    return Response.json({ ok: true });
  }
  const apply = Apply.safeParse(raw);
  if (!apply.success) return Response.json({ error: "invalid request" }, { status: 400 });
  const open = comments.filter((comment) => comment.status === "open");
  if (open.length === 0) return Response.json({ error: "no open comments" }, { status: 400 });
  const message = [apply.data.intro, ...open.map((comment) => `- ${clock(comment.at)}: ${comment.text}`)].join("\n");
  try {
    await askDirector(project, message, apply.data.locale);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  await saveComments(id, comments.map((comment) => (comment.status === "open" ? { ...comment, status: "sent" as const } : comment)));
  return Response.json({ ok: true });
}
