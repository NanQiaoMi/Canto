"use client";

import { useEffect } from "react";
import { getShownSong, releaseShownSong, setShownSong } from "@/hooks/useShownSong";
import { inkPalette, type InkPalette } from "@/lib/theme/coverInk";
import { canWipe, wipeTo } from "@/lib/theme/songWipe";
import { usePlayerStore } from "@/store/playerStore";
import { useThemeStore } from "@/store/themeStore";
import { extractCoverInk } from "@/utils/colorExtractor";

/** 取色慢时最多让画面等这么久，超过就先换歌、颜色随后跟上 */
const INK_WAIT_MS = 300;

/** 色块 / 专色的 CSS 变量只在这里写入；明暗两套专色由 globals.css 按 html class 选用 */
export function applyInkPalette({ field, spotDay, spotNight }: InkPalette): void {
  const { style } = document.documentElement;
  style.setProperty("--c-field", field.join(" "));
  style.setProperty("--ink-spot-day", spotDay.join(" "));
  style.setProperty("--ink-spot-night", spotNight.join(" "));
}

/**
 * 当前歌曲 → 画面：取好封面的颜色，再把歌名、封面、色块一次换上。
 * 关闭「动态主题」时固定用陶土橙。
 */
export function useCoverInk(): void {
  const song = usePlayerStore((state) => state.currentSong);
  const isDynamicTheme = useThemeStore((state) => state.isDynamicTheme);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const palette = extractCoverInk(isDynamicTheme ? song?.cover : undefined).then(inkPalette);
    const applyLate = () =>
      void palette.then((ready) => {
        if (!cancelled) applyInkPalette(ready);
      });

    const isSwitch = song !== null && getShownSong() !== null && song.id !== getShownSong()?.id;
    if (!isSwitch || !canWipe()) {
      setShownSong(song);
      applyLate();
    } else {
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), INK_WAIT_MS);
      });
      void Promise.race([palette, timeout]).then((ready) => {
        if (cancelled) return;
        const update = () => {
          setShownSong(song);
          if (ready) applyInkPalette(ready);
        };
        if (canWipe()) wipeTo(update);
        else update();
        if (!ready) applyLate();
      });
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [song, isDynamicTheme]);

  useEffect(() => releaseShownSong, []);
}
