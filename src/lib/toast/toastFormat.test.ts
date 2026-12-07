import { describe, expect, it } from "vitest";
import { parseToastMessage } from "./toastFormat";

describe("parseToastMessage", () => {
  it("uses explicit kind without needing emoji prefixes", () => {
    expect(parseToastMessage("《晴天》 · 周杰伦", "playback")).toEqual({
      isPlayback: true,
      tag: "正在播放",
      title: "晴天",
      subtitle: "周杰伦",
    });

    expect(parseToastMessage("已提交 3 首歌曲至队列", "download")).toEqual({
      isPlayback: false,
      tag: "离线下载",
      title: "已提交 3 首歌曲至队列",
    });

    expect(parseToastMessage("已保存为歌单《夜曲》", "playlist")).toEqual({
      isPlayback: false,
      tag: "本地歌单",
      title: "已保存为歌单《夜曲》",
    });

    expect(parseToastMessage("已加入我的收藏（2 首）", "favorite")).toEqual({
      isPlayback: false,
      tag: "我的收藏",
      title: "已加入我的收藏（2 首）",
    });
  });

  it("falls back cleanly on plain Chinese messages without emoji", () => {
    expect(parseToastMessage("正在播放《七里香》· 周杰伦")).toEqual({
      isPlayback: true,
      tag: "正在播放",
      title: "七里香",
      subtitle: "周杰伦",
    });

    expect(parseToastMessage("已提交 2 首歌曲至离线下载队列")).toEqual({
      isPlayback: false,
      tag: "离线下载",
      title: "已提交 2 首歌曲至离线下载队列",
    });

    expect(parseToastMessage("已将《夜曲》创建为本地歌单")).toEqual({
      isPlayback: false,
      tag: "本地歌单",
      title: "已将《夜曲》创建为本地歌单",
    });

    expect(parseToastMessage("已加入我的收藏")).toEqual({
      isPlayback: false,
      tag: "我的收藏",
      title: "已加入我的收藏",
    });

    expect(parseToastMessage("已刷新推荐曲目")).toEqual({
      isPlayback: false,
      title: "已刷新推荐曲目",
    });
  });

  it("handles empty strings safely", () => {
    expect(parseToastMessage("")).toEqual({ isPlayback: false, title: "" });
  });
});
