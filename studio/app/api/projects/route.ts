import { z } from "zod";
import { createIdea, createProject } from "@/lib/projects";
import { SPOKEN } from "@/lib/types";

const Upload = z.object({ fileName: z.string().min(1).max(300) });
const Idea = z.object({
  kind: z.literal("3d"),
  title: z.string().trim().min(1).max(200),
  brief: z.string().trim().min(1).max(4000),
  language: z.enum(SPOKEN),
  duration: z.number().int().min(5).max(60),
});

export async function POST(request: Request): Promise<Response> {
  const raw: unknown = await request.json().catch(() => null);
  const idea = Idea.safeParse(raw);
  if (idea.success) {
    const { title, brief, language, duration } = idea.data;
    const project = await createIdea({ title, brief, language, duration });
    return Response.json({ id: project.id });
  }
  const body = Upload.safeParse(raw);
  if (!body.success) return Response.json({ error: "invalid project" }, { status: 400 });
  const project = await createProject(body.data.fileName);
  return Response.json({ id: project.id });
}
