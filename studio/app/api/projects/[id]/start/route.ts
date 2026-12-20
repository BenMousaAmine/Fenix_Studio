import { z } from "zod";
import { readProject, saveProject, startPrepare } from "@/lib/projects";
import { SPOKEN } from "@/lib/types";

const Body = z.object({
  title: z.string().trim().min(1).max(200),
  brief: z.string().max(4000),
  language: z.enum(SPOKEN),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid project details" }, { status: 400 });
  const updated = { ...project, ...body.data };
  await saveProject(updated);
  try {
    await startPrepare(updated);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
