import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPosterLook, savePosterLook } from "./posterLook";
import { START_POSTER_CONFIG } from "./posterWorkshop";

const KEY = "canto_poster_look";
const start = { config: START_POSTER_CONFIG, resolution: 2 };

describe("海报记住上次的样子", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("存了什么读回什么；没存过用默认的", () => {
    expect(readPosterLook()).toEqual(start);
    const look = {
      config: { ...START_POSTER_CONFIG, template: "disc" as const, lyricSize: 1.4 },
      resolution: 3,
    };
    savePosterLook(look);
    expect(readPosterLook()).toEqual(look);
  });

  it("认不出的那几项用默认的，别的照旧", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        config: { template: "gone", lyricSize: "big", aspectRatio: 0, lineSpacing: 2, extra: 1 },
        resolution: 9,
      })
    );
    expect(readPosterLook()).toEqual({
      config: { ...START_POSTER_CONFIG, lineSpacing: 2 },
      resolution: 2,
    });
    for (const broken of ["{", "null", "3", '{"config":null}']) {
      localStorage.setItem(KEY, broken);
      expect(readPosterLook()).toEqual(start);
    }
  });

  it("空间满了也不出错", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => savePosterLook(start)).not.toThrow();
  });
});
