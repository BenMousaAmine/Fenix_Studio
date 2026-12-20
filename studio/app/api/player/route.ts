import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "@/lib/paths";

export async function GET(): Promise<Response> {
  const body = await readFile(path.join(ROOT, "node_modules", "hyperframes", "dist", "hyperframes-player.global.js"));
  return new Response(new Uint8Array(body), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
