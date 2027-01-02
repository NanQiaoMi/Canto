import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { songKey, swapSongs, undoSongs } from "./songSwaps";

const song = (id: string, source = "local"): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source,
});
const ids = (songs: Song[]) => songs.map(({ id }) => id).join("");
const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => song(id));

describe("换掉或拿掉几首歌", () => {
  it("原地换上，已经有的不放第二遍，拿掉的直接没了", () => {
    expect(ids(swapSongs([a, b, c], new Map([[songKey(b), d]])))).toBe("adc");
    expect(ids(swapSongs([a, b, c], new Map([[songKey(b), a]])))).toBe("ac");
    expect(ids(swapSongs([a, b, c], new Map([[songKey(b), null]])))).toBe("ac");
  });

  it("没有要动的就原样返回；编号一样、平台不同的不会认错", () => {
    const list = [a, b];
    expect(swapSongs(list, new Map([[songKey(song("a", "qq")), null]]))).toBe(list);
  });

  it("撤销回到原来的顺序，并留着这几秒里新加和新删的", () => {
    const before = [a, b, c];
    const after = [a, c];
    expect(undoSongs(before, after, after)).toBe(before);
    expect(ids(undoSongs(before, after, [a, c, d]))).toBe("abcd");
    expect(ids(undoSongs(before, after, [c]))).toBe("bc");
  });
});
