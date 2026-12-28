"use client";

import { useEffect } from "react";
import { inkPalette, type InkPalette } from "@/lib/theme/coverInk";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeStore } from "@/store/themeStore";
import { extractCoverInk } from "@/utils/colorExtractor";

/** 色块 / 专色的 CSS 变量只在这里写入；明暗两套专色由 globals.css 按 html class 选用 */
export function applyInkPalette({ field, spotDay, spotNight }: InkPalette): void {
  const { style } = document.documentElement;
  style.setProperty("--c-field", field.join(" "));
  style.setProperty("--ink-spot-day", spotDay.join(" "));
  style.setProperty("--ink-spot-night", spotNight.join(" "));
}

/** 当前歌曲的封面 → 界面的色块与专色。关闭「动态主题」时固定用陶土橙。 */
export function useCoverInk(): void {
  const cover = usePlayerStore((state) => state.currentSong?.cover);
  const isDynamicTheme = useThemeStore((state) => state.isDynamicTheme);

  useEffect(() => {
    let cancelled = false;
    void extractCoverInk(isDynamicTheme ? cover : undefined).then((ink) => {
      if (!cancelled) applyInkPalette(inkPalette(ink));
    });
    return () => {
      cancelled = true;
    };
  }, [cover, isDynamicTheme]);
}
