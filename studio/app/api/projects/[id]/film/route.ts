import { readFile } from "node:fs/promises";
import { filmFile } from "@/lib/film";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const version = new URL(request.url).searchParams.get("v") ?? "";
  const image = await Promise.resolve()
    .then(() => readFile(filmFile(id, version)))
    .catch(() => null);
  if (!image) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(image), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
}
