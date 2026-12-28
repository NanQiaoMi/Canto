"use client";

import { useEffect, useState } from "react";

const SAMPLE_SIZE = 8;
/** 背景的平均亮度与最亮处上限（0–255）：封面里有大块白色时，白字压在上面也要看得清 */
const TARGET_MEAN = 62;
const TARGET_PEAK = 110;
const FALLBACK = 0.45;

/** 由封面各处的亮度推出背景该乘多少：亮封面压暗，暗封面少压。 */
export function brightnessForLumas(lumas: number[]): number {
  if (lumas.length === 0) return FALLBACK;
  const sorted = [...lumas].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, luma) => sum + luma, 0) / sorted.length;
  const peak = sorted[Math.floor((sorted.length - 1) * 0.97)];
  const value = Math.min(TARGET_MEAN / Math.max(1, mean), TARGET_PEAK / Math.max(1, peak));
  return Number(Math.max(0.3, Math.min(1.2, value)).toFixed(2));
}

export function useCoverBrightness(cover?: string): number {
  const [result, setResult] = useState<{ cover: string; value: number } | null>(null);

  useEffect(() => {
    if (!cover) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = SAMPLE_SIZE;
      canvas.height = SAMPLE_SIZE;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (cancelled || !ctx) return;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      try {
        const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const lumas: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          lumas.push(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
        }
        setResult({ cover, value: brightnessForLumas(lumas) });
      } catch {
        // 跨域封面读不了像素，用折中值
      }
    };
    image.src = cover;
    return () => {
      cancelled = true;
    };
  }, [cover]);

  return result && result.cover === cover ? result.value : FALLBACK;
}
