import { describe, expect, it } from "vitest";
import { albumBeside } from "./albumName";

describe("写在歌名旁边的专辑名", () => {
  it("和歌名一样时不再写一遍，大小写和空格不算差别", () => {
    expect(albumBeside({ title: "UNICUBE!", album: "UNICUBE!" })).toBe("");
    expect(albumBeside({ title: "Reality", album: " reality " })).toBe("");
  });
  it("不一样就照写，没有专辑就是空的", () => {
    expect(albumBeside({ title: "稻香", album: "魔杰座" })).toBe("魔杰座");
    expect(albumBeside({ title: "稻香", album: "稻香（现场版）" })).toBe("稻香（现场版）");
    expect(albumBeside({ title: "稻香" })).toBe("");
  });
});
