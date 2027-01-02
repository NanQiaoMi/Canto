import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNVERIFIED_LABEL, withoutFakeLogins } from "./userAccount/helpers";
import { useUserAccountStore } from "./userAccountStore";

const initial = useUserAccountStore.getState();
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => useUserAccountStore.setState(initial, true));
afterEach(() => vi.unstubAllGlobals());

describe("账号登录", () => {
  it("平台不认的 Cookie 不留下来，并说明原因", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply({ loggedIn: false, message: "不认" }, 401))
    );
    expect(await useUserAccountStore.getState().loginWithCookie("qq", "uin=1")).toBe("不认");
    expect(useUserAccountStore.getState()).toMatchObject({
      qqCookie: "",
      qqUser: { loggedIn: false },
    });
  });

  it("酷狗只保存 Cookie，不说成已登录", async () => {
    expect(await useUserAccountStore.getState().loginWithCookie("kugou", "随便填的")).toBeNull();
    const { kugouUser } = useUserAccountStore.getState();
    expect(kugouUser).toMatchObject({
      loggedIn: false,
      hasCookie: true,
      vipLabel: UNVERIFIED_LABEL,
    });
  });

  it("旧存档里的假会员读出来时改掉，Cookie 留着", () => {
    const old = {
      ...initial,
      kuwoCookie: "abcdef",
      kuwoUser: { loggedIn: true, nickname: "酷我音乐 VIP" },
      qishuiUser: { loggedIn: true },
    };
    const next = withoutFakeLogins(old);
    expect(next.kuwoCookie).toBe("abcdef");
    expect(next.kuwoUser.loggedIn).toBe(false);
    expect(next.qishuiUser.loggedIn).toBe(false);
  });
});

describe("取账号歌单", () => {
  it("一家没取到时留着上次的，另一家照常更新", async () => {
    const kept = {
      id: "9",
      name: "旧",
      coverImgUrl: "",
      trackCount: 1,
      playCount: 0,
      isHeart: false,
      source: "netease" as const,
    };
    useUserAccountStore.setState({
      neteaseUser: { loggedIn: true, userId: "1" },
      qqUser: { loggedIn: true },
      userPlaylists: [kept],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("/api/qq/")
          ? reply({ playlists: [{ id: "3", name: "新" }] })
          : reply({ message: "网易云没有回应" }, 502)
      )
    );
    await useUserAccountStore.getState().fetchUserPlaylists();
    const { userPlaylists, playlistsError, isLoadingPlaylists } = useUserAccountStore.getState();
    expect(userPlaylists.map((item) => `${item.source}:${item.name}`)).toEqual([
      "netease:旧",
      "qq:新",
    ]);
    expect(playlistsError).toContain("网易云没有回应");
    expect(isLoadingPlaylists).toBe(false);
  });
});
