import { describe, expect, it } from "vitest";
import type { PlaylistGroup } from "@/store/playlistGroupStore";
import type { Song } from "@/types/song";
import {
  buildPlaylistItems,
  filterShelfItems,
  getBrowseSongs,
  getShelfEmptyText,
  pickShelfCovers,
  type ShelfSources,
} from "./shelf3dItems";

const song = (id: string, cover = `/c/${id}.jpg`): Song => ({
  id,
  title: `歌${id}`,
  artist: "歌手",
  album: "专辑",
  cover,
  duration: 60,
  source: "local",
  audioUrl: "",
});

const group = (id: string, songs: Song[], name = id): PlaylistGroup => ({
  id,
  type: id === "daily" ? "daily" : id === "favorites" ? "favorites" : "custom",
  name,
  cover: "https://images.unsplash.com/photo-1",
  songs,
  createdAt: 0,
  updatedAt: 0,
});

const sources = (over: Partial<ShelfSources> = {}): ShelfSources => ({
  songs: [song("1"), song("2")],
  offlineSongs: [],
  favorites: [],
  recent: [],
  groups: [group("favorites", []), group("daily", [])],
  cloudPlaylists: [],
  customPlaylists: [],
  ...over,
});

describe("shelf3dItems", () => {
  it("never fills an empty category with library songs", () => {
    for (const type of ["favorites", "recent", "offline", "daily"] as const) {
      expect(getBrowseSongs(type, sources())).toEqual([]);
    }
    expect(buildPlaylistItems(sources()).map((item) => item.title)).toEqual(["全部歌曲"]);
    expect(getShelfEmptyText("favorites", "")).toBe("还没有收藏的歌曲");
    expect(getShelfEmptyText("favorites", " zz ")).toBe("没有找到“zz”");
  });

  it("merges the built-in favourites group into one playlist without losing songs", () => {
    const items = buildPlaylistItems(
      sources({
        favorites: [song("1")],
        groups: [group("favorites", [song("1"), song("9")]), group("mix", [song("2")], "夜跑")],
      })
    );
    expect(items.map((item) => item.title)).toEqual(["全部歌曲", "我喜欢的音乐", "夜跑"]);
    expect(items[1].songs.map((item) => item.id)).toEqual(["1", "9"]);
  });

  it("uses real covers only: own cover, four-up grid, single, or none", () => {
    const four = ["1", "2", "3", "4", "5"].map((id) => song(id));
    expect(pickShelfCovers(four, "/own.jpg")).toEqual(["/own.jpg"]);
    expect(pickShelfCovers(four, "https://images.unsplash.com/x")).toHaveLength(4);
    expect(pickShelfCovers(four.slice(0, 3))).toEqual(["/c/1.jpg"]);
    expect(pickShelfCovers([song("1", "/default-cover.svg")])).toEqual([]);
  });

  it("returns nothing when a search has no match", () => {
    expect(filterShelfItems(buildPlaylistItems(sources()), "zzzz")).toEqual([]);
  });
});
