import { projectState } from "@/lib/projects";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const state = await projectState(id).catch(() => null);
  if (!state) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(state);
}
