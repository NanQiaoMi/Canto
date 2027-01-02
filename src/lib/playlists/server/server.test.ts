import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaylistError, readPublicPlaylist, resolvePlaylistLink } from "./publicPlaylists";
import { readQqAccount, readQqPlaylists, readQqUin } from "./qqAccount";

const stub = (reply: (url: string) => unknown) => {
  const fetchMock = vi.fn(async (input: string | URL, _init?: RequestInit) => {
    const value = reply(String(input));
    return value instanceof Response ? value : new Response(JSON.stringify(value));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
afterEach(() => vi.unstubAllGlobals());

describe("展开分享短链接", () => {
  it("跳到同类网站才继续", async () => {
    stub(
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://y.music.163.com/m/playlist?id=42" },
        })
    );
    expect(await resolvePlaylistLink("https://163cn.tv/abc")).toEqual({
      platform: "netease",
      id: "42",
    });
  });

  it("被引到别的地址时停下，不去请求它", async () => {
    const fetchMock = stub(
      () =>
        new Response(null, { status: 302, headers: { location: "http://127.0.0.1/playlist/1" } })
    );
    await expect(resolvePlaylistLink("https://163cn.tv/abc")).rejects.toBeInstanceOf(PlaylistError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("读公开歌单", () => {
  it("酷狗按页取全，并从「歌手 - 歌名」拆出两项", async () => {
    stub((url) => {
      if (url.includes("/info")) return { data: { specialname: "甲", songcount: 301, imgurl: "" } };
      const page = Number(new URL(url).searchParams.get("page"));
      const count = page === 1 ? 300 : 1;
      return {
        data: {
          info: Array.from({ length: count }, (_, i) => ({
            hash: `${page}-${i}`,
            filename: "周杰伦 - 反方向的钟",
            duration: 258,
          })),
        },
      };
    });
    const playlist = await readPublicPlaylist({ platform: "kugou", id: "1" });
    expect(playlist.songs).toHaveLength(301);
    expect(playlist.songs[0]).toMatchObject({ title: "反方向的钟", artist: "周杰伦" });
  });

  it("平台没给歌单时说明原因", async () => {
    stub(() => ({ total: 0 }));
    await expect(readPublicPlaylist({ platform: "kuwo", id: "1" })).rejects.toThrow("酷我");
  });
});

describe("QQ 账号", () => {
  it("认得几种写法的 QQ 号", () => {
    expect(readQqUin("a=1; uin=o0012345; b=2")).toBe("12345");
    expect(readQqUin("wxuin=678")).toBe("678");
    expect(readQqUin("ptcz=1")).toBe("");
  });

  it("QQ 不认就不算登录；没有 QQ 号连请求都不发", async () => {
    const fetchMock = stub(() => ({ code: 1000, data: {} }));
    expect(await readQqAccount("随便填的内容")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await readQqAccount("uin=12345")).toBeNull();
  });

  it("连不上时抛出，不当成没登录", async () => {
    stub(() => new Response("", { status: 503 }));
    await expect(readQqAccount("uin=12345")).rejects.toThrow();
  });

  it("合并我喜欢、自建和收藏，去掉重复", async () => {
    stub((url) => {
      if (url.includes("homepage"))
        return {
          code: 0,
          data: { creator: { nick: "甲" }, mymusic: [{ title: "我喜欢", id: 9, num0: 5 }] },
        };
      if (url.includes("created_diss"))
        return {
          data: { disslist: [{ tid: 1, diss_name: "自建", song_cnt: 2 }, { tid: 9 }, { tid: 0 }] },
        };
      return { data: { cdlist: [{ dissid: 3, dissname: "收藏", songnum: 7 }] } };
    });
    const lists = await readQqPlaylists("uin=12345");
    expect(lists?.map((item) => item.name)).toEqual(["我喜欢", "自建", "收藏"]);
    expect(lists?.[0].isHeart).toBe(true);
  });
});
