import { readProject } from "@/lib/projects";
import { saveRef } from "@/lib/scenario";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  try {
    const name = await saveRef(id, decodeURIComponent(request.headers.get("x-file-name") ?? ""), Buffer.from(await request.arrayBuffer()));
    return Response.json({ name });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
