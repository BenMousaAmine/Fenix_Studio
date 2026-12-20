import type { Span } from "@/lib/cut";
import type { ChunkInfo, WordInfo } from "@/lib/types";

export type RemovedReason = "restart" | "noise" | "pause" | "cut";

export function clock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, "0")}`;
}

export function reasonOf(gap: Span, words: readonly WordInfo[], chunks: readonly ChunkInfo[]): RemovedReason {
  const inside = words.filter((word) => {
    const middle = (word.start + word.end) / 2;
    return middle >= gap[0] && middle < gap[1];
  });
  if (inside.length === 0) return "pause";
  if (inside.some((word) => chunks[word.chunk]?.status === "noise")) return "noise";
  const restart = inside.some((word) => {
    const chunk = chunks[word.chunk];
    return chunk?.status === "restart" || (chunk?.status === "trimmed" && chunk.cut !== undefined && word.start >= chunk.cut - 0.05);
  });
  return restart ? "restart" : "cut";
}

export function spokenIn(gap: Span, words: readonly WordInfo[]): string {
  return words
    .filter((word) => {
      const middle = (word.start + word.end) / 2;
      return middle >= gap[0] && middle < gap[1];
    })
    .map((word) => word.text)
    .join(" ");
}
