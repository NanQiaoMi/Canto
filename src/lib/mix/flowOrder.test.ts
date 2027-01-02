import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { feelGap, orderByFlow, type SongFeel } from "./flowOrder";

const song = (id: string, artist = id) => ({ id, artist, title: id }) as Song;
const ids = (list: Song[]) => list.map(({ id }) => id).join("");

describe("一首接一首", () => {
  it("按速度相近接下去", () => {
    const bpm: Record<string, SongFeel> = {
      a: { bpm: 80 },
      b: { bpm: 120 },
      c: { bpm: 88 },
      d: { bpm: 104 },
    };
    expect(
      ids(
        orderByFlow(
          ["a", "b", "c", "d"].map((id) => song(id)),
          ({ id }) => bpm[id]
        )
      )
    ).toBe("acdb");
  });

  it("倍速算合拍", () => {
    expect(feelGap({ bpm: 70 }, { bpm: 140 })).toBeLessThan(feelGap({ bpm: 70 }, { bpm: 100 }));
  });

  it("没有数据时保持原来的先后，只把同一位歌手隔开", () => {
    const list = [song("a", "甲"), song("b", "甲"), song("c", "乙"), song("d", "丙")];
    expect(ids(orderByFlow(list, () => ({})))).toBe("acbd");
  });
});
