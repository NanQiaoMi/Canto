import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readShelfOrder, saveShelfOrder, sortShelf, useMissingInks } from "./shelfOrder";
import { spineLook, type ShelfRecordItem } from "./shelfSections";
import { readSpineInk } from "./spineInk";

const HUES: Record<string, number> = { red: 20, green: 140, blue: 260 };
vi.mock("@/utils/colorExtractor", () => ({
  extractCoverInk: async (cover: string) => (cover in HUES ? { vivid: 1, hue: HUES[cover] } : null),
}));

const item = (title: string, count = 1, cover?: string): ShelfRecordItem => ({
  id: title,
  type: "playlist",
  title,
  subtitle: "",
  covers: cover ? [cover] : [],
  songs: [],
  count,
  from: "",
});
const titles = (items: ShelfRecordItem[], order: Parameters<typeof sortShelf>[1]) =>
  sortShelf([[{ name: "段", items }]], order)[0][0].items.map(({ title }) => title);
/** 找出样子是 look 的名字 */
const named = (look: string, count: number) =>
  Array.from({ length: 200 }, (_, i) => `名${i}`)
    .filter((title) => spineLook(title) === look)
    .slice(0, count);

afterEach(() => localStorage.clear());

describe("唱片架的排法", () => {
  it("按厚薄、按名字，都不动原来的数组", () => {
    const items = [item("乙 10", 3), item("甲", 50), item("乙 2", 9)];
    expect(titles(items, "size")).toEqual(["甲", "乙 2", "乙 10"]);
    expect(titles(items, "name")).toEqual(["甲", "乙 2", "乙 10"]);
    expect(titles(items, "own")).toEqual(["乙 10", "甲", "乙 2"]);
  });

  it("按颜色：彩色按色相接起来，白的、黑的放在后面", async () => {
    await Promise.all(Object.keys(HUES).map(readSpineInk));
    const [a, b, c] = named("field", 3);
    const [white] = named("sheet", 1);
    const [black] = named("ink", 1);
    const items = [
      item(black, 1, "red"),
      item(a, 1, "blue"),
      item(white, 1, "red"),
      item(b, 1, "red"),
      item(c, 1, "green"),
    ];
    expect(titles(items, "color")).toEqual([b, c, a, white, black]);
  });

  it("记住选的排法；存的值不认识就用原来的", () => {
    expect(readShelfOrder()).toBe("own");
    saveShelfOrder("color");
    expect(readShelfOrder()).toBe("color");
    localStorage.setItem("canto-shelf-order-v1", "乱写的");
    expect(readShelfOrder()).toBe("own");
  });

  it("封面颜色没读全时报还差几张，读不出来的也算读过", async () => {
    const seen: number[] = [];
    const items = [item("一", 1, "新的1"), item("二", 1, "新的2"), item("三", 1, "新的2")];
    const Probe = ({ isNeeded }: { isNeeded: boolean }) => {
      seen.push(useMissingInks(items, isNeeded));
      return null;
    };
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Probe, { isNeeded: false })));
    expect(seen.at(-1)).toBe(0);
    await act(async () => root.render(createElement(Probe, { isNeeded: true })));
    expect(seen).toContain(2);
    expect(seen.at(-1)).toBe(0);
    act(() => root.unmount());
  });
});
