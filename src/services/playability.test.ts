import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const mocks = vi.hoisted(() => ({ resolve: vi.fn(), probe: vi.fn(), length: vi.fn() }));
vi.mock("./MultiSourceResolver", () => ({
  multiSourceResolver: { resolvePlayableAudio: mocks.resolve },
}));
vi.mock("@/lib/audio/probeAudio", () => ({ probeAudio: mocks.probe }));

vi.mock("@/lib/audio/readDuration", () => ({ readDuration: mocks.length }));

import { canPlay, forgetPlayability, isSameLength } from "./playability";

const online: Song = { id: "1", title: "歌", artist: "人", duration: 200, source: "netease" };

beforeEach(() => {
  forgetPlayability();
  mocks.resolve.mockReset().mockResolvedValue({ url: "https://a/b.mp3" });
  mocks.probe.mockReset().mockResolvedValue(null);
  mocks.length.mockReset().mockResolvedValue(201);
});

describe("试一首歌能不能放", () => {
  it("本地歌不用试", async () => {
    expect(await canPlay({ ...online, source: "local" })).toBe(true);
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it("有链接但只是片段，算放不了；结果记住不重复试", async () => {
    mocks.probe.mockResolvedValue("给的只是一小段");
    expect(await canPlay(online)).toBe(false);
    expect(await canPlay(online)).toBe(false);
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
  });

  it("时长对不上的是别的版本，不算", async () => {
    mocks.length.mockResolvedValue(122);
    expect(await canPlay({ ...online, duration: 225 })).toBe(false);
    expect(isSameLength(204, 190)).toBe(true);
    expect(isSameLength(231, 382)).toBe(false);
    expect(isSameLength(231, 0)).toBe(true);
    expect(isSameLength(0, 0)).toBe(false);
  });

  it("半路取消的不记成放不了", async () => {
    const controller = new AbortController();
    mocks.resolve.mockImplementationOnce(async () => {
      controller.abort();
      return null;
    });
    expect(await canPlay(online, controller.signal)).toBe(false);
    expect(await canPlay(online)).toBe(true);
  });
});
