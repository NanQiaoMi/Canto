import { describe, expect, it } from "vitest";
import { isClip, isPlaceholderUrl, totalBytesOf } from "./clipCheck";

describe("分清整首歌和片段", () => {
  it("认得酷我的提示音，不误伤别的文件", () => {
    expect(isPlaceholderUrl("https://kw-bj.kuwo.cn/a/b/nf/resource/n1/69/32/588957081.mp3")).toBe(
      true
    );
    expect(isPlaceholderUrl("https://kw-bj.kuwo.cn/a/1588957081.mp3")).toBe(false);
  });

  it("按大小和时长判断", () => {
    expect(isClip(181_521, 240)).toBe(true); // 11 秒提示音
    expect(isClip(480_000, 240)).toBe(true); // 30 秒试听
    expect(isClip(1_440_000, 240)).toBe(false); // 整首 48k
    expect(isClip(181_521)).toBe(true);
    expect(isClip(500_000, 30)).toBe(false); // 本来就短的歌
    expect(isClip(0, 240)).toBe(false); // 不知道大小
  });

  it("读出文件总大小", () => {
    const partial = new Response("ab", {
      status: 206,
      headers: { "content-range": "bytes 1-2/181521" },
    });
    expect(totalBytesOf(partial)).toBe(181_521);
    const unknown = new Response("ab", { status: 206, headers: { "content-length": "2" } });
    expect(totalBytesOf(unknown)).toBe(0);
  });
});
