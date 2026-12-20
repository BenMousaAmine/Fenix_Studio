import { z } from "zod";
import { askDirector, askWriter } from "@/lib/agent";
import { LOCALES } from "@/lib/i18n/messages";
import { readProject } from "@/lib/projects";
import { chooseLook, forgetLook, LookPatch } from "@/lib/crew/looks.ts";
import { projectDir } from "@/lib/paths";
import { changeVoice, confirmScenario, knownRefs, scenarioState, unconfirmScenario, VoicePatch } from "@/lib/scenario";
import { startNarration } from "@/lib/voice";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("say"), message: z.string().trim().min(1).max(4000), images: z.array(z.string()).max(8).default([]), locale: z.enum(LOCALES) }),
  z.object({ action: z.literal("look"), look: LookPatch.nullable() }),
  z.object({ action: z.literal("voice"), voice: VoicePatch }),
  z.object({ action: z.literal("confirm"), message: z.string().trim().min(1).max(1000), locale: z.enum(LOCALES) }),
]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const project = await readProject(id).catch(() => null);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });
  const data = body.data;
  try {
    if (data.action === "say") {
      await askWriter(project, data.message, await knownRefs(id, data.images), data.locale);
    } else {
      const { running, confirmed, card, voice, look } = await scenarioState(id);
      if (running || voice.running) throw new Error("wait for the scenario to be updated");
      if (data.action === "look") await (data.look ? chooseLook(projectDir(id), data.look) : forgetLook(projectDir(id)));
      else if (data.action === "confirm" && look.deciding && look.by === null) throw new Error("wait for the look to be chosen");
      else if (data.action === "voice") await changeVoice(id, data.voice);
      else if (project.kind === "3d" && card && card.voice.mode !== "none") {
        if (card.voice.mode === "recorded" && !voice.ready) throw new Error("some lines are not recorded yet");
        await confirmScenario(id);
        await startNarration(id, card, project.language, async (ok) => {
          if (ok) await askDirector(project, data.message, data.locale, true);
          else if (!confirmed) await unconfirmScenario(id);
        }).catch(async (error: unknown) => {
          if (!confirmed) await unconfirmScenario(id);
          throw error;
        });
      } else {
        await confirmScenario(id);
        try {
          await askDirector(project, data.message, data.locale, true);
        } catch (error) {
          if (!confirmed) await unconfirmScenario(id);
          throw error;
        }
      }
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 409 });
  }
  return Response.json({ ok: true });
}
