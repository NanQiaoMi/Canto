import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { decodeText } from "@/lib/text/decodeText";
import {
  matchPlaylist,
  parsePlaylistFile,
  playlistFormatOf,
  type PlaylistFileFormat,
} from "./playlistImport";

const song = (id: string, artist: string, title: string, more: Partial<Song> = {}): Song => ({
  id,
  title,
  artist,
  duration: 200,
  source: "local",
  ...more,
});
const LIBRARY = [
  song("a", "周杰伦", "晴天"),
  song("b", "周杰伦", "七里香"),
  song("c", "Aimer;milet", "おもかげ"),
  song("d", "M83", "Intro"),
  song("e", "The xx", "Intro"),
  song("f", "Tape Archive", "Untitled", { filePath: "D:\\music\\loose-track.wav" }),
  song("g", "AC/DC", "T.N.T. - Live"),
];
const read = (text: string, format: PlaylistFileFormat) => {
  const { songs, missed } = matchPlaylist(parsePlaylistFile(text, format), LIBRARY);
  return { ids: songs.map(({ id }) => id).join(""), missed };
};

describe("读歌单文件", () => {
  it("同一位歌手的别的歌不会被当成这一首", () => {
    expect(read("#EXTM3U\n#EXTINF:299,周杰伦 - 七里香\nx.mp3\n", "m3u").ids).toBe("b");
    expect(read("#EXTM3U\n#EXTINF:299,周杰伦 - 夜曲\nx.mp3\n", "m3u")).toEqual({
      ids: "",
      missed: ["周杰伦 - 夜曲"],
    });
  });

  it("只写了文件名也认得：带文件夹、曲目号、反过来写的", () => {
    const text = "D:\\歌\\周杰伦 - 晴天.flac\n02. 七里香 - 周杰伦.mp3\nE:/x/loose-track.wav\n";
    expect(read(text, "m3u").ids).toBe("abf");
    expect(
      read("file:///D:/%E6%AD%8C/%E5%91%A8%E6%9D%B0%E4%BC%A6%20-%20%E6%99%B4%E5%A4%A9.mp3", "m3u")
        .ids
    ).toBe("a");
  });

  it("几位歌手里对上一位就算；同名的歌没写歌手就不猜", () => {
    expect(
      read("Aimer、milet - おもかげ\nThe xx - Intro\nIntro\n晴天\nAC/DC - T.N.T. - Live", "txt")
    ).toEqual({
      ids: "ceag",
      missed: ["Intro"],
    });
  });

  it("PLS、XSPF、WPL 都读得懂，写成一行也行", () => {
    expect(
      read(
        "[playlist]\nTitle2=The xx - Intro\nFile2=2.mp3\nFile1=1.mp3\nTitle1=周杰伦 - 晴天",
        "pls"
      ).ids
    ).toBe("ae");
    expect(
      read(
        "<playlist><trackList><track><location>1.mp3</location><title>Intro</title><creator>M83</creator></track><track><title>晴天</title><creator>周杰伦</creator></track></trackList></playlist>",
        "xspf"
      ).ids
    ).toBe("da");
    expect(
      read(
        '<smil><seq><media src="..\\loose-track.wav"/><media src="a &amp; b.mp3"/></seq></smil>',
        "wpl"
      )
    ).toEqual({
      ids: "f",
      missed: ["a & b"],
    });
  });

  it("先看内容再看后缀，都不认得就说不认得", () => {
    expect(playlistFormatOf("x.txt", "\uFEFF#EXTM3U\n")).toBe("m3u8");
    expect(playlistFormatOf("x.wpl", "<?wpl version='1.0'?>\n<smil>")).toBe("wpl");
    expect(playlistFormatOf("列表.M3U", "a.mp3")).toBe("m3u");
    expect(playlistFormatOf("x.jpg", "....")).toBeNull();
  });

  it("老播放器存的 GBK 中文不会乱码", () => {
    // 「晴天」的 GBK 字节
    const bytes = new Uint8Array([0xc7, 0xe7, 0xcc, 0xec]);
    expect(read(decodeText(bytes.buffer), "txt").ids).toBe("a");
  });
});
