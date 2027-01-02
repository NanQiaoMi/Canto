/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import { describe, it, expect, vi, beforeEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { accountPlace } from "@/store/actions/accountActions";
import { MultiPlatformAccountModal } from "./MultiPlatformAccountModal";

vi.mock("@/lib/audio/useIntegratedAudioPipeline", () => ({
  useIntegratedAudioPipeline: () => ({
    playTrackWithPipeline: vi.fn(),
  }),
}));

vi.mock("@/store/audioStore", () => {
  const state = { playQueue: vi.fn() };
  const useAudioStore = (selector?: (input: typeof state) => unknown) =>
    selector ? selector(state) : state;
  return {
    useAudioStore: Object.assign(useAudioStore, { getState: () => state, setState: vi.fn() }),
  };
});

vi.mock("@/store/queueStore", () => ({
  useQueueStore: Object.assign((selector: any) => selector({ setQueue: vi.fn(), queue: [] }), {
    getState: () => ({ setQueue: vi.fn(), queue: [] }),
    setState: vi.fn(),
  }),
}));

const mockAccountState = {
  activePlatform: "netease",
  neteaseUser: {
    loggedIn: true,
    nickname: "猫猫的小毛毛呀",
    avatarUrl: "https://example.com/avatar.jpg",
    vipLabel: "黑胶 SVIP",
  },
  qqUser: { loggedIn: false },
  kugouUser: { loggedIn: false },
  kuwoUser: { loggedIn: false },
  qishuiUser: { loggedIn: false },
  userPlaylists: [
    {
      id: "pl-1",
      name: "我喜欢的音乐",
      trackCount: 929,
      playCount: 10000,
      coverImgUrl: "https://example.com/cover1.jpg",
      source: "netease",
      isHeart: true,
    },
    {
      id: "pl-2",
      name: "剪辑用",
      trackCount: 65,
      playCount: 500,
      coverImgUrl: "https://example.com/cover2.jpg",
      source: "netease",
      isHeart: false,
    },
  ],
  isLoadingPlaylists: false,
  qrImg: null,
  qrStatus: 801,
  qrCountdown: 120,
  qrError: null,
  isPollingQr: false,
  fetchLoginStatus: vi.fn(),
  generateNeteaseQr: vi.fn(),
  checkNeteaseQr: vi.fn(),
  stopQrPolling: vi.fn(),
  loginWithCookie: vi.fn(),
  logout: vi.fn(),
  fetchUserPlaylists: vi.fn(),
  fetchPlaylistTracks: vi.fn(),
  setActivePlatform: vi.fn(),
};

vi.mock("@/store/userAccountStore", () => ({
  useUserAccountStore: Object.assign(
    (selector?: (state: typeof mockAccountState) => unknown) =>
      selector ? selector(mockAccountState) : mockAccountState,
    {
      getState: () => mockAccountState,
      setState: vi.fn(),
    }
  ),
}));

describe("MultiPlatformAccountModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    accountPlace.set(null);
  });

  async function open() {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () =>
      root.render(<MultiPlatformAccountModal isOpen={true} onClose={vi.fn()} />)
    );
    const close = async () => {
      await act(async () => root.unmount());
      container.remove();
    };
    return { container, close };
  }

  it("先列总表：谁登录了、有几张歌单；这时不去要二维码", async () => {
    const { container, close } = await open();
    const text = container.textContent;
    expect(text).toContain("登录了 1 家");
    expect(text).toContain("已登录，猫猫的小毛毛呀，2 张歌单");
    expect(text).toContain("没登录，粘贴 Cookie");
    expect(text).toContain("还接不上");
    // 有头像的放照片，没有的写两个字，酷狗、酷我分得开
    const tiles = [...container.querySelectorAll("[data-two]")].map((tile) => tile.textContent);
    expect(tiles).toEqual(["", "QQ", "酷狗", "酷我", "汽水"]);
    expect(text).not.toContain("剪辑用");
    expect(mockAccountState.generateNeteaseQr).not.toHaveBeenCalled();
    await close();
  });

  it("没登录网易云时，点了它才出二维码", async () => {
    const user = mockAccountState.neteaseUser;
    mockAccountState.neteaseUser = { ...user, loggedIn: false };
    const { container, close } = await open();
    expect(mockAccountState.generateNeteaseQr).not.toHaveBeenCalled();
    const row = [...container.querySelectorAll<HTMLElement>("[data-row-main]")].find(
      (item) => item.textContent === "网易云音乐"
    );
    await act(async () => row?.click());
    expect(mockAccountState.generateNeteaseQr).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("用网易云音乐扫一扫");
    mockAccountState.neteaseUser = user;
    await close();
  });

  it("指明平台打开时，直接是那个平台的账号和歌单", async () => {
    accountPlace.set("netease");
    const { container, close } = await open();
    const html = container.innerHTML;

    expect(html).toContain('aria-label="账号"');
    expect(html).toContain("全部平台");
    expect(html).toContain("猫猫的小毛毛呀");
    expect(html).toContain("黑胶 SVIP");
    expect(html).toContain("我的歌单");
    expect(html).toContain("我喜欢的音乐");
    expect(html).toContain("剪辑用");
    expect(html).toContain("登录信息只存在这台设备上");
    expect(html).toContain("关闭");
    await close();
  });

  it("returns null when isOpen is false", () => {
    const html = renderToStaticMarkup(
      <MultiPlatformAccountModal isOpen={false} onClose={vi.fn()} />
    );
    expect(html).toBe("");
  });
});
