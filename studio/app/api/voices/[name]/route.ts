import { readFile } from "node:fs/promises";
import { sampleFile } from "@/lib/voice";

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }): Promise<Response> {
  const file = sampleFile((await params).name);
  const bytes = file ? await readFile(file).catch(() => null) : null;
  if (!bytes) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
