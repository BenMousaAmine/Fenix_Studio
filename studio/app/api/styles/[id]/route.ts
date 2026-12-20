import { styleState } from "@/lib/styles";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const state = await styleState(id).catch(() => null);
  if (!state) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(state);
}
