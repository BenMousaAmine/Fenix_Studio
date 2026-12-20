import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { correct, followScript, moveRefs, type Heard } from "../kit/plan/script.ts";

const said = (text: string, uncertain: readonly number[] = []): Heard[] => text.split(" ").map((word, i) => ({ word, start: i * 0.4, end: i * 0.4 + 0.36, probability: uncertain.includes(i) ? 0.3 : 0.9 }));
const text = (words: readonly Heard[]): string => words.map((word) => word.word).join(" ");
const monotonic = (words: readonly Heard[]): boolean => words.every((word, i) => word.end >= word.start && (i === 0 || word.start >= words[i - 1]!.start - 1e-9));

test("the words Whisper got wrong are written as in the script, with the times of the voice", () => {
  const heard = said("Uno, se rilancia poco e spesso. meglio 10 piccolo aggiornamenti");
  const { words, corrections } = followScript(heard, "Uno: si rilascia poco e spesso, meglio dieci piccoli aggiornamenti");
  assert.equal(text(words), "Uno: si rilascia poco e spesso, meglio dieci piccoli aggiornamenti");
  words.forEach((word, i) => assert.ok(Math.abs(word.start - heard[i]!.start) < 0.002));
  assert.deepEqual(corrections.map((item) => [item.heard, item.written]), [["se", "si"], ["rilancia", "rilascia"], ["piccolo", "piccoli"]]);
});

test("words that were joined, split or lost find their place", () => {
  const heard = said("ha un non sono responsabile");
  assert.equal(text(followScript(said("ogni problema hanno solo responsabile"), "ogni problema ha un solo responsabile").words), "ogni problema ha un solo responsabile");
  assert.ok(monotonic(followScript(heard, "ha un solo responsabile").words));
  const lost = followScript(said("Tu lavori in team tech"), "Tu lavori in un team tech");
  assert.equal(text(lost.words), "Tu lavori in un team tech");
  assert.ok(monotonic(lost.words));
});

test("a sentence of the script that was never said is not invented, what was added stays", () => {
  const { words } = followScript(said("ciao a tutti oggi parliamo di basilico"), "ciao a tutti benvenuti nel mio canale iscrivetevi subito oggi parliamo di basilico");
  assert.equal(text(words), "ciao a tutti oggi parliamo di basilico");
  assert.equal(text(followScript(said("oggi ehm parliamo di basilico"), "oggi parliamo di basilico").words), "oggi ehm parliamo di basilico");
});

test("a correction can be refused, and the person can write a word by hand", () => {
  const heard = said("se rilancia poco e spesso", [0]);
  const script = { text: "si rilascia poco e spesso", fixes: [], refused: [0.4] };
  assert.equal(text(correct(heard, script).words), "si rilancia poco e spesso");
  assert.deepEqual(correct(heard, script).corrections.map((item) => [item.written, item.refused ?? false]), [["si", false], ["rilascia", true]]);
  assert.equal(correct(heard, { text: "", fixes: [{ at: 0, word: "se" }], refused: [] }).words[0]?.probability, 1);
  const byHand = correct(heard, { text: "", fixes: [{ at: 0, word: "si" }, { at: 0.4, word: "rilascia sempre" }], refused: [] });
  assert.equal(text(byHand.words), "si rilascia sempre poco e spesso");
  assert.deepEqual(byHand.corrections.map((item) => item.by), ["person", "person"]);
  assert.deepEqual(correct(heard, { text: "", fixes: [], refused: [] }), { words: heard, corrections: [] });
});

test("a word corrected after the edit moves every reference of the plan with it", () => {
  const heard = said("ogni problema hanno solo responsabile certo");
  const { words } = followScript(heard, "ogni problema ha un solo responsabile certo");
  const plan = { shots: [{ at: { word: 4, text: "responsabile", offset: 0.1 }, layout: "speaker" }, { at: 2 }], scenes: { a: { use: "counter", cues: { in: [{ word: 1 }, { word: 5 }] } } }, captions: [{ words: [0, 1] }, { words: [2, 4], text: "un solo" }] };
  assert.deepEqual(moveRefs(plan, heard, words), { shots: [{ at: { word: 5, text: "responsabile", offset: 0.1 }, layout: "speaker" }, { at: 2 }], scenes: { a: { use: "counter", cues: { in: [{ word: 1 }, { word: 6 }] } } }, captions: [{ words: [0, 1] }, { words: [2, 5], text: "un solo" }] });
  assert.deepEqual(moveRefs(plan, heard, heard), plan);
});

test("the real take of the tests reads exactly like its script", () => {
  const raw = JSON.parse(readFileSync(new URL("./fixtures/team-tech-heard.json", import.meta.url), "utf8")) as { words: Heard[]; script: string };
  const { words } = followScript(raw.words, raw.script);
  const bare = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  assert.equal(bare(text(words)), bare(raw.script));
  assert.ok(monotonic(words));
});
