import { describe, expect, it } from "vitest";
import { findPlaylistUrl, parsePlaylistUrl, platformOfHost } from "./platforms";

const parse = (text: string) => {
  const url = findPlaylistUrl(text);
  return url && parsePlaylistUrl(url);
};

describe("认歌单链接", () => {
  it.each([
    ["https://music.163.com/#/playlist?id=3778678", "netease", "3778678"],
    [
      "分享歌单: 热歌榜 https://music.163.com/m/playlist?id=3778678&creatorId=1 (来自网易云)",
      "netease",
      "3778678",
    ],
    ["https://y.qq.com/n/ryqq/playlist/7256912512", "qq", "7256912512"],
    [
      "https://i.y.qq.com/n2/m/share/details/taoge.html?platform=11&id=7256912512",
      "qq",
      "7256912512",
    ],
    ["https://www.kugou.com/yy/special/single/6409645.html", "kugou", "6409645"],
    ["https://www.kuwo.cn/playlist_detail/2867496601", "kuwo", "2867496601"],
  ])("%s", (text, platform, id) => {
    expect(parse(text)).toEqual({ platform, id });
  });

  it("单曲链接、短链接不当成歌单", () => {
    expect(parse("https://music.163.com/song?id=1")).toBeNull();
    expect(parse("https://163cn.tv/abc")).toBeNull();
  });

  it("不认冒充的域名和内网地址", () => {
    expect(platformOfHost("music.163.com.evil.com")).toBeNull();
    expect(platformOfHost("evilkugou.com")).toBeNull();
    expect(findPlaylistUrl("http://127.0.0.1/playlist/1")).toBeNull();
    expect(findPlaylistUrl("没有链接")).toBeNull();
  });
});
