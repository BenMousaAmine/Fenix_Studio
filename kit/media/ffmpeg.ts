import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const run = promisify(execFile);

export const VOICE_LUFS = -13.6;
export const MIX_LUFS = -14;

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
  readonly width: number;
  readonly height: number;
}

const HDR_TRANSFERS = new Set(["arib-std-b67", "smpte2084"]);
const SCALE_FLAGS = "accurate_rnd+full_chroma_int";
const BT709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"];

const Probe = z.object({
  streams: z.array(
    z.object({
      codec_type: z.string(),
      color_transfer: z.string().optional(),
      width: z.number().default(0),
      height: z.number().default(0),
      side_data_list: z.array(z.object({ rotation: z.number().optional() })).default([]),
    }),
  ),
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
    "-v", "error", "-show_entries", "stream=codec_type,color_transfer,width,height:stream_side_data=rotation:format=duration", "-of", "json", file,
  ]);
  const data = Probe.parse(JSON.parse(stdout));
  const video = data.streams.find((stream) => stream.codec_type === "video");
  if (!video) throw new Error(`${file} has no video stream`);
  const duration = Number(data.format.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`cannot read the duration of ${file}`);
  const transfer = video.color_transfer ?? "";
  const turned = video.side_data_list.some((item) => Math.abs(item.rotation ?? 0) % 180 === 90);
  return {
    duration,
    width: turned ? video.height : video.width,
    height: turned ? video.width : video.height,
    transfer: HDR_TRANSFERS.has(transfer) ? transfer : null,
    audio: data.streams.some((stream) => stream.codec_type === "audio"),
  };
}

export const MASTER_WIDTH = 1440;

async function masterCodec(fps: number): Promise<readonly string[]> {
  const { stdout } = await run("ffmpeg", ["-hide_banner", "-encoders"], { maxBuffer: 1 << 24 });
  return process.platform === "darwin" && stdout.includes("hevc_videotoolbox")
    ? ["-pix_fmt", "p010le", "-c:v", "hevc_videotoolbox", "-profile:v", "main10", "-q:v", "78", "-g", String(fps), "-tag:v", "hvc1"]
    : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-g", String(fps)];
}

export function masterWidth(source: number): number {
  return source >= MASTER_WIDTH ? MASTER_WIDTH : 1080;
}

export async function makeMaster(source: string, target: string, lut: string | null, fps: number, width = 1080): Promise<void> {
  const height = (width * 16) / 9;
  const tonemap =
    lut === null
      ? ""
      : `,scale=in_color_matrix=bt2020:flags=${SCALE_FLAGS},format=rgb48le,` +
        `lut3d=file=${path.basename(lut)}:interp=tetrahedral,` +
        `scale=out_color_matrix=bt709:out_range=tv:flags=${SCALE_FLAGS},format=yuv420p10le,` +
        "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv";
  await ffmpeg(
    [
      "-y", "-v", "error", ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []), "-i", source,
      "-vf", `fps=${fps},scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height}${tonemap},format=yuv420p10le`,
      ...(await masterCodec(fps)), ...BT709,
      "-c:a", "pcm_s24le", "-ar", "48000", target,
    ],
    lut === null ? undefined : path.dirname(lut),
  );
}

export async function speechTrack(video: string, target: string): Promise<void> {
  await ffmpeg(["-y", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", target]);
}

export interface GradeFiles {
  readonly cubes: readonly string[];
  readonly sharpen: number;
  readonly vignette: number;
}

export async function cutMedia(
  master: string,
  keeps: readonly (readonly [number, number])[],
  fps: number,
  plate: string,
  voice: string,
  grade: GradeFiles | null = null,
): Promise<void> {
  const time = (frame: number): string => (frame / fps).toFixed(6);
  const toRgb = `scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=${SCALE_FLAGS},format=gbrp10le`;
  const parts = keeps.map(([start, end], i) => {
    const length = (end - start) / fps;
    const fade = Math.min(0.01, length / 4).toFixed(4);
    return (
      `[0:v]trim=start_frame=${start}:end_frame=${end},setpts=PTS-STARTPTS${grade ? `,${toRgb},lut3d=file=${path.basename(grade.cubes[i]!)}:interp=tetrahedral` : ""}[v${i}];` +
      `[0:a]atrim=start=${time(start)}:end=${time(end)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:d=${fade},afade=t=out:st=${(length - Number(fade)).toFixed(6)}:d=${fade}[a${i}]`
    );
  });
  const finish = grade
    ? `,unsharp=5:5:${grade.sharpen.toFixed(3)}:5:5:0,vignette=angle=${(grade.vignette * 1.6).toFixed(4)},scale=out_color_matrix=bt709:out_range=tv:flags=${SCALE_FLAGS},format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv`
    : "";
  const video = keeps.map((_, i) => `[v${i}]`).join("");
  const audio = keeps.map((_, i) => `[a${i}]`).join("");
  await ffmpeg([
    "-y", "-v", "error", "-i", master,
    "-filter_complex",
    `${parts.join(";")};${video}concat=n=${keeps.length}:v=1:a=0${finish}[v];${audio}concat=n=${keeps.length}:v=0:a=1[a]`,
    "-map", "[v]", "-an", "-c:v", "libx264", "-preset", grade ? "veryfast" : "medium", "-crf", "12", "-g", "15", "-pix_fmt", "yuv420p", ...BT709, plate,
    "-map", "[a]", "-c:a", "pcm_s24le", voice,
  ], grade?.cubes[0] ? path.dirname(grade.cubes[0]) : undefined);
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

export interface Recording {
  readonly floor: number;
  readonly voice: number;
}

const between = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));

export function voiceChain({ floor, voice }: Recording): string {
  const noise = between((floor + 68) * 1.4, 8, 24);
  const gate = Math.min(voice - 14, floor + 12);
  return [
    "highpass=f=75",
    `afftdn=nr=${noise.toFixed(1)}:nf=${between(floor, -80, -20).toFixed(1)}:tn=1`,
    `agate=threshold=${gate.toFixed(1)}dB:ratio=2:range=0.2:attack=8:release=220:knee=4`,
    "equalizer=f=260:t=q:w=1.1:g=-1.5",
    "equalizer=f=3600:t=q:w=0.9:g=2",
    "deesser=i=0.35:m=0.5:f=0.5",
    `acompressor=threshold=${(voice + 2).toFixed(1)}dB:ratio=2.2:attack=12:release=160:knee=6`,
  ].join(",");
}

export async function prepareVoice(recorded: string, target: string, recording: Recording | null = null): Promise<Loudness> {
  const source = recording ? `${target}.clean.wav` : recorded;
  if (recording) await ffmpeg(["-y", "-v", "error", "-i", recorded, "-af", voiceChain(recording), "-c:a", "pcm_s24le", source]);
  const raw = await loudness(source);
  const gain = (VOICE_LUFS - raw.integrated).toFixed(2);
  await ffmpeg([
    "-y", "-v", "error", "-i", source,
    "-af", `volume=${gain}dB,alimiter=limit=0.74:attack=1:release=40:level=false,aresample=48000`,
    "-ac", "2", "-c:a", "pcm_s24le", target,
  ]);
  if (recording) await rm(source);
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
