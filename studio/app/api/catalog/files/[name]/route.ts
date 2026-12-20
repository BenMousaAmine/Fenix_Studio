import { readFile } from "node:fs/promises";
import path from "node:path";
import { PREVIEWS } from "@/lib/catalog";

const TYPES: Record<string, string> = { ".mp4": "video/mp4", ".jpg": "image/jpeg" };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await params;
  if (!/^[a-z0-9-]+\.(mp4|jpg)$/.test(name)) return new Response("not found", { status: 404 });
  const body = await readFile(path.join(PREVIEWS, name)).catch(() => null);
  if (!body) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "content-type": TYPES[path.extname(name)] ?? "application/octet-stream", "cache-control": "public, max-age=300" },
  });
}
