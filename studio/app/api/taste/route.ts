import { z } from "zod";
import { readTaste, writeTaste } from "@/lib/taste";

export async function GET(): Promise<Response> {
  return Response.json({ text: await readTaste() });
}

export async function PUT(request: Request): Promise<Response> {
  const body = z.object({ text: z.string().max(20000) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid text" }, { status: 400 });
  await writeTaste(body.data.text);
  return Response.json({ ok: true });
}
