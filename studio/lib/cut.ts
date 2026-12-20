export const LEAD = 0.1;
export const TAIL = 0.12;
const MIN_SPAN = 0.04;

export type Span = readonly [number, number];

export interface TimedWord {
  readonly start: number;
  readonly end: number;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

export function normalize(spans: readonly Span[]): Span[] {
  const sorted = spans.filter(([a, b]) => b - a >= MIN_SPAN).toSorted((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of sorted) {
    const last = merged.at(-1);
    if (last && a <= last[1] + 0.01) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged.map(([a, b]) => [round(a), round(b)]);
}

export function subtract(keeps: readonly Span[], from: number, to: number): Span[] {
  return normalize(
    keeps.flatMap(([a, b]): Span[] => {
      if (b <= from || a >= to) return [[a, b]];
      const parts: Span[] = [];
      if (a < from) parts.push([a, from]);
      if (b > to) parts.push([to, b]);
      return parts;
    }),
  );
}

export function union(keeps: readonly Span[], from: number, to: number): Span[] {
  return normalize([...keeps, [from, to]]);
}

export function kept(keeps: readonly Span[], time: number): boolean {
  return keeps.some(([a, b]) => time >= a && time < b);
}

export function wordKept(keeps: readonly Span[], word: TimedWord): boolean {
  return kept(keeps, (word.start + word.end) / 2);
}

export function nextKept(keeps: readonly Span[], time: number): number | null {
  if (kept(keeps, time)) return time;
  const next = keeps.find(([a]) => a > time);
  return next ? next[0] : null;
}

export function keptSeconds(keeps: readonly Span[]): number {
  return keeps.reduce((sum, [a, b]) => sum + (b - a), 0);
}

export function outputTime(keeps: readonly Span[], time: number): number {
  let total = 0;
  for (const [a, b] of keeps) {
    if (time >= b) total += b - a;
    else if (time > a) return total + (time - a);
    else break;
  }
  return total;
}

export function wordRange(words: readonly TimedWord[], first: number, last: number, duration: number): Span {
  const from = words[first];
  const to = words[last];
  if (!from || !to) return [0, 0];
  const before = words[first - 1];
  const after = words[last + 1];
  const start = before ? (before.end + from.start) / 2 : Math.max(0, from.start - LEAD);
  const end = after ? (to.end + after.start) / 2 : Math.min(duration, to.end + TAIL);
  return [round(start), round(end)];
}

export function gaps(keeps: readonly Span[], duration: number): Span[] {
  const result: Span[] = [];
  let cursor = 0;
  for (const [a, b] of keeps) {
    if (a > cursor) result.push([cursor, a]);
    cursor = b;
  }
  if (duration > cursor) result.push([cursor, duration]);
  return result.filter(([a, b]) => b - a >= MIN_SPAN);
}
