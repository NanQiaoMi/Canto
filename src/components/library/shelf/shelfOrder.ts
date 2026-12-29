import { useEffect, useMemo, useState } from "react";
import { spineLook, type ShelfRecordItem, type ShelfSection } from "./shelfSections";
import { isInkKnown, readSpineInk, spineInkOf } from "./spineInk";

export type ShelfOrder = "own" | "color" | "size" | "name";
export const SHELF_ORDERS: readonly (readonly [ShelfOrder, string])[] = [
  ["own", "原来的"],
  ["color", "按颜色"],
  ["size", "按厚薄"],
  ["name", "按名字"],
];

const KEY = "canto-shelf-order-v1";

export function readShelfOrder(): ShelfOrder {
  try {
    const saved = localStorage.getItem(KEY);
    return SHELF_ORDERS.find(([order]) => order === saved)?.[0] ?? "own";
  } catch {
    return "own";
  }
}
export function saveShelfOrder(order: ShelfOrder): void {
  try {
    localStorage.setItem(KEY, order);
  } catch {
    // 存不进去就只在这次生效
  }
}

/** 彩色的在前按色相排，白的、黑的放在后面 */
const LOOK_RANK = { field: 0, spot: 0, sheet: 1, ink: 2 };
const byName = new Intl.Collator("zh-Hans-CN", { numeric: true });

export function sortShelf(groups: ShelfSection[][], order: ShelfOrder): ShelfSection[][] {
  if (order === "own") return groups;
  const sort = (items: ShelfRecordItem[]) => {
    if (order === "size") return [...items].sort((a, b) => b.count - a.count);
    if (order === "name") return [...items].sort((a, b) => byName.compare(a.title, b.title));
    return items
      .map((item) => {
        const { vivid, hue } = spineInkOf(item);
        const look = spineLook(item.title);
        // 黑白封面的书脊用陶土橙，和橙色的放一起
        return { item, rank: LOOK_RANK[look], hue: vivid < 0.004 ? 40 : hue };
      })
      .sort((a, b) => a.rank - b.rank || a.hue - b.hue)
      .map(({ item }) => item);
  };
  return groups.map((group) =>
    group.map((section) => ({ ...section, items: sort(section.items) }))
  );
}

/** 一次读几张封面的颜色 */
const AT_ONCE = 6;

/** 按颜色排之前，先把每张封面的颜色读全。返回还差几张，0 就是可以排了 */
export function useMissingInks(items: ShelfRecordItem[], isNeeded: boolean): number {
  const [finished, setFinished] = useState<string[] | null>(null);
  const [done, setDone] = useState(0);
  const missing = useMemo(
    () =>
      isNeeded
        ? [...new Set(items.flatMap(({ covers }) => covers.slice(0, 1)))].filter(
            (cover) => !isInkKnown(cover)
          )
        : [],
    [items, isNeeded]
  );
  useEffect(() => {
    if (missing.length === 0) return;
    let isAlive = true;
    let next = 0;
    let read = 0;
    const work = async () => {
      while (isAlive && next < missing.length) {
        await readSpineInk(missing[next++]);
        read += 1;
        if (isAlive && read % 10 === 0) setDone(read);
      }
    };
    void Promise.all(Array.from({ length: AT_ONCE }, work)).then(() => {
      if (!isAlive) return;
      setFinished(missing);
      setDone(0);
    });
    return () => {
      isAlive = false;
      setDone(0);
    };
  }, [missing]);
  return finished === missing ? 0 : missing.length - Math.min(done, missing.length);
}
