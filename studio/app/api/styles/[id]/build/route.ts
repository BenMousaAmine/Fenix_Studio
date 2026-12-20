import { z } from "zod";
import { LOCALES } from "@/lib/i18n/messages";
import { buildScene } from "@/lib/styles";

const Body = z.object({ gap: z.int().min(0), locale: z.enum(LOCALES) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  try {
    await buildScene(id, body.data.gap, body.data.locale);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
