import { z } from "zod";
import { cancelArchive, startArchive, weighProject } from "@/lib/archive";
import { readProject } from "@/lib/projects";

const Body = z.object({ action: z.enum(["archive", "restore", "cancel"]) });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!(await readProject(id).catch(() => null))) return Response.json({ error: "project not found" }, { status: 404 });
  return Response.json(await weighProject(id));
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  if (!(await readProject(id).catch(() => null))) return Response.json({ error: "project not found" }, { status: 404 });
  try {
    if (body.data.action === "cancel") await cancelArchive(id);
    else await startArchive(id, body.data.action);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
