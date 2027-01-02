import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { songsData } from "@/data/songsData";
import { currentCover } from "./demoCovers";

describe("示例歌的封面", () => {
  it("每首都是自己画的一张，文件真的在", () => {
    const covers = songsData.map(({ cover }) => cover!);
    expect(new Set(covers).size).toBe(songsData.length);
    for (const cover of covers) {
      expect(cover).toMatch(/^\/demo-covers\//);
      expect(existsSync(`public${cover}`)).toBe(true);
    }
  });

  it("以前存下的外网地址换成现在这张，别的封面不动", () => {
    const old = "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=600&h=600&fit=crop";
    expect(currentCover(old)).toBe("/demo-covers/daoxiang.svg");
    for (const cover of ["data:image/png;base64,x", "/default-cover.svg", "https://x.cn/a.jpg"]) {
      expect(currentCover(cover)).toBe(cover);
    }
  });
});
