import { z } from "zod";
import { gaps, normalize, type Span } from "@/lib/cut";
import { projectState, startPrepare, writeCut } from "@/lib/projects";
import { reasonOf, spokenIn } from "@/components/editor/time";

const Body = z.object({ keeps: z.array(z.tuple([z.number().nonnegative(), z.number().nonnegative()])).min(1) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const state = await projectState(id).catch(() => null);
  if (!state?.cut) return Response.json({ error: "not prepared" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid cut" }, { status: 400 });
  const { duration, words, chunks } = state.cut;
  const keeps = normalize(body.data.keeps.map(([a, b]): Span => [Math.max(0, a), Math.min(duration, b)]));
  if (keeps.length === 0) return Response.json({ error: "keep at least one piece" }, { status: 400 });
  const dropped = gaps(keeps, duration).flatMap((gap) => {
    const reason = reasonOf(gap, words, chunks);
    return reason === "pause" ? [] : [{ start: gap[0], end: gap[1], reason, text: spokenIn(gap, words) }];
  });
  await writeCut(id, keeps, dropped);
  try {
    await startPrepare(state.project);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
