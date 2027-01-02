import type { CoverInk } from "@/lib/theme/coverInk";
import { extractCoverInk } from "@/utils/colorExtractor";
import { hueOf, type ShelfRecordItem } from "./shelfSections";

/** 读过的封面颜色，这次打开应用期间都记着；null 是读不出来 */
const inks = new Map<string, CoverInk | null>();

export async function readSpineInk(cover: string): Promise<CoverInk | null> {
  const known = inks.get(cover);
  if (known !== undefined) return known;
  const ink = await extractCoverInk(cover);
  inks.set(cover, ink);
  return ink;
}

export const isInkKnown = (cover: string): boolean => inks.has(cover);

/** 取颜色只看封面和名字，不必是架子上的那一整张 */
export type SpineInkSource = Pick<ShelfRecordItem, "covers" | "title">;

/** 书脊的颜色取自第一张封面；没有封面、还没读到或读不出来，就按名字算 */
export const spineInkOf = ({ covers: [cover], title }: SpineInkSource): CoverInk =>
  (cover && inks.get(cover)) || { vivid: 1, hue: hueOf(title) };
