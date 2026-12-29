import type { BilingualLyricLine } from "@/hooks/useBilingualLyricParser";
import { createSignal } from "@/lib/state/signal";

/** 海报上最多放几句，和海报面板里「最多几行」的上限一致 */
export const POSTER_LINES_MAX = 10;

/** 从全屏歌词带去海报面板的几句 */
export const posterLines = createSignal<{ songId: string; lines: string[] } | null>(null);

const inOrder = (lines: BilingualLyricLine[], picked: ReadonlySet<number>) =>
  lines.filter((_, index) => picked.has(index));

/** 复制的字：按歌里的先后，译文显示着就一起带上 */
export function textOfPicked(
  lines: BilingualLyricLine[],
  picked: ReadonlySet<number>,
  withTranslation: boolean
): string {
  return inOrder(lines, picked)
    .map((line) =>
      withTranslation && line.translation ? `${line.original}\n${line.translation}` : line.original
    )
    .join("\n");
}

/** 上海报的句子：只要原文，副歌重复的只留一句 */
export const linesForPoster = (lines: BilingualLyricLine[], picked: ReadonlySet<number>) => [
  ...new Set(inOrder(lines, picked).map((line) => line.original)),
];
