import { z } from "zod";
import { projectState } from "@/lib/projects";
import { writeScript } from "@/lib/script";

const Body = z.object({
  text: z.string().max(20_000),
  fixes: z.array(z.object({ at: z.number().nonnegative(), word: z.string().trim().max(80) })).max(500),
  refused: z.array(z.number().nonnegative()).max(500),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const state = await projectState(id).catch(() => null);
  if (!state?.cut) return Response.json({ error: "not prepared" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid words" }, { status: 400 });
  if (state.job?.status === "running") return Response.json({ error: "a job is already running for this project" }, { status: 409 });
  await writeScript(id, body.data);
  return Response.json({ ok: true });
}
