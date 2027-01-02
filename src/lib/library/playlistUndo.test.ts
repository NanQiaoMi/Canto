import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Playlist, Song } from "@/types/song";
import {
  PLAYLISTS_RESTORED,
  putPlaylistBack,
  putSongsBack,
  restorePlaylists,
} from "./playlistUndo";

const song = (id: string): Song => ({ id, title: id, artist: "", duration: 1, source: "local" });
const list = (id: string, songs = ""): Playlist => ({ id, title: id, songs: [...songs].map(song) });
const songsOf = (playlist: Playlist) => playlist.songs.map((item) => item.id).join("");

describe("playlistUndo", () => {
  beforeEach(() => localStorage.clear());

  it("歌单放回原来的位置，已经在了就不再加", () => {
    const lists = putPlaylistBack([list("a"), list("c")], list("b"), 1);
    expect(lists.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(putPlaylistBack(lists, list("b"), 1)).toBe(lists);
  });

  it("歌放回原来的位置，别的歌单不动", () => {
    const [first, second] = putSongsBack([list("a", "13"), list("b", "9")], "a", [
      { song: song("2"), index: 1 },
    ]);
    expect(songsOf(first)).toBe("123");
    expect(songsOf(second)).toBe("9");
  });

  it("改的是存着的最新一份，并通知页面重读", () => {
    localStorage.setItem("vibe_custom_playlists_v1", JSON.stringify([list("a"), list("new")]));
    const heard = vi.fn();
    window.addEventListener(PLAYLISTS_RESTORED, heard, { once: true });
    restorePlaylists((lists) => putPlaylistBack(lists, list("b"), 1));
    const saved = JSON.parse(localStorage.getItem("vibe_custom_playlists_v1")!) as Playlist[];
    expect(saved.map((item) => item.id)).toEqual(["a", "b", "new"]);
    expect(heard).toHaveBeenCalledOnce();
  });
});
