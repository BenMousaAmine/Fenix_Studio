import { createWriteStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { readProject, saveProject } from "@/lib/projects";
import { insideProject } from "@/lib/paths";

const EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".mkv", ".webm"]);

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const extension = path.extname(decodeURIComponent(request.headers.get("x-file-name") ?? "")).toLowerCase();
  if (!EXTENSIONS.has(extension)) return Response.json({ error: "unsupported video type" }, { status: 400 });
  if (!request.body) return Response.json({ error: "empty body" }, { status: 400 });
  const name = `video${extension}`;
  await pipeline(Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>), createWriteStream(insideProject(id, `source/${name}`)));
  await saveProject({ ...project, source: name });
  return Response.json({ ok: true });
}
