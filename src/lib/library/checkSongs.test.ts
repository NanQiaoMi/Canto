import { describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { checkSongs, collectSongs } from "./checkSongs";

const song = (id: string): Song => ({ id, title: id, artist: "甲", duration: 1, source: "qq" });

describe("逐首试能不能放", () => {
  it("同一首只试一遍，并记着在哪几处用到", () => {
    const found = collectSongs(
      [song("a")],
      [{ id: "p", title: "晚上", songs: [song("a"), song("b")] }],
      [song("b")]
    );
    expect(found.map(({ song: { id }, places }) => [id, places])).toEqual([
      ["a", ["曲库", "歌单「晚上」"]],
      ["b", ["歌单「晚上」", "喜欢的歌"]],
    ]);
  });

  it("同时最多三首，放不了的报出来，试的时候出错也算放不了", async () => {
    let running = 0;
    let most = 0;
    const bad: number[] = [];
    const onDone = vi.fn();
    await checkSongs([1, 2, 3, 4, 5, 6, 7], {
      isOk: async (item) => {
        most = Math.max(most, ++running);
        await Promise.resolve();
        running -= 1;
        if (item === 5) throw new Error("断了");
        return item !== 2;
      },
      onBad: (item) => void bad.push(item),
      onDone,
      signal: new AbortController().signal,
    });
    expect(most).toBe(3);
    expect(bad.sort()).toEqual([2, 5]);
    expect(onDone).toHaveBeenLastCalledWith(7);
  });

  it("停下时正在试的那几首不算放不了", async () => {
    const stop = new AbortController();
    const onBad = vi.fn();
    await checkSongs([1, 2, 3, 4], {
      isOk: async () => {
        stop.abort();
        return false;
      },
      onBad,
      onDone: vi.fn(),
      signal: stop.signal,
    });
    expect(onBad).not.toHaveBeenCalled();
  });
});
