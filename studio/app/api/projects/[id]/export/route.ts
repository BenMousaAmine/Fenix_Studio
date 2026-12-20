import { z } from "zod";
import { startExport } from "@/lib/finish";
import { FINISHES } from "@/lib/types";

const Body = z.object({ each: z.boolean(), finish: z.enum(FINISHES).default("auto") });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  try {
    await startExport(id, body.data.each, body.data.finish);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
