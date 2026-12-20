import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const Script = z.object({
  text: z.string().default(""),
  fixes: z.array(z.object({ at: z.number(), word: z.string().trim() })).default([]),
  refused: z.array(z.number()).default([]),
});

export type Script = z.infer<typeof Script>;

export interface Heard {
  readonly word: string;
  readonly start: number;
  readonly end: number;
  readonly probability: number;
}

export interface Correction {
  readonly at: number;
  readonly heard: string;
  readonly written: string;
  readonly by: "script" | "person";
  readonly refused?: true;
}

const NUMBERS: readonly (readonly string[])[] = [
  ["zero"], ["uno", "un", "una", "one", "une"], ["due", "two", "deux"], ["tre", "three", "trois"], ["quattro", "four", "quatre"], ["cinque", "five", "cinq"], ["sei", "six"],
  ["sette", "seven", "sept"], ["otto", "eight", "huit"], ["nove", "nine", "neuf"], ["dieci", "ten", "dix"], ["undici", "eleven", "onze"], ["dodici", "twelve", "douze"],
];
const BY_WORD = new Map(NUMBERS.flatMap((names, value) => names.map((name) => [name, String(value)] as const)));
const JOIN = 0.25;
const SKIP_HEARD = 0.75;
const SKIP_WRITTEN = 0.7;
const MOST_MISSING = 3;
const SAME_TIME = 0.02;

const plain = (text: string): string => {
  const bare = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return BY_WORD.get(bare) ?? bare;
};

export function distance(a: string, b: string): number {
  if (a === b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]! / Math.max(a.length, b.length, 1);
}

interface Step {
  readonly heard: readonly [number, number];
  readonly written: readonly [number, number];
}

function apart(step: Step, heard: readonly string[], written: readonly string[]): readonly Step[] {
  const [[h0, h1], [w0, w1]] = [step.heard, step.written];
  if (h1 - h0 + w1 - w0 !== 3) return [step];
  if (heard[h0] === written[w0]) return [{ heard: [h0, h0 + 1], written: [w0, w0 + 1] }, { heard: [h0 + 1, h1], written: [w0 + 1, w1] }];
  if (heard[h1 - 1] === written[w1 - 1]) return [{ heard: [h0, h1 - 1], written: [w0, w1 - 1] }, { heard: [h1 - 1, h1], written: [w1 - 1, w1] }];
  return [step];
}

const MOVES: readonly (readonly [number, number])[] = [[1, 1], [1, 0], [0, 1], [2, 1], [1, 2]];

function align(heard: readonly string[], written: readonly string[]): Step[] {
  const [n, m] = [heard.length, written.length];
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  const came = Array.from({ length: n + 1 }, () => new Int8Array(m + 1).fill(-1));
  cost[0]![0] = 0;
  const price = (i: number, j: number, di: number, dj: number): number => {
    if (dj === 0) return SKIP_HEARD;
    if (di === 0) return SKIP_WRITTEN;
    const apart = distance(heard.slice(i, i + di).join(""), written.slice(j, j + dj).join(""));
    return di === dj ? apart * 1.5 : apart * 2 + JOIN;
  };
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const base = cost[i]![j]!;
      if (base === Infinity) continue;
      MOVES.forEach(([di, dj], move) => {
        if (i + di > n || j + dj > m) return;
        const total = base + price(i, j, di, dj);
        if (total < cost[i + di]![j + dj]! - 1e-9) {
          cost[i + di]![j + dj] = total;
          came[i + di]![j + dj] = move;
        }
      });
    }
  }
  const steps: Step[] = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const [di, dj] = MOVES[came[i]![j]!]!;
    steps.push({ heard: [i - di, i], written: [j - dj, j] });
    i -= di;
    j -= dj;
  }
  return steps.reverse().flatMap((step) => apart(step, heard, written)).reduce<Step[]>((list, step) => {
    const last = list.at(-1);
    const [extra, absent] = [step.written[0] === step.written[1], step.heard[0] === step.heard[1]];
    const gap = last && (last.written[0] === last.written[1] || last.heard[0] === last.heard[1]);
    if (!last || !gap || !(extra || absent)) return [...list, step];
    const merged: Step = { heard: [last.heard[0], step.heard[1]], written: [last.written[0], step.written[1]] };
    return merged.written[1] - merged.written[0] > MOST_MISSING ? [...list, step] : [...list.slice(0, -1), merged];
  }, []);
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

function spread(texts: readonly string[], start: number, end: number): Heard[] {
  const letters = texts.reduce((sum, text) => sum + Math.max(1, plain(text).length), 0);
  let at = start;
  return texts.map((word) => {
    const until = at + ((end - start) * Math.max(1, plain(word).length)) / letters;
    const made = { word, start: round(at), end: round(until), probability: 1 };
    at = until;
    return made;
  });
}

export function followScript(words: readonly Heard[], text: string): { readonly words: readonly Heard[]; readonly corrections: readonly Correction[] } {
  const written = text.split(/\s+/).filter((token) => plain(token) !== "");
  if (written.length === 0 || words.length === 0) return { words, corrections: [] };
  const steps = align(words.map((word) => plain(word.word)), written.map(plain));
  const out: Heard[] = [];
  const corrections: Correction[] = [];
  let missing: string[] = [];
  const settle = (): void => {
    const last = out.at(-1);
    if (last && missing.length > 0 && missing.length <= MOST_MISSING) {
      out.splice(-1, 1, ...spread([last.word, ...missing], last.start, last.end));
      corrections.push({ at: last.start, heard: "", written: missing.join(" "), by: "script" });
    }
    missing = [];
  };
  for (const step of steps) {
    const said = words.slice(...step.heard);
    const tokens = written.slice(...step.written);
    if (said.length === 0) {
      missing.push(...tokens);
      continue;
    }
    const [first, end] = [said[0]!, said.at(-1)!.end];
    if (missing.length > 0 && missing.length <= MOST_MISSING && tokens.length > 0 && /[.!?]$/u.test(out.at(-1)?.word ?? ".")) {
      tokens.unshift(...missing);
      corrections.push({ at: first.start, heard: said.map((word) => word.word).join(" "), written: tokens.join(" "), by: "script" });
      missing = [];
      out.push(...spread(tokens, first.start, end));
      continue;
    }
    settle();
    if (tokens.length === 0) {
      out.push(...said);
      continue;
    }
    out.push(...spread(tokens, first.start, end));
    const [before, after] = [said.map((word) => word.word).join(" "), tokens.join(" ")];
    if (said.map((word) => plain(word.word)).join("") !== tokens.map(plain).join("")) corrections.push({ at: first.start, heard: before, written: after, by: "script" });
  }
  settle();
  return { words: out, corrections };
}

export function correct(words: readonly Heard[], script: Script): { readonly words: readonly Heard[]; readonly corrections: readonly Correction[] } {
  const near = (times: readonly number[], at: number): boolean => times.some((time) => Math.abs(time - at) < SAME_TIME);
  const aligned = followScript(words, script.text);
  const refused = aligned.corrections.filter((item) => near(script.refused, item.at));
  const kept = refused.length === 0 ? aligned.words : restore(words, aligned.words, refused);
  const fixed: Correction[] = [];
  const last = kept.flatMap((word) => {
    const fix = script.fixes.findLast((item) => Math.abs(item.at - word.start) < SAME_TIME);
    if (!fix) return [word];
    if (fix.word === word.word) return [{ ...word, probability: 1 }];
    fixed.push({ at: word.start, heard: word.word, written: fix.word, by: "person" });
    return fix.word === "" ? [] : spread(fix.word.split(/\s+/), word.start, word.end);
  });
  return { words: last, corrections: [...aligned.corrections.map((item) => (refused.includes(item) ? { ...item, refused: true as const } : item)), ...fixed].sort((a, b) => a.at - b.at) };
}

function restore(heard: readonly Heard[], written: readonly Heard[], refused: readonly Correction[]): Heard[] {
  const spans = refused.map((item) => {
    const start = item.at;
    const count = item.heard === "" ? 1 : item.heard.split(" ").length;
    const from = heard.findIndex((word) => Math.abs(word.start - start) < SAME_TIME);
    return from < 0 ? null : { words: heard.slice(from, from + count) };
  });
  return spans.reduce<Heard[]>((list, span) => {
    if (!span || span.words.length === 0) return list;
    const [start, end] = [span.words[0]!.start, span.words.at(-1)!.end];
    const inside = (word: Heard): boolean => word.start >= start - 1e-3 && word.start < end - 1e-3;
    const at = list.findIndex(inside);
    const rest = list.filter((word) => !inside(word));
    return at < 0 ? list : [...rest.slice(0, at), ...span.words, ...rest.slice(at)];
  }, [...written]);
}

export async function readScript(dir: string): Promise<Script> {
  const raw = await readFile(path.join(dir, "script.json"), "utf8").catch(() => "{}");
  return Script.parse(JSON.parse(raw));
}

type Timed = Pick<Heard, "word" | "start" | "end">;

export function moveRefs(plan: unknown, before: readonly Timed[], after: readonly Timed[]): unknown {
  const holding = (time: number): number => Math.max(0, after.findLastIndex((word) => word.start <= time + SAME_TIME));
  const single = (index: number): number => (before[index] ? holding(before[index].start) : index);
  const range = ([first, last]: readonly [number, number]): [number, number] => {
    const [from, to] = [before[first], before[last]];
    if (!from || !to) return [first, last];
    const inside = after.flatMap((word, i) => ((word.start + word.end) / 2 >= from.start && (word.start + word.end) / 2 <= to.end ? [i] : []));
    return inside.length > 0 ? [inside[0]!, inside.at(-1)!] : [single(first), single(last)];
  };
  const walk = (value: unknown, key: string): unknown => {
    if (Array.isArray(value)) return key === "words" && value.length === 2 && value.every((item) => typeof item === "number") ? range(value as [number, number]) : value.map((item) => walk(item, ""));
    if (typeof value !== "object" || value === null) return value;
    const moved = Object.fromEntries(Object.entries(value).map(([name, item]) => [name, walk(item, name)]));
    if (typeof moved["word"] !== "number") return moved;
    const word = single(moved["word"]);
    return { ...moved, word, ...(typeof moved["text"] === "string" && after[word] ? { text: after[word].word } : {}) };
  };
  return walk(plan, "");
}
