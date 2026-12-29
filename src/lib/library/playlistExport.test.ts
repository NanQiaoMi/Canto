import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { downloadPlaylist, toCSV, toM3U } from "./playlistExport";

const song = (over: Partial<Song> = {}): Song => ({
  id: "1",
  title: "晴天",
  artist: "周杰伦",
  album: "叶惠美",
  duration: 269.4,
  source: "local",
  audioUrl: "https://example.com/a.mp3",
  ...over,
});

const HEAD = "\uFEFF序号,歌曲名,歌手,专辑,时长(秒),音源平台\n";

describe("toM3U", () => {
  it("每首歌两行，没有地址就留空行", () => {
    expect(toM3U([song(), song({ title: "七里香", duration: 0, audioUrl: undefined })])).toBe(
      "#EXTM3U\n#EXTINF:269,周杰伦 - 晴天\nhttps://example.com/a.mp3\n#EXTINF:0,周杰伦 - 七里香\n\n"
    );
    expect(toM3U([])).toBe("#EXTM3U\n");
  });

  it("歌名和歌手里的换行变成空格", () => {
    expect(toM3U([song({ title: "晴\r\n天", artist: "周\n杰伦" })]).split("\n")).toEqual([
      "#EXTM3U",
      "#EXTINF:269,周 杰伦 - 晴 天",
      "https://example.com/a.mp3",
      "",
    ]);
  });

  it("只在本应用里有效的地址照原样写", () => {
    const text = toM3U([song({ audioUrl: "blob:x" }), song({ audioUrl: "offline://y" })]);
    expect(text).toContain("\nblob:x\n");
    expect(text).toContain("\noffline://y\n");
  });
});

describe("toCSV", () => {
  it("带 BOM，列和原来一样，引号双写", () => {
    expect(toCSV([song({ title: '"晴",天' }), song({ album: undefined, source: "" })])).toBe(
      `${HEAD}1,"""晴"",天","周杰伦","叶惠美",269,"local"\n2,"晴天","周杰伦","",269,"online"\n`
    );
    expect(toCSV([])).toBe(HEAD);
  });

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", " =1+1"])("%s 不会被当成公式", (text) => {
    const row = toCSV([song({ title: text, artist: text, album: text })]).slice(HEAD.length);
    expect(row).toBe(`1,"'${text}","'${text}","'${text}",269,"local"\n`);
  });

  it("符号在中间的不动", () => {
    expect(toCSV([song({ title: "A-B=C" })])).toContain('"A-B=C"');
  });
});

describe("downloadPlaylist", () => {
  const create = vi.fn((_blob: Blob) => "blob:test");
  const revoke = vi.fn();
  const names: string[] = [];

  beforeEach(() => {
    create.mockClear();
    revoke.mockClear();
    names.length = 0;
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke })
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      expect(this.isConnected).toBe(true);
      expect(this.href).toBe("blob:test");
      expect(revoke).not.toHaveBeenCalled();
      names.push(this.download);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ["m3u8", "audio/x-mpegurl;charset=utf-8"],
    ["csv", "text/csv;charset=utf-8"],
  ] as const)("下载 %s 后收回地址、移走链接", (format, type) => {
    downloadPlaylist("我的歌单", [song()], format);
    expect(names).toEqual([`我的歌单.${format}`]);
    expect(create.mock.calls[0][0].type).toBe(type);
    expect(create.mock.calls[0][0].size).toBe(
      new Blob([format === "csv" ? toCSV([song()]) : toM3U([song()])]).size
    );
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:test");
    expect(document.querySelector("a")).toBeNull();
  });

  it.each([
    ['a\\b/c:d*e?f"g<h>i|j\tk', "a_b_c_d_e_f_g_h_i_j_k"],
    ["夜里听. . ", "夜里听"],
    ["Vol.1", "Vol.1"],
    ["", "歌单"],
    [" .. ", "歌单"],
    ["???", "歌单"],
  ])("文件名 %j 存成 %s", (title, expected) => {
    downloadPlaylist(title, [], "csv");
    expect(names).toEqual([`${expected}.csv`]);
  });
});
