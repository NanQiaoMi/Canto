import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { arrangeByShape, fillLevels, moveItem } from "./mixShape";

const levels: Record<string, number | null> = { a: 0.9, b: 0.2, c: 0.8, d: 0.5, e: null, f: 0.3 };
const songs = Object.keys(levels).map((id) => ({ id }) as Song);
const order = (shape: "up" | "down" | "peak") =>
  arrangeByShape(songs, shape, ({ id }) => levels[id])
    .map(({ id }) => id)
    .join("");

describe("一组歌的起伏", () => {
  it("第一首不动，不知道的放最后", () => {
    expect(order("up")).toBe("abfdce");
    expect(order("down")).toBe("acdfbe");
    expect(order("peak")).toBe("abdcfe");
  });

  it("挪动一首", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, -3)).toEqual(["c", "a", "b"]);
  });

  it("不知道的在前后两首之间，全不知道就是平的", () => {
    const at = (level: number | null) =>
      ({ level, kind: level === null ? "none" : "known" }) as const;
    expect(fillLevels([at(null), at(0.2), at(null), at(0.8)])).toEqual([0.2, 0.2, 0.5, 0.8]);
    expect(fillLevels([at(null), at(null)])).toEqual([0.5, 0.5]);
  });
});
