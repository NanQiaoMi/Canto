/** 格式转换：每种格式怎么存、转完大概多大。界面和转换线程共用 */
import type { ProbedAudio } from "./trackCutting";

export interface ConvertSettings {
  targetFormat: string;
  /** kbps，只对有损格式有用 */
  bitrate: number;
  sampleRate: number;
  channels: number;
  preserveMetadata: boolean;
}

interface OutputFormat {
  label: string;
  extension: string;
  mimeType: string;
  codec: string;
  lossless?: boolean;
  /** 装得下封面图片的格式。往 OGG 里塞图片会变成一段视频 */
  cover?: boolean;
  /** 编码器接受的最高采样率 */
  maxSampleRate?: number;
  /** 单声道时编码器接受的最高比特率 */
  maxMonoBitrate?: number;
}

const FORMATS: Record<string, OutputFormat> = {
  mp3: {
    label: "MP3",
    extension: "mp3",
    mimeType: "audio/mpeg",
    codec: "libmp3lame",
    cover: true,
    maxSampleRate: 48000,
  },
  wav: {
    label: "WAV",
    extension: "wav",
    mimeType: "audio/wav",
    codec: "pcm_s16le",
    lossless: true,
  },
  flac: {
    label: "FLAC",
    extension: "flac",
    mimeType: "audio/flac",
    codec: "flac",
    lossless: true,
    cover: true,
  },
  // 裸的 .aac 存不了歌名和封面，也不带时长，所以装进 .m4a
  aac: {
    label: "AAC",
    extension: "m4a",
    mimeType: "audio/mp4",
    codec: "aac",
    cover: true,
    maxMonoBitrate: 192,
  },
  ogg: {
    label: "OGG",
    extension: "ogg",
    mimeType: "audio/ogg",
    codec: "libvorbis",
    maxSampleRate: 48000,
    maxMonoBitrate: 192,
  },
};

export const CONVERT_FORMATS = Object.entries(FORMATS).map(
  ([id, { label }]) => [id, label] as const
);

export const getConvertOutput = (format: string): OutputFormat => FORMATS[format] ?? FORMATS.mp3;

/** 选的数超过这种格式能存的，就用它能存的最高值，不让整首失败 */
export function getUsableSettings({
  targetFormat,
  bitrate,
  sampleRate,
  channels,
}: ConvertSettings) {
  const { maxSampleRate = Infinity, maxMonoBitrate = Infinity } = getConvertOutput(targetFormat);
  return {
    sampleRate: Math.min(sampleRate, maxSampleRate),
    bitrate: channels === 1 ? Math.min(bitrate, maxMonoBitrate) : bitrate,
  };
}

export function buildConvertArgs(
  settings: ConvertSettings,
  source: ProbedAudio,
  input: string,
  output: string,
  withCover = settings.preserveMetadata
): string[] {
  const format = getConvertOutput(settings.targetFormat);
  const { sampleRate, bitrate } = getUsableSettings(settings);
  const args = ["-i", input, "-map", "0:a:0"];
  if (withCover && format.cover) {
    args.push("-map", "0:v:0?", "-c:v", "copy", "-disposition:v:0", "attached_pic");
  }
  args.push("-map_metadata", settings.preserveMetadata ? "0" : "-1");
  args.push("-ar", String(sampleRate), "-ac", String(settings.channels), "-c:a", format.codec);
  if (!format.lossless) args.push("-b:a", `${bitrate}k`);
  // 有损的歌解出来是小数，不写明就会存成 24 位，比 WAV 还大
  if (format.codec === "flac") args.push("-sample_fmt", source.highResolution ? "s32" : "s16");
  if (format.extension === "mp3") args.push("-id3v2_version", "3");
  args.push("-y", output);
  return args;
}

/** FLAC 一般能压到 WAV 的六成多，每首不一样，只能估 */
const FLAC_SHARE = 0.65;

/** 转完大概多少字节 */
export function estimateConvertedBytes(settings: ConvertSettings, seconds: number): number {
  const format = getConvertOutput(settings.targetFormat);
  const { sampleRate, bitrate } = getUsableSettings(settings);
  if (!format.lossless) return ((bitrate * 1000) / 8) * seconds;
  const plain = sampleRate * settings.channels * 2 * seconds;
  return format.codec === "flac" ? plain * FLAC_SHARE : plain;
}

/** 大小怎么变，用一句话说 */
export function describeSizeChange(from: number, to: number): string {
  const ratio = to / from;
  if (ratio < 0.95) return `大约小 ${Math.round((1 - ratio) * 100)}%`;
  if (ratio <= 1.05) return "大小差不多";
  if (ratio < 1.95) return `大约大 ${Math.round((ratio - 1) * 100)}%`;
  return `大约是原来的 ${Math.round(ratio)} 倍`;
}

/** 还要多久，用一句话说 */
export function describeTimeLeft(seconds: number): string {
  if (seconds < 5) return "马上就好";
  if (seconds < 55) return `大约还要 ${Math.ceil(seconds / 5) * 5} 秒`;
  return `大约还要 ${Math.round(seconds / 60) || 1} 分钟`;
}

/** 多大，写到看得懂的程度就够 */
export function describeBytes(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 10) return `${Math.round(mb)} MB`;
  return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
