import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { specificReasons, type ReasonFacts } from "./specificReason";

const DAY = 86_400_000;
const now = 1_000 * DAY;
const song = (over: Partial<Song> = {}): Song => ({
  id: "s",
  title: "江南",
  artist: "林俊杰",
  duration: 200,
  source: "local",
  ...over,
});
const facts = (over: Partial<ReasonFacts> = {}): ReasonFacts => ({
  records: {},
  artistPlays: new Map(),
  heardIds: new Set(),
  favoriteIds: new Set(),
  now,
  ...over,
});
const played = (playCount: number, daysAgo: number) => ({
  records: { s: { playCount, lastPlayedAt: now - daysAgo * DAY } },
});

describe("推荐理由", () => {
  it("说得出放过几次、多久没听", () => {
    expect(specificReasons(song(), facts(played(8, 95)))).toEqual(["你放过 8 次，3 个月没听了"]);
    expect(specificReasons(song(), facts(played(1, 40)))).toEqual(["40 天没听了"]);
    expect(specificReasons(song(), facts(played(5, 2)))).toEqual(["你放过 5 次"]);
  });

  it("榜单排在歌手前面，合唱取放得最多的那位", () => {
    expect(
      specificReasons(
        song({ artist: "蔡卓妍/林俊杰" }),
        facts({ artistPlays: new Map([["林俊杰", 12]]) }),
        "网易云热歌榜第 4 名"
      )
    ).toEqual(["网易云热歌榜第 4 名", "你放过 12 次林俊杰的歌"]);
  });

  it("外文名前后空一格，多位歌手用顿号隔开", () => {
    const plays = new Map([["Daft Punk;Julian", 5]]);
    expect(
      specificReasons(song({ artist: "Daft Punk;Julian" }), facts({ artistPlays: plays }))
    ).toEqual(["你放过 5 次 Daft Punk、Julian 的歌"]);
  });

  it("没放过的说加进来多久；名单里有就不能说没放过", () => {
    const added = song({ addedAt: now - 70 * DAY });
    expect(specificReasons(added, facts())).toEqual(["加进曲库 2 个月，还没放过"]);
    expect(specificReasons(added, facts({ heardIds: new Set(["s"]) }))).toEqual([]);
  });

  it("查不到就不给理由", () => {
    expect(specificReasons(song(), facts())).toEqual([]);
    expect(specificReasons(song(), facts(played(1, 3)))).toEqual([]);
  });
});
