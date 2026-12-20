import { createWriteStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { isLocale } from "@/lib/i18n/messages";
import { setSource, startStudy, styleDir } from "@/lib/styles";

const EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".webm"]);

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const extension = path.extname(decodeURIComponent(request.headers.get("x-file-name") ?? "")).toLowerCase();
  if (!EXTENSIONS.has(extension)) return Response.json({ error: "unsupported video type" }, { status: 400 });
  if (!request.body) return Response.json({ error: "empty body" }, { status: 400 });
  const locale = request.headers.get("x-locale") ?? "it";
  const name = `reel${extension}`;
  await pipeline(Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>), createWriteStream(path.join(styleDir(id), name)));
  await setSource(id, name);
  await startStudy(id, isLocale(locale) ? locale : "it");
  return Response.json({ ok: true });
}
