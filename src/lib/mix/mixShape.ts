import type { Song } from "@/types/song";

/** 一首歌有多带劲。known 是量过节奏或标过情绪，guess 是按曲风和歌词估的，none 是不知道 */
export interface SongLevel {
  kind: "known" | "guess" | "none";
  /** 0 最安静，1 最有劲；不知道时是 null */
  level: number | null;
}

export type MixShape = "smooth" | "up" | "down" | "peak";
export const MIX_SHAPES = [
  ["smooth", "接得顺"],
  ["up", "越来越有劲"],
  ["down", "越来越安静"],
  ["peak", "中间最有劲"],
] as const satisfies readonly (readonly [MixShape, string])[];

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return [...list];
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}

/** 第一首是用户选的，留在最前面；不知道多带劲的接在最后，不假装知道 */
export function arrangeByShape(
  songs: readonly Song[],
  shape: Exclude<MixShape, "smooth">,
  levelOf: (song: Song) => number | null
): Song[] {
  const [first, ...rest] = songs;
  if (!first) return [];
  const unknown = rest.filter((song) => levelOf(song) === null);
  const known = rest
    .filter((song) => levelOf(song) !== null)
    .sort((a, b) => levelOf(a)! - levelOf(b)!);
  if (shape === "down") known.reverse();
  // 从安静到有劲轮流放到两边，最有劲的落在中间
  const middle = known.filter((_, i) => i % 2 === 0);
  const back = known.filter((_, i) => i % 2 === 1).reverse();
  return [first, ...(shape === "peak" ? [...middle, ...back] : known), ...unknown];
}

/** 不知道的那几首，按前后两首连过去，只为了有地方放；全都不知道就停在正中 */
export function fillLevels(levels: readonly SongLevel[]): number[] {
  const known = levels.flatMap(({ level }, index) => (level === null ? [] : [{ level, index }]));
  if (known.length === 0) return levels.map(() => 0.5);
  return levels.map(({ level }, index) => {
    if (level !== null) return level;
    const before = known.findLast((item) => item.index < index);
    const after = known.find((item) => item.index > index);
    if (!before || !after) return (before ?? after)!.level;
    const part = (index - before.index) / (after.index - before.index);
    return before.level + (after.level - before.level) * part;
  });
}
