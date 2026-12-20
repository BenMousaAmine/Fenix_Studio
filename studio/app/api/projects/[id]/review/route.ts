import { z } from "zod";
import { startReview } from "@/lib/finish";
import { LOCALES } from "@/lib/i18n/messages";
import { readProject } from "@/lib/projects";

const Body = z.object({ style: z.string().nullable(), locale: z.enum(LOCALES).default("en") });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  try {
    await startReview(project, body.data.style, body.data.locale);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
