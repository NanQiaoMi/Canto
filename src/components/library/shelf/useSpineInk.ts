import { useEffect, useState } from "react";
import { inkPalette } from "@/lib/theme/coverInk";
import type { ShelfRecordItem } from "./shelfSections";
import { isInkKnown, readSpineInk, spineInkOf } from "./spineInk";

/** 这一张的颜色，写成 CSS 变量；第一次见到的封面等停下来再读 */
export function useSpineInk(item: ShelfRecordItem): Record<`--${string}`, string> {
  const [cover] = item.covers;
  const [, setReadCover] = useState<string | null>(null);
  useEffect(() => {
    if (!cover || isInkKnown(cover)) return;
    let isAlive = true;
    // 飞快滑过去的不取
    const timer = setTimeout(() => {
      void readSpineInk(cover).then(() => {
        if (isAlive) setReadCover(cover);
      });
    }, 120);
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [cover]);
  const { field, spotDay, spotNight } = inkPalette(spineInkOf(item));
  return {
    "--cover-field": field.join(" "),
    "--cover-day": spotDay.join(" "),
    "--cover-night": spotNight.join(" "),
  };
}
