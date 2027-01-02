"use client";

import { useEffect } from "react";
import { getShownSong, releaseShownSong, setShownSong } from "@/hooks/useShownSong";
import { inkPalette, type InkPalette } from "@/lib/theme/coverInk";
import { canAnimateScreen, changeScreen } from "@/lib/theme/screenChange";
import { listenForDisc, warmStageDisc } from "@/services/discEngraver";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useThemeStore } from "@/store/themeStore";
import { extractCoverInk } from "@/utils/colorExtractor";

/** 取色慢时最多让画面等这么久，超过就先换歌、颜色随后跟上 */
const INK_WAIT_MS = 300;
/** 换歌后先让声音和画面站稳，再去准备下一首的唱片 */
const NEXT_DISC_MS = 4000;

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
    if (!isSwitch || !canAnimateScreen()) {
      setShownSong(song);
      applyLate();
    } else {
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), INK_WAIT_MS);
      });
      // 唱片也刻好再换；它没赶上就只等颜色
      const both = Promise.all([palette, warmStageDisc(song)]).then(([ready]) => ready);
      const late = timeout.then(() => Promise.race([palette, Promise.resolve(null)]));
      void Promise.race([both, late]).then((ready) => {
        if (cancelled) return;
        const update = () => {
          setShownSong(song);
          if (ready) applyInkPalette(ready);
        };
        if (canAnimateScreen()) changeScreen("wipe", update);
        else update();
        if (!ready) applyLate();
      });
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [song, isDynamicTheme]);

  const nextSong = useQueueStore((state) => state.queue[state.currentIndex + 1]);
  useEffect(() => {
    if (!song || !nextSong) return;
    const timer = setTimeout(async () => {
      await listenForDisc(nextSong.id);
      await warmStageDisc(nextSong);
    }, NEXT_DISC_MS);
    return () => clearTimeout(timer);
  }, [song, nextSong]);

  useEffect(() => releaseShownSong, []);
}
