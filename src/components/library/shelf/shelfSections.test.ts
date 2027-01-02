import { describe, expect, it } from "vitest";
import type { Playlist, Song } from "@/types/song";
import {
  turnFacesOut,
  buildShelfGroups,
  isLeaning,
  matchesRecord,
  packShelves,
  spineLook,
  spineOffsets,
  spineWidth,
} from "./shelfSections";

const song = (id: string, title = `歌${id}`): Song => ({
  id,
  title,
  artist: "人",
  duration: 200,
  source: "local",
});
const songs = (count: number) => Array.from({ length: count }, (_, i) => song(String(i)));
const none = {
  songs: [],
  offlineSongs: [],
  favorites: [],
  recent: [],
  groups: [],
  cloudPlaylists: [],
  customPlaylists: [] as Playlist[],
};

describe("唱片架分段", () => {
  it("自己的和平台的各起一层；导入过的平台歌单只出现一次", () => {
    const groups = buildShelfGroups("playlists", {
      ...none,
      songs: [song("1")],
      customPlaylists: [
        { id: "a", title: "自己建的", songs: songs(2) },
        {
          id: "b",
          title: "导进来的",
          songs: songs(2),
          origin: { platform: "netease", id: "9", via: "account" },
        },
      ],
      cloudPlaylists: [
        { id: 9, name: "导进来的", source: "netease", trackCount: 2 },
        { id: 10, name: "还在云端", source: "netease", trackCount: 88 },
        { id: 9, name: "QQ 的 9 号", source: "qq", trackCount: 5 },
      ],
    });
    expect(
      groups.map((group) => group.map(({ name, items }) => [name, items.map((i) => i.title)]))
    ).toEqual([
      [["我自己的", ["全部歌曲", "自己建的"]]],
      [
        ["网易云", ["导进来的", "还在云端"]],
        ["QQ 音乐", ["QQ 的 9 号"]],
      ],
    ]);
    expect(groups[1][0].items[1].count).toBe(88);
  });

  it("没有内容就是空的，不拿别的充数", () => {
    expect(buildShelfGroups("playlists", none)).toEqual([]);
    expect(buildShelfGroups("favorites", { ...none, songs: songs(3) })).toEqual([]);
  });

  it("一层放不下就接到下一层，一张不少，只有最后一张斜靠", () => {
    const groups = buildShelfGroups("tracks", { ...none, songs: songs(100) });
    const rows = packShelves(groups, 1000);
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) {
      expect(row.reduce((sum, piece) => sum + piece.width, 0)).toBeLessThanOrEqual(1000);
    }
    expect(rows.flat().flatMap(({ items }) => items)).toHaveLength(100);
    expect(rows[1][0].start).toBe(rows[0][0].items.length);
    const leaning = rows
      .flat()
      .flatMap((piece) => piece.items.filter((_, i) => isLeaning(piece, i)));
    expect(leaning.map(({ title }) => title)).toEqual(["歌99"]);
  });

  it("歌越多书脊越厚，样子只看名字", () => {
    const [[{ items }]] = buildShelfGroups("playlists", {
      ...none,
      customPlaylists: [
        { id: "a", title: "薄", songs: songs(5) },
        { id: "b", title: "厚", songs: songs(200) },
      ],
    });
    expect(spineWidth(items[1])).toBeGreaterThan(spineWidth(items[0]));
    expect(spineLook("夜里开车")).toBe(spineLook("夜里开车"));
  });

  it("搜歌单里的歌也找得到这一张", () => {
    const [[{ items }]] = buildShelfGroups("playlists", {
      ...none,
      customPlaylists: [{ id: "a", title: "下雨天", songs: [song("1", "晴天")] }],
    });
    expect(matchesRecord(items[0], "晴天")).toBe(true);
    expect(matchesRecord(items[0], "下雨")).toBe(true);
    expect(matchesRecord(items[0], "没有的")).toBe(false);
  });

  it("曲库里有两首以上的歌手各一张，合唱的每位都算，不认识的不算", () => {
    const by = (id: string, artist: string) => ({ ...song(id), artist });
    const groups = buildShelfGroups("playlists", {
      ...none,
      songs: [
        by("1", "陈绮贞"),
        by("2", "周杰伦"),
        by("3", "周杰伦/温岚"),
        by("4", "周杰伦、陈绮贞"),
        by("5", "未知歌手"),
        by("6", "未知歌手"),
        by("7", "Tyler, The Creator"),
        by("8", "tyler, the creator"),
      ],
    });
    const [section] = groups.at(-1)!;
    expect(section.name).toBe("按歌手");
    expect(section.items.map(({ title, count }) => [title, count])).toEqual([
      ["周杰伦", 3],
      ["陈绮贞", 2],
      ["Tyler, The Creator", 2],
    ]);
  });

  it("一层里的书脊一条接一条露出同一幅画", () => {
    const [row] = packShelves(buildShelfGroups("tracks", { ...none, songs: songs(3) }), 1000);
    const { at, width } = spineOffsets(row);
    expect([...at.values()]).toEqual([0, 37, 74]);
    expect(width).toBe(108);
  });

  it("有空就把末尾几张封面朝外，至少留六条书脊，不超出这一层", () => {
    const row = (count: number) =>
      packShelves(buildShelfGroups("tracks", { ...none, songs: songs(count) }), 1200)[0];
    const [few] = turnFacesOut(row(3), 1200, 240);
    expect(few.faces?.size).toBe(3);
    const [some] = turnFacesOut(row(8), 1200, 240);
    expect([...(some.faces ?? [])]).toEqual([some.items[7].id, some.items[6].id]);
    expect(some.width).toBeLessThanOrEqual(1200);
    expect(some.items.some((_, i) => isLeaning(some, i))).toBe(false);
    expect(spineOffsets([some]).at.has(some.items[7].id)).toBe(false);
    // 快满的一层照旧全是书脊
    const full = row(30);
    expect(turnFacesOut(full, 1200, 240)).toBe(full);
  });
});
