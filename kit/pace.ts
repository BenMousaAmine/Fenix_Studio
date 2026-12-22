const SECONDS_PER_FRAME = { raster: 0.15, eevee: 1.8, cycles: 6.5 } as const;
const CYCLES_BUDGET = 20 * 60;

export type Engine = keyof typeof SECONDS_PER_FRAME;

export interface FinishTimes {
  readonly frames: number;
  readonly eevee: number;
  readonly cycles: number;
  readonly best: Engine;
}

export function finishTimes(files: ReadonlyMap<string, string>): FinishTimes | null {
  let frames = 0;
  for (const [name, text] of files) {
    if (!name.startsWith("motion/")) continue;
    const motion = JSON.parse(text) as { spec?: { duration: number }; stage?: { duration: number }; fps: number };
    frames += Math.ceil((motion.stage ?? motion.spec)!.duration * motion.fps);
  }
  if (frames === 0) return null;
  const cycles = Math.round(frames * SECONDS_PER_FRAME.cycles);
  return { frames, eevee: Math.round(frames * SECONDS_PER_FRAME.eevee), cycles, best: best(cycles) };
}

const best = (cycles: number): Engine => (cycles <= CYCLES_BUDGET ? "cycles" : "eevee");

export function bestEngine(times: FinishTimes | null, copies: number): Engine {
  return times === null ? "raster" : best(times.cycles * copies);
}
