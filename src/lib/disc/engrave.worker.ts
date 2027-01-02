/// <reference lib="webworker" />
import { coverDarkness, engrave } from "./engrave";
import { measureLoudness } from "@/lib/audio/loudness";
import { patternDarkness } from "./pattern";
import { cropForSpines, engraveSpines } from "./spineArt";

export interface EngraveRequest {
  id: number;
  size: number;
  gap: number;
  /** 封面的 RGBA；没有封面时是 null */
  pixels: Uint8ClampedArray | null;
  /** 没有封面时按它刻一幅图案；也没有名字就是素面 */
  name: string;
  loudness: Uint8Array | null;
}

/** 一层书脊合起来的一幅画 */
export interface SpineArtRequest {
  id: number;
  /** 正方形封面的 RGBA 和边长 */
  pixels: Uint8ClampedArray;
  side: number;
  width: number;
  height: number;
  gap: number;
}

/** 量一首歌有多响：和刻线用同一份解出来的声音 */
export interface LoudnessRequest {
  id: number;
  channels: Float32Array<ArrayBuffer>[];
  rate: number;
}

export type EngraveResponse =
  | { id: number; bitmap: ImageBitmap }
  | { id: number; dark: Blob; light: Blob }
  | { id: number; heard: number | null }
  | { id: number; error: string };

/** 唱片上的墨色不分昼夜（#191715） */
const INK = [25, 23, 21];

/** 印在深色书脊上的纸色 */
const PAPER = [245, 241, 232];

const paint = (ink: Uint8ClampedArray, [r, g, b]: number[], width: number) => {
  const image = new ImageData(width, ink.length / width);
  for (let i = 0; i < ink.length; i++) image.data.set([r, g, b, ink[i]], i * 4);
  return image;
};

async function cutSpines({ id, pixels, side, width, height, gap }: SpineArtRequest) {
  const lines = engraveSpines(width, height, gap, cropForSpines(pixels, side, width / height));
  const toFile = (ink: Uint8ClampedArray, color: number[]) => {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")!.putImageData(paint(ink, color, width), 0, 0);
    return canvas.convertToBlob();
  };
  const [dark, light] = await Promise.all([toFile(lines.dark, INK), toFile(lines.light, PAPER)]);
  self.postMessage({ id, dark, light } satisfies EngraveResponse);
}

self.onmessage = async ({
  data,
}: MessageEvent<EngraveRequest | SpineArtRequest | LoudnessRequest>) => {
  const { id } = data;
  try {
    if ("channels" in data) {
      const heard = measureLoudness(data.channels, data.rate);
      return self.postMessage({ id, heard } satisfies EngraveResponse);
    }
    if ("side" in data) return await cutSpines(data);
    const { size, gap, pixels, name, loudness } = data;
    const darkness = pixels ? coverDarkness(pixels) : name ? patternDarkness(name) : null;
    const ink = engrave({ size, gap, darkness, loudness });
    const bitmap = await createImageBitmap(paint(ink, INK, size));
    self.postMessage({ id, bitmap } satisfies EngraveResponse, [bitmap]);
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : "engrave failed",
    } satisfies EngraveResponse);
  }
};
