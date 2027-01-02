import { describe, expect, it } from "vitest";
import { songsData } from "@/data/songsData";
import type { Song } from "@/types/song";
import { arrangeDaily, mergeCandidates, sampleEvenly, type CandidateKind } from "./candidates";

const song = (id: string, artist = `歌手${id}`, title = `歌曲${id}`): Song => ({
  id,
  title,
  artist,
  duration: 200,
  source: "local",
});
const item = (kind: CandidateKind, value: Song) => ({ song: value, kind, reason: kind });

describe("合并候选歌", () => {
  it("示例歌不参加，没写来源的旧记录也认得出来", () => {
    const { source: _source, ...old } = songsData[0];
    const merged = mergeCandidates([
      [item("library", songsData[0]), item("history", old as Song), item("chart", song("1"))],
    ]);
    expect(merged.map(({ song: { id } }) => id)).toEqual(["1"]);
  });

  it("同一首歌留排在前面的来源；不感兴趣的歌和歌手不出现", () => {
    const merged = mergeCandidates(
      [
        [item("account", song("a", "甲", "同名"))],
        [
          item("chart", song("b", "甲", "同名")),
          item("chart", song("c", "乙")),
          item("chart", song("d")),
        ],
      ],
      { artists: new Set(["乙"]), songIds: new Set(["d"]) }
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].kind).toBe("account");
  });
});

describe("排每日推荐", () => {
  const pool = [
    ...Array.from({ length: 10 }, (_, i) => item("library", song(`旧${i}`))),
    ...Array.from({ length: 10 }, (_, i) => item("chart", song(`新${i}`))),
  ];

  it("熟悉的和新鲜的交替", () => {
    const kinds = arrangeDaily(pool, () => 50, "x").map(({ kind }) => kind);
    expect(kinds.slice(0, 4)).toEqual(["library", "chart", "library", "chart"]);
  });

  it("同一天顺序不变，换一批就变", () => {
    const ids = (seed: string) => arrangeDaily(pool, () => 50, seed).map(({ song: { id } }) => id);
    expect(ids("今天:1")).toEqual(ids("今天:1"));
    expect(ids("今天:1")).not.toEqual(ids("今天:2"));
  });

  it("同一位歌手先只出一首", () => {
    const same = ["1", "2", "3"].map((id) => item("chart", song(id, "甲")));
    const arranged = arrangeDaily([...same, item("chart", song("4", "乙"))], () => 50, "x");
    expect(new Set(arranged.slice(0, 2).map(({ song: { artist } }) => artist)).size).toBe(2);
  });
});

it("长歌单均匀取", () => {
  expect(sampleEvenly([0, 1, 2, 3, 4, 5], 3)).toEqual([0, 2, 4]);
  expect(sampleEvenly([1], 3)).toEqual([1]);
});
