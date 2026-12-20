import { z } from "zod";
import { readProject } from "@/lib/projects";
import { changeLine, currentCard } from "@/lib/scenario";
import { dropTake, dropWhole, saveTake, saveWhole, startSpeaking } from "@/lib/voice";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("speak") }),
  z.object({ action: z.literal("redo"), beat: z.number().int().min(0) }),
  z.object({ action: z.literal("line"), beat: z.number().int().min(0), say: z.string().trim().max(600) }),
  z.object({ action: z.literal("dropWhole") }),
]);

type Context = { params: Promise<{ id: string }> };

const fail = (error: unknown, status: number): Response => Response.json({ error: error instanceof Error ? error.message : String(error) }, { status });

export async function POST(request: Request, { params }: Context): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  const data = body.data;
  try {
    const card = await currentCard(id);
    if (!card) throw new Error("there is no scenario yet");
    if (data.action === "line") await changeLine(id, data.beat, data.say);
    if (data.action === "dropWhole") await dropWhole(id);
    if (data.action === "redo") await dropTake(id, card, card.beats[data.beat]?.say ?? "");
    if (data.action === "speak" || (data.action === "redo" && card.voice.mode === "generated")) await startSpeaking(id, card, project.language);
  } catch (error) {
    return fail(error, 409);
  }
  return Response.json({ ok: true });
}

export async function PUT(request: Request, { params }: Context): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const text = new URL(request.url).searchParams.get("beat");
  try {
    const bytes = Buffer.from(await request.arrayBuffer());
    if (text === null) await saveWhole(id, bytes);
    else {
      const say = (await currentCard(id))?.beats[Number(text)]?.say.trim();
      if (!say) throw new Error("this line does not exist any more");
      await saveTake(id, say, bytes);
    }
  } catch (error) {
    return fail(error, 400);
  }
  return Response.json({ ok: true });
}
