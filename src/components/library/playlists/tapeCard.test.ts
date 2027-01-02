import { describe, expect, it } from "vitest";
import { splitSides } from "@/lib/library/mixtape";
import type { Song } from "@/types/song";
import { cardFileName, layoutTapeCard, type CardMark, type TapeCard } from "./tapeCard";

/** 汉字一格，西文大半格 */
const measure = (text: string, size: number) =>
  Array.from(text).reduce((sum, char) => sum + size * (/[\u2e80-\uffff]/.test(char) ? 1 : 0.6), 0);
const songs = (count: number, patch: Partial<Song> = {}) =>
  Array.from(
    { length: count },
    (_, i) => ({ id: `${i}`, title: `第${i}首`, artist: "某人", duration: 240, ...patch }) as Song
  );
const lay = (list: Song[], patch: Partial<TapeCard> = {}) =>
  layoutTapeCard(
    {
      name: "夜路",
      note: "",
      sides: splitSides(list, 45),
      sideMinutes: 45,
      total: `${list.length} 首`,
      date: "2026-12-29",
      field: "rgb(217 119 87)",
      spot: "rgb(180 60 20)",
      ...patch,
    },
    measure
  );
const texts = (marks: CardMark[]) => marks.filter((mark) => mark.kind === "text");
const LONG = "很长很长的名字".repeat(30);

describe("layoutTapeCard", () => {
  it.each([
    ["一首歌", songs(1), {}],
    ["六十首", songs(60), { note: "写给下雨天" }],
    ["超长的名字和话", songs(9, { title: LONG, artist: LONG }), { name: LONG, note: LONG }],
    ["没有空格的西文", songs(5), { name: "A".repeat(200), note: "b".repeat(300) }],
    ["一首比一面还长", songs(3, { duration: 4000 }), {}],
    ["都不知道多长", songs(12, { duration: 0 }), {}],
  ])("%s：字都在纸里，也不互相压", (_, list, patch) => {
    const { width, height, marks } = lay(list, patch);
    const boxes = texts(marks).map(({ text, x, y, size, weight, isRight }) => {
      const long = measure(text, size);
      const left = isRight ? x - long : x;
      return {
        text,
        left,
        right: left + long,
        top: y - size * 0.8,
        bottom: y + size * 0.12,
        weight,
      };
    });
    for (const { left, right, top, bottom } of boxes) {
      expect(left).toBeGreaterThanOrEqual(99);
      expect(right).toBeLessThanOrEqual(width - 99);
      expect(top).toBeGreaterThan(0);
      expect(bottom).toBeLessThan(height);
    }
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const isApart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(isApart, `「${a.text}」压着「${b.text}」`).toBe(true);
      })
    );
  });

  it("每首都印上，写明哪几首没算时间", () => {
    const list = [...songs(20), ...songs(2, { title: "没长度", duration: 0 })];
    const printed = texts(lay(list).marks).map(({ text }) => text);
    expect(printed.filter((text) => /^第\d+首$/.test(text))).toHaveLength(20);
    expect(printed.filter((text) => text === "没算")).toHaveLength(2);
    expect(printed).toContain("2 首不知道多长，没算进去");
    expect(printed).toContain("2026 年 12 月 29 日排好，一面 45 分钟");
  });

  it("没写那句话就不留空", () => {
    expect(lay(songs(3)).height).toBeLessThan(lay(songs(3), { note: "晚安" }).height);
  });
});

it("文件名去掉 Windows 不认的字符", () => {
  expect(cardFileName("夜路/回家?")).toBe("夜路_回家_ 混音带.png");
});
