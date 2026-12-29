import { describe, expect, it } from "vitest";
import { isCoverHost, relayedCover } from "./coverRelay";

describe("封面中转", () => {
  it("只放行音乐平台的图床", () => {
    expect(isCoverHost("https://y.gtimg.cn/music/a.jpg")).toBe(true);
    expect(isCoverHost("https://p1.music.126.net/a.jpg")).toBe(true);
    for (const url of [
      "http://y.gtimg.cn/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://evilgtimg.cn/a.jpg",
      "https://gtimg.cn.evil.com/a.jpg",
      "https://y.gtimg.cn:8080/a.jpg",
      "https://a@y.gtimg.cn/a.jpg",
      "/default-cover.svg",
      "data:image/png;base64,AA",
    ]) {
      expect(isCoverHost(url), url).toBe(false);
    }
  });

  it("网址里的问号和与号不会漏出来", () => {
    expect(relayedCover("https://y.gtimg.cn/a.jpg?x=1&y=2")).toBe(
      "/api/cover?url=https%3A%2F%2Fy.gtimg.cn%2Fa.jpg%3Fx%3D1%26y%3D2"
    );
    expect(relayedCover("https://example.com/a.jpg")).toBeNull();
  });
});
