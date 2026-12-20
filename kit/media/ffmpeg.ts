import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const run = promisify(execFile);

export const VOICE_LUFS = -13.6;

export interface Loudness {
  readonly integrated: number;
  readonly truePeak: number;
}

export const MUSIC_ALONE_LUFS = -14;

export interface MusicBed {
  readonly track: string;
  readonly voice: string | null;
  readonly target: string;
  readonly duration: number;
  readonly offset: number;
  readonly level: number;
}

export interface VideoInfo {
  readonly duration: number;
  readonly transfer: string | null;
  readonly audio: boolean;
}

const HDR_TRANSFERS = new Set(["arib-std-b67", "smpte2084"]);
const SCALE_FLAGS = "accurate_rnd+full_chroma_int";
const BT709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"];

const Probe = z.object({
  streams: z.array(z.object({ codec_type: z.string(), color_transfer: z.string().optional() })),
  format: z.object({ duration: z.string() }),
});

export async function ffmpeg(args: readonly string[], cwd?: string): Promise<string> {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", ...args], {
    maxBuffer: 64 * 1024 * 1024,
    ...(cwd ? { cwd } : {}),
  });
  return stderr;
}

export async function probeVideo(file: string): Promise<VideoInfo> {
  const { stdout } = await run("ffprobe", [
    "-v", "error", "-show_entries", "stream=codec_type,color_transfer:format=duration", "-of", "json", file,
  ]);
  const data = Probe.parse(JSON.parse(stdout));
  const video = data.streams.find((stream) => stream.codec_type === "video");
  if (!video) throw new Error(`${file} has no video stream`);
  const duration = Number(data.format.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`cannot read the duration of ${file}`);
  const transfer = video.color_transfer ?? "";
  return {
    duration,
    transfer: HDR_TRANSFERS.has(transfer) ? transfer : null,
    audio: data.streams.some((stream) => stream.codec_type === "audio"),
  };
}

export async function makeMaster(source: string, target: string, lut: string | null, fps: number): Promise<void> {
  const tonemap =
    lut === null
      ? ""
      : `,scale=in_color_matrix=bt2020:flags=${SCALE_FLAGS},format=rgb48le,` +
        `lut3d=file=${path.basename(lut)}:interp=tetrahedral,` +
        `scale=out_color_matrix=bt709:out_range=tv:flags=${SCALE_FLAGS},format=yuv420p,` +
        "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv";
  await ffmpeg(
    [
      "-y", "-v", "error", ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []), "-i", source,
      "-vf", `fps=${fps},scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920${tonemap},format=yuv420p`,
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-g", String(fps), ...BT709,
      "-c:a", "pcm_s24le", "-ar", "48000", target,
    ],
    lut === null ? undefined : path.dirname(lut),
  );
}

export async function speechTrack(video: string, target: string): Promise<void> {
  await ffmpeg(["-y", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", target]);
}

export async function cutMedia(
  master: string,
  keeps: readonly (readonly [number, number])[],
  fps: number,
  plate: string,
  voice: string,
): Promise<void> {
  const time = (frame: number): string => (frame / fps).toFixed(6);
  const parts = keeps.map(([start, end], i) => {
    const length = (end - start) / fps;
    const fade = Math.min(0.01, length / 4).toFixed(4);
    return (
      `[0:v]trim=start_frame=${start}:end_frame=${end},setpts=PTS-STARTPTS[v${i}];` +
      `[0:a]atrim=start=${time(start)}:end=${time(end)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:d=${fade},afade=t=out:st=${(length - Number(fade)).toFixed(6)}:d=${fade}[a${i}]`
    );
  });
  const video = keeps.map((_, i) => `[v${i}]`).join("");
  const audio = keeps.map((_, i) => `[a${i}]`).join("");
  await ffmpeg([
    "-y", "-v", "error", "-i", master,
    "-filter_complex",
    `${parts.join(";")};${video}concat=n=${keeps.length}:v=1:a=0[v];${audio}concat=n=${keeps.length}:v=0:a=1[a]`,
    "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "12", "-g", "15", "-pix_fmt", "yuv420p", ...BT709, plate,
    "-map", "[a]", "-c:a", "pcm_s24le", voice,
  ]);
}

export async function probeDuration(file: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const value = Number(stdout.trim());
  if (!Number.isFinite(value) || value <= 0) throw new Error(`cannot read the duration of ${file}`);
  return value;
}

export async function loudness(file: string): Promise<Loudness> {
  const out = await ffmpeg(["-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const integrated = [...out.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1];
  const truePeak = [...out.matchAll(/Peak:\s+(-?[\d.]+) dBFS/g)].at(-1)?.[1];
  if (integrated === undefined || truePeak === undefined) throw new Error(`cannot measure the loudness of ${file}`);
  return { integrated: Number(integrated), truePeak: Number(truePeak) };
}

export async function lastFrameAlpha(video: string, target: string): Promise<void> {
  await ffmpeg(["-y", "-v", "error", "-c:v", "libvpx-vp9", "-sseof", "-0.5", "-i", video, "-update", "1", "-pix_fmt", "rgba", target]);
}

export async function lastFrame(video: string, target: string): Promise<void> {
  await ffmpeg(["-y", "-v", "error", "-sseof", "-0.5", "-i", video, "-update", "1", target]);
}

export async function prepareVoice(source: string, target: string): Promise<Loudness> {
  const raw = await loudness(source);
  const gain = (VOICE_LUFS - raw.integrated).toFixed(2);
  await ffmpeg([
    "-y", "-v", "error", "-i", source,
    "-af", `volume=${gain}dB,alimiter=limit=0.74:attack=1:release=40:level=false,aresample=48000`,
    "-ac", "2", "-c:a", "pcm_s24le", target,
  ]);
  return loudness(target);
}

export async function prepareMusic(bed: MusicBed): Promise<Loudness> {
  const ducked = `${bed.target}.ducked.wav`;
  const end = bed.duration;
  const intro = "volume='if(lt(t,2.6),pow(10,(-4+4*t/2.6)/20),1)':eval=frame:precision=float";
  const tail = `atrim=0:${end.toFixed(6)},afade=t=out:st=${(end - 0.55).toFixed(3)}:d=0.55`;
  const graph = bed.voice
    ? "[1:a]aresample=48000,apad[key];" +
      `[0:a]aresample=48000,${intro}[m];` +
      "[m][key]sidechaincompress=threshold=0.03:ratio=4:attack=25:release=320:makeup=1[d];" +
      `[d]${tail}[o]`
    : `[0:a]aresample=48000,${intro},${tail}[o]`;
  await ffmpeg([
    "-y", "-v", "error",
    "-ss", String(bed.offset), "-t", (end + 0.5).toFixed(3), "-i", bed.track,
    ...(bed.voice ? ["-i", bed.voice] : []),
    "-filter_complex", graph,
    "-map", "[o]", "-c:a", "pcm_s24le", ducked,
  ]);
  const measured = await loudness(ducked);
  const target = bed.voice ? VOICE_LUFS + bed.level : MUSIC_ALONE_LUFS;
  const gain = (target - measured.integrated).toFixed(2);
  await ffmpeg(["-y", "-v", "error", "-i", ducked, "-af", `volume=${gain}dB`, "-c:a", "pcm_s24le", bed.target]);
  await rm(ducked);
  return loudness(bed.target);
}
