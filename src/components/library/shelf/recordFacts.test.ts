import { describe, expect, it } from "vitest";
import type { ListeningHistoryMap } from "@/lib/stats/listeningHistory";
import type { Song } from "@/types/song";
import { backFacts, LABEL_RADIUS, recordProgress, ringAt, ringsOf } from "./recordFacts";

const song = (id: string, duration: number, artist = "甲"): Song => ({
  id,
  title: `歌${id}`,
  artist,
  duration,
  source: "local",
});
const width = ({ outer, inner }: { outer: number; inner: number }) => outer - inner;

describe("唱片按歌分圈", () => {
  it("从外往里一首接一首，圈宽和歌长成比例，排满到片心", () => {
    const rings = ringsOf([song("1", 100), song("2", 300), song("3", 200)]);
    expect(width(rings[1]) / width(rings[0])).toBeCloseTo(3);
    expect(rings[1].outer).toBe(rings[0].inner);
    expect(rings[2].inner).toBeCloseTo(LABEL_RADIUS);
    expect(ringAt(rings, 49)).toBe(0);
    expect(ringAt(rings, LABEL_RADIUS + 1)).toBe(2);
    expect(ringAt(rings, 5)).toBe(-1);
    expect(ringAt(rings, 60)).toBe(-1);
  });

  it("只有一首或超过 24 首不分圈；不知道多长的按平均算", () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => song(`${i}`, 200));
    expect(ringsOf(many(1))).toEqual([]);
    expect(ringsOf(many(24))).toHaveLength(24);
    expect(ringsOf(many(25))).toEqual([]);
    const rings = ringsOf([song("1", 100), song("2", 0), song("3", 300)]);
    expect(width(rings[1])).toBeCloseTo((width(rings[0]) + width(rings[2])) / 2);
  });

  it("整张进度：前面几首加上这首放到的地方", () => {
    const songs = [song("1", 100), song("2", 300)];
    expect(recordProgress(songs, "2", 100)).toBeCloseTo(0.5);
    expect(recordProgress(songs, "2", 999)).toBe(1);
    expect(recordProgress(songs, "没有", 10)).toBe(0);
  });
});

describe("封套背面", () => {
  const history = {
    "1": { playCount: 3, song: { title: "歌1" } },
    "2": { playCount: 5, song: { title: "歌2" } },
  } as unknown as ListeningHistoryMap;

  it("写总时长、几位歌手、放过几次和最常放的一首", () => {
    const songs = [song("1", 200), song("2", 400, "甲/乙"), song("3", 0, "未知歌手")];
    expect(backFacts(songs, history)).toEqual([
      { big: "10 分钟", small: "从头放到尾，1 首不知道多长，没算" },
      { big: "2 位", small: "歌手" },
      { big: "8 次", small: "记录里放过，最常放《歌2》" },
    ]);
  });

  it("没有播放记录就不提；什么都不知道就是空的", () => {
    expect(backFacts([song("8", 60), song("9", 60)], history).map(({ small }) => small)).toEqual([
      "从头放到尾",
      "歌手",
    ]);
    expect(backFacts([], history)).toEqual([]);
  });

  it("单曲写时长、专辑和放过几次", () => {
    expect(backFacts([{ ...song("1", 245), album: "叶惠美" }], history)).toEqual([
      { big: "4:05", small: "这首歌多长" },
      { big: "叶惠美", small: "专辑" },
      { big: "3 次", small: "记录里放过" },
    ]);
  });
});
