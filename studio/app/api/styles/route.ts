import { z } from "zod";
import { createStyle } from "@/lib/styles";

const Body = z.object({ fileName: z.string().min(1).max(300) });

export async function POST(request: Request): Promise<Response> {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "fileName is required" }, { status: 400 });
  return Response.json({ id: await createStyle(body.data.fileName) });
}
