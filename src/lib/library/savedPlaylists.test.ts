import { afterEach, describe, expect, it, vi } from "vitest";
import type { Playlist, Song } from "@/types/song";
import { drawPlaylistArt, toArtCover } from "./playlistArt";
import { putImportedPlaylist, readSavedPlaylists, writeSavedPlaylists } from "./savedPlaylists";

const song = (id: string) =>
  ({ id, title: id, artist: "a", lyrics: "很长的歌词" }) as unknown as Song;
const origin = { platform: "qq", id: "7", via: "link" as const };
const incoming = { title: "平台名", cover: "c", songs: [song("1"), song("2")], origin };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("导入的歌单", () => {
  it("加在末尾，不带歌词这类大字段", () => {
    const old = { id: "mine", title: "我的", cover: "", songs: [] } as Playlist;
    const [first, added] = putImportedPlaylist([old], incoming, 5);
    expect(first).toBe(old);
    expect(added).toMatchObject({ title: "平台名", createdAt: 5, origin });
    expect(added.songs[0]).not.toHaveProperty("lyrics");
  });

  it("再导入一次只换歌曲，保留改过的名字", () => {
    const [saved] = putImportedPlaylist([], incoming, 5);
    const next = putImportedPlaylist(
      [{ ...saved, title: "改过" }],
      { ...incoming, songs: [song("3")] },
      9
    );
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: saved.id, title: "改过", updatedAt: 9 });
    expect(next[0].songs.map((item) => item.id)).toEqual(["3"]);
  });

  it("再导入一次换掉平台的封面，留着自己做的封面", () => {
    const [saved] = putImportedPlaylist([], incoming, 5);
    const again = { ...incoming, cover: "平台新封面" };
    expect(putImportedPlaylist([saved], again, 9)[0].cover).toBe("平台新封面");
    const own = toArtCover(
      drawPlaylistArt("type", { title: "平台名", songs: [], field: "#d97757" })
    );
    expect(putImportedPlaylist([{ ...saved, cover: own }], again, 9)[0].cover).toBe(own);
  });

  it("存档坏了当作没有，存不下时报告失败", () => {
    localStorage.setItem("vibe_custom_playlists_v1", "{坏的");
    expect(readSavedPlaylists()).toEqual([]);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(writeSavedPlaylists([])).toBe(false);
  });
});
