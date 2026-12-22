import "server-only";
import { askDirector, askWriter, judged } from "./agent";
import { MESSAGES, type Locale } from "./i18n/messages";
import { confirmScenario, currentCard, scenarioState, unconfirmScenario } from "./scenario";
import type { ProjectInfo } from "./types";
import { startNarration } from "./voice";

export async function produce(project: ProjectInfo, message: string, locale: Locale): Promise<void> {
  const { id } = project;
  const { confirmed, card, voice } = await scenarioState(id);
  if (project.kind === "3d" && card && card.voice.mode !== "none") {
    if (card.voice.mode === "recorded" && !voice.ready) throw new Error("some lines are not recorded yet");
    await confirmScenario(id);
    await startNarration(id, card, project.language, async (ok) => {
      if (ok) await askDirector(project, message, locale, true);
      else if (!confirmed) await unconfirmScenario(id);
    }).catch(async (error: unknown) => {
      if (!confirmed) await unconfirmScenario(id);
      throw error;
    });
    return;
  }
  await confirmScenario(id);
  try {
    await askDirector(project, message, locale, true);
  } catch (error) {
    if (!confirmed) await unconfirmScenario(id);
    throw error;
  }
}

export async function produceAlone(project: ProjectInfo, locale: Locale): Promise<void> {
  if (!judged(project.id)) throw new Error("a job is already running for this project");
  const t = MESSAGES[locale].scenario;
  const card = await currentCard(project.id);
  if (card && card.beats.length > 0) return produce(project, t.produce, locale);
  const { done } = await askWriter(project, t.start, [], locale);
  void done.then((ok) => (ok ? produce(project, t.produce, locale) : undefined)).catch(() => undefined);
}
