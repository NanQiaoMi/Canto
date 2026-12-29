import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { findReplacement, isSameSong } from "./songReplacements";

const mocks = vi.hoisted(() => ({ search: vi.fn(), canPlay: vi.fn() }));
vi.mock("./MultiSourceResolver", () => ({
  multiSourceResolver: { searchOnlineMusicSegmented: mocks.search },
}));
vi.mock("./playability", async (importOriginal) => ({
  isSameLength: (await importOriginal<typeof import("./playability")>()).isSameLength,
  canPlay: mocks.canPlay,
}));

const song = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: "失控",
  artist: "甲;乙",
  duration: 200,
  source: "netease",
  ...more,
});
const { signal } = new AbortController();

beforeEach(() => vi.clearAllMocks());

describe("给放不了的歌找别的来源", () => {
  it("歌名一样、有一位歌手对得上、长度差不多才算同一首", () => {
    expect(isSameSong(song("a"), song("b", { artist: "乙" }))).toBe(true);
    expect(isSameSong(song("a"), song("b", { artist: "丙" }))).toBe(false);
    expect(isSameSong(song("a"), song("b", { title: "失控（现场）" }))).toBe(false);
    expect(isSameSong(song("a"), song("b", { duration: 320 }))).toBe(false);
  });

  it("曲库里有文件就用文件，不去网上搜", async () => {
    const mine = song("mine", { source: "local" });
    expect(await findReplacement(song("a"), [mine], signal)).toBe(mine);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it("网上找到的要真的能放才算，自己不算", async () => {
    const dead = song("dead", { source: "kugou" });
    const good = song("good", { source: "kuwo", duration: 0 });
    mocks.search.mockResolvedValue({ all: [song("a"), dead, good] });
    mocks.canPlay.mockImplementation(async ({ id }: Song) => id === "good");
    expect(await findReplacement(song("a"), [], signal)).toEqual({ ...good, duration: 200 });
    mocks.canPlay.mockResolvedValue(false);
    expect(await findReplacement(song("a"), [], signal)).toBeNull();
  });
});
