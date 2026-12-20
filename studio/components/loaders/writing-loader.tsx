import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { LoaderFrame, type LoaderProps } from "@/components/loaders/loader-frame";

type Word = { width: number; x: number; y: number; r: number; accent?: boolean };

const lines: ReadonlyArray<ReadonlyArray<Word>> = [
  [
    { width: 18, x: 34, y: 30, r: 24 },
    { width: 30, x: -22, y: 44, r: -16 },
    { width: 14, x: 12, y: -18, r: 38 },
    { width: 22, x: -40, y: 22, r: -28 },
  ],
  [
    { width: 26, x: 46, y: -24, r: -20 },
    { width: 16, x: -30, y: 20, r: 32, accent: true },
    { width: 34, x: 10, y: 34, r: 14 },
  ],
  [
    { width: 14, x: 52, y: 16, r: 40 },
    { width: 24, x: 22, y: -42, r: -24 },
    { width: 20, x: -38, y: -20, r: 18 },
    { width: 16, x: -18, y: 26, r: -36 },
  ],
  [
    { width: 28, x: 30, y: -30, r: 22 },
    { width: 18, x: 8, y: -52, r: -30 },
  ],
];

const lineStarts = lines.map((_, index) => lines.slice(0, index).reduce((total, line) => total + line.length, 0));

function WordBar({ word, index }: { word: Word; index: number }) {
  const style = {
    width: `${word.width}%`,
    animationDelay: `${index * 45}ms`,
    "--fenix-loader-x": `${word.x}cqw`,
    "--fenix-loader-y": `${word.y * 0.5}cqw`,
    "--fenix-loader-r": `${word.r}deg`,
  } as CSSProperties;
  return <span className={cn("h-full rounded-full animate-[fenix-loader-word_2.8s_infinite_backwards]", word.accent ? "bg-primary" : "bg-foreground/75")} style={style} />;
}

function WritingLoader({ label, className }: LoaderProps) {
  return (
    <LoaderFrame name="writing" label={label} className={className}>
      <div className="absolute inset-x-[8%] inset-y-[18%] flex flex-col justify-between">
        {lines.map((line, row) => (
          <span key={row} className="flex h-[11%] gap-[4%]">
            {line.map((word, position) => (
              <WordBar key={position} word={word} index={(lineStarts[row] ?? 0) + position} />
            ))}
          </span>
        ))}
      </div>
    </LoaderFrame>
  );
}

export { WritingLoader };
