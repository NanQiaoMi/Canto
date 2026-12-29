import { describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { pickPlayable } from "./pickPlayable";

const songs = Array.from({ length: 10 }, (_, i) => ({ id: String(i) }) as Song);
const songOf = (song: Song) => song;
const ids = (list: Song[]) => list.map(({ id }) => id);

describe("先试再推", () => {
  it("放不了的跳过，由后面的补上，先后不乱", async () => {
    const canPlay = async ({ id }: Song) => {
      await new Promise((resolve) => setTimeout(resolve, id === "0" ? 5 : 0));
      return id !== "1" && id !== "2";
    };
    const { found, failed } = await pickPlayable(songs, 3, { songOf, canPlay, concurrency: 1 });
    expect(ids(found)).toEqual(["0", "3", "4"]);
    expect(failed).toBe(2);
  });

  it("够数就不再试，出错算放不了", async () => {
    const canPlay = vi.fn(async ({ id }: Song) => {
      if (id === "0") throw new Error("断网");
      return true;
    });
    const { found, failed } = await pickPlayable(songs, 2, { songOf, canPlay, concurrency: 1 });
    expect(ids(found)).toEqual(["1", "2"]);
    expect(failed).toBe(1);
    expect(canPlay).toHaveBeenCalledTimes(3);
  });

  it("全都放不了时如实给空的", async () => {
    const result = await pickPlayable(songs, 3, { songOf, canPlay: async () => false });
    expect(result).toEqual({ found: [], failed: 10 });
  });

  it("取消后停下", async () => {
    const controller = new AbortController();
    const canPlay = vi.fn(async () => {
      controller.abort();
      return true;
    });
    await pickPlayable(songs, 5, { songOf, canPlay, concurrency: 1, signal: controller.signal });
    expect(canPlay).toHaveBeenCalledTimes(1);
  });
});
