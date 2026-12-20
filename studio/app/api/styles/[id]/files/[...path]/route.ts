import { readFile } from "node:fs/promises";
import path from "node:path";
import { styleDir } from "@/lib/styles";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".mov": "video/quicktime" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; path: string[] }> }): Promise<Response> {
  const { id, path: parts } = await params;
  let target: string;
  try {
    const dir = styleDir(id);
    target = path.resolve(dir, parts.join("/"));
    if (!target.startsWith(`${dir}${path.sep}`)) throw new Error("outside");
  } catch {
    return new Response("forbidden", { status: 403 });
  }
  const body = await readFile(target).catch(() => null);
  if (!body) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(body), { headers: { "content-type": TYPES[path.extname(target).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" } });
}
