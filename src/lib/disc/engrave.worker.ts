/// <reference lib="webworker" />
import { coverDarkness, engrave } from "./engrave";

export interface EngraveRequest {
  id: number;
  size: number;
  gap: number;
  /** 封面的 RGBA；没有封面时是 null */
  pixels: Uint8ClampedArray | null;
  loudness: Uint8Array | null;
}

export type EngraveResponse = { id: number; bitmap: ImageBitmap } | { id: number; error: string };

/** 唱片上的墨色不分昼夜（#191715） */
const INK = [25, 23, 21];

self.onmessage = async ({ data }: MessageEvent<EngraveRequest>) => {
  const { id, size, gap, pixels, loudness } = data;
  try {
    const ink = engrave({ size, gap, darkness: pixels && coverDarkness(pixels), loudness });
    const image = new ImageData(size, size);
    for (let i = 0; i < ink.length; i++) {
      image.data[i * 4] = INK[0];
      image.data[i * 4 + 1] = INK[1];
      image.data[i * 4 + 2] = INK[2];
      image.data[i * 4 + 3] = ink[i];
    }
    const bitmap = await createImageBitmap(image);
    self.postMessage({ id, bitmap } satisfies EngraveResponse, [bitmap]);
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : "engrave failed",
    } satisfies EngraveResponse);
  }
};
