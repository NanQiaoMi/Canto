import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const mocks = vi.hoisted(() => ({ play: vi.fn(), tracks: vi.fn() }));
vi.mock("@/lib/audio/useIntegratedAudioPipeline", () => ({
  useIntegratedAudioPipeline: () => ({ playTrackWithPipeline: mocks.play }),
}));
vi.mock("@/store/actions/playlistImportActions", () => ({ loadAccountTracks: mocks.tracks }));
vi.mock("@/store/useOfflineDownloadStore", () => {
  const state = { offlineRecords: [], loadOfflineRecords: async () => undefined };
  return { useOfflineDownloadStore: (pick: (value: typeof state) => unknown) => pick(state) };
});
vi.mock("@/components/paper/EngravedDisc", () => ({ EngravedDisc: () => null }));
vi.mock("@/utils/colorExtractor", () => ({
  extractCoverInk: async () => null,
}));

import { songMenu } from "@/lib/songMenu/songMenu";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { RecordShelf } from "./RecordShelf";

const song = (id: string, title: string): Song => ({
  id,
  title,
  artist: "周杰伦",
  duration: 200,
  source: "local",
});
const library = [song("1", "晴天"), song("2", "七里香"), song("3", "稻香")];

let root: Root;
let host: HTMLDivElement;
const onClose = vi.fn();
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const word = (text: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent === text)!;
const click = (element: HTMLElement) => act(() => element.click());
const key = (name: string) =>
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })
    );
  });
const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const opened = () => document.querySelector<HTMLElement>('[data-state="open"]')?.dataset.record;

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1400);
  vi.stubGlobal("innerHeight", 900);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  localStorage.setItem(
    "vibe_custom_playlists_v1",
    JSON.stringify([{ id: "mine", title: "下雨天", songs: [library[1]] }])
  );
  usePlaylistStore.setState({ songs: library });
  useFavoritesStore.setState({ favorites: [] });
  useUserAccountStore.setState({ userPlaylists: [] });
  mocks.play.mockReset();
  mocks.tracks.mockReset();
  onClose.mockReset();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  songMenu.set(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const open = () => act(async () => root.render(<RecordShelf onClose={onClose} />));

describe("唱片架", () => {
  it("点书脊抽出来，点歌从这一首放整张", async () => {
    await open();
    expect(opened()).toBe("pl-all");
    click($('[data-spine][aria-label="下雨天，1 首"]'));
    expect(opened()).toBe("mine");
    expect($("[data-stage] h3").textContent).toBe("下雨天");
    expect(document.querySelectorAll('[data-state="open"]')).toHaveLength(1);
    click($('[data-spine][aria-label="全部歌曲，3 首"]'));
    click($("[data-stage] [data-list-row] [data-row-main]"));
    expect(mocks.play).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
    expect(useQueueStore.getState().queue.map(({ id }) => id)).toEqual(["1", "2", "3"]);
  });

  it("「最近播放」只有真的放过、现在还放得了的，最近的在前", async () => {
    const played = (id: string, title: string) => ({ ...song(id, title), playedAt: 1 });
    usePlaylistStore.setState({
      songs: library.map((item) => ({ ...item, audioUrl: `stored://${item.id}` })),
    });
    await open();
    expect(document.querySelector('[data-spine][aria-label^="最近播放"]')).toBeNull();
    act(() =>
      useQueueStore.setState({
        history: [played("3", "稻香"), played("gone", "已经删了"), played("1", "晴天")],
      })
    );
    click($('[data-spine][aria-label="最近播放，2 首"]'));
    const rows = () =>
      [...document.querySelectorAll("[data-stage] [data-list-row]")].map((row) =>
        ["晴天", "七里香", "稻香"].find((title) => row.textContent!.includes(title))
      );
    expect(rows()).toEqual(["稻香", "晴天"]);
    // 从这里放一首，列着的顺序不跟着变
    act(() => useQueueStore.getState().addToHistory(library[0]));
    expect(rows()).toEqual(["稻香", "晴天"]);
    act(() => useQueueStore.setState({ history: [] }));
  });

  it("再点一下空格就放回去，展台收起", async () => {
    await open();
    click($('[data-spine][aria-label="全部歌曲，3 首"]'));
    expect(opened()).toBeUndefined();
    expect($("[data-stage]").dataset.empty).toBe("true");
    expect(document.querySelector("[data-set]")).toBeNull();
  });

  it("指着曲目，唱片上那一圈跟着亮；指着圈，曲目跟着亮", async () => {
    await open();
    const row = $("[data-stage] [data-list-row]");
    const circles = () => $("[data-rings]").querySelectorAll("circle").length;
    const before = circles();
    act(() => {
      row.dispatchEvent(
        new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" } as PointerEventInit)
      );
    });
    expect(circles()).toBe(before + 1);
    act(() => {
      $("[data-rings]").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    });
    expect($("[data-list-row][data-pointed]").textContent).toContain("稻香");
  });

  it("歌单少的时候封面朝外摆，不留空架子", async () => {
    await open();
    expect($('[data-record="mine"]').dataset.face).toBe("true");
  });

  it("在一张里搜歌、点心收藏、右键出歌曲菜单", async () => {
    await open();
    type($('input[aria-label="在「全部歌曲」里搜歌"]'), "稻香");
    expect(document.querySelectorAll("[data-stage] [data-list-row]")).toHaveLength(1);

    click($('button[aria-label="喜欢 稻香"]'));
    expect(useFavoritesStore.getState().favorites.map(({ id }) => id)).toEqual(["3"]);

    act(() => {
      $("[data-stage] [data-list-row]").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true })
      );
    });
    expect(songMenu.get()?.song.id).toBe("3");
  });

  it("指着唱片上的一圈看歌名，点一下放那一首", async () => {
    await open();
    const rings = $("[data-rings]");
    vi.spyOn(rings, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 200));
    const pointer = (type: string, clientX: number) =>
      act(() => {
        rings.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY: 100 }));
      });
    // 三首一样长：中间那圈在半径 21.2 到 35.3 之间
    pointer("pointermove", 165);
    expect($("[data-sleeve]").textContent).toContain("七里香3:20");
    pointer("pointerup", 105);
    expect(mocks.play).not.toHaveBeenCalled();
    pointer("pointerup", 165);
    expect(mocks.play).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
    expect(useQueueStore.getState().queue.map(({ id }) => id)).toEqual(["1", "2", "3"]);
  });

  it("唱片能用键盘：方向键换圈，回车放，不会跑到旁边的书脊上", async () => {
    await open();
    const rings = $("[data-rings]");
    const press = (key: string) =>
      act(() => {
        rings.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    press("End");
    expect(rings.getAttribute("aria-valuenow")).toBe("3");
    press("ArrowLeft");
    expect(rings.getAttribute("aria-valuetext")).toBe("七里香");
    expect($("[data-sleeve]").textContent).toContain("七里香3:20");
    press("Enter");
    expect(mocks.play).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });

  it("书脊打开时推进来一次，搜索后不再推，换分类再推一次", async () => {
    vi.useFakeTimers();
    try {
      await open();
      const isArriving = () => document.querySelector("[data-arriving]") !== null;
      expect(isArriving()).toBe(true);
      act(() => void vi.advanceTimersByTime(1300));
      expect(isArriving()).toBe(false);
      click([...document.querySelectorAll("button")].find((b) => b.textContent === "单曲")!);
      expect(isArriving()).toBe(true);
      act(() => void vi.advanceTimersByTime(1300));
      expect(isArriving()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("点封面翻到背面看这张的总长，再点翻回来", async () => {
    await open();
    click($('[aria-label="翻到背面"]'));
    expect($("[data-stage]").textContent).toContain("10 分钟从头放到尾");
    click($('[aria-label="翻回封面"]'));
    expect($("[data-stage]").textContent).not.toContain("从头放到尾");
  });

  it("放着这一张时显示整张进度；重开架子还认得", async () => {
    await open();
    expect(document.querySelector('[aria-label^="整张放到"]')).toBeNull();
    act(() => {
      useQueueStore.getState().setQueue(library);
      usePlayerStore.setState({ currentSong: library[1] });
    });
    expect($('[aria-label^="整张放到"]').getAttribute("aria-label")).toBe(
      "整张放到第 2 首，共 3 首"
    );
    act(() => usePlayerStore.setState({ currentSong: null }));
  });

  it("换排法后书脊重新排，下次打开还是这个；单曲没有厚薄可排", async () => {
    localStorage.setItem(
      "vibe_custom_playlists_v1",
      JSON.stringify([
        { id: "mine", title: "下雨天", songs: [library[1]] },
        { id: "a", title: "阿门阿前", songs: [library[0]] },
      ])
    );
    await open();
    const own = () =>
      [...document.querySelectorAll<HTMLElement>("[data-record]")].map(
        ({ dataset }) => dataset.record
      );
    expect(own()).toEqual(["pl-all", "mine", "a", "artist-周杰伦"]);
    click(word("按名字"));
    expect(own()).toEqual(["a", "pl-all", "mine", "artist-周杰伦"]);
    expect(localStorage.getItem("canto-shelf-order-v1")).toBe("name");
    act(() => root.unmount());
    root = createRoot(host);
    await open();
    expect(word("按名字").getAttribute("aria-pressed")).toBe("true");
    click(word("单曲"));
    expect(word("按厚薄")).toBeUndefined();
  });

  it("搜索时对不上的变淡，都对不上就直说", async () => {
    await open();
    type($('input[aria-label="在唱片架中搜索"]'), "下雨");
    expect($('[data-record="pl-all"]').dataset.dimmed).toBe("true");
    expect($('[data-record="mine"]').dataset.dimmed).toBeUndefined();
    type($('input[aria-label="在唱片架中搜索"]'), "没有的歌");
    expect(document.body.textContent).toContain("没有找到“没有的歌”");
  });

  it("方向键走到旁边一张；Esc 先放回去，再关架子", async () => {
    await open();
    key("ArrowRight");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("下雨天，1 首");
    key("Escape");
    expect(opened()).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    key("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("展台开着时左右键直接换张，收起后只挪位置，搜不到的跳过", async () => {
    await open();
    key("ArrowRight");
    expect(opened()).toBe("mine");
    key("ArrowLeft");
    expect(opened()).toBe("pl-all");
    key("ArrowLeft");
    expect(opened()).toBe("pl-all");
    key("Escape");
    key("ArrowRight");
    expect(opened()).toBeUndefined();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("下雨天，1 首");

    act(() => $("[role=dialog]").focus());
    type($('input[aria-label="在唱片架中搜索"]'), "晴天");
    expect($('[data-record="mine"]').dataset.dimmed).toBe("true");
    click($('[data-spine][aria-label="全部歌曲，3 首"]'));
    act(() => $("[role=dialog]").focus());
    key("ArrowRight");
    expect(opened()).toBe("artist-周杰伦");
  });

  it("指着书脊时封面露一条边，没碰过的不放封面", async () => {
    localStorage.setItem(
      "vibe_custom_playlists_v1",
      JSON.stringify(
        Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, title: `单子${i}`, songs: library }))
      )
    );
    await open();
    expect(document.querySelector("[data-peek]")).toBeNull();
    act(() => $('[data-record="l1"] [data-spine]').focus());
    expect(document.querySelectorAll("[data-peek]")).toHaveLength(1);
    expect($('[data-record="l1"] [data-peek]')).not.toBeNull();

    // 手指按住时露出来，松手收回
    const held = $('[data-record="l2"]');
    const touch = (type: string) => {
      const event = new MouseEvent(type, { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      act(() => void $('[data-record="l2"] [data-spine]').dispatchEvent(event));
    };
    touch("pointerdown");
    expect(held.dataset.held).toBe("true");
    expect(held.querySelector("[data-peek]")).not.toBeNull();
    touch("pointercancel");
    expect(held.dataset.held).toBeUndefined();
  });

  it("平台歌单抽出来才取曲目，取不到能再试", async () => {
    vi.useFakeTimers();
    useUserAccountStore.setState({
      userPlaylists: [{ id: "77", name: "云端", source: "netease", trackCount: 20 }] as never,
    });
    mocks.tracks.mockRejectedValueOnce(new Error("断网")).mockResolvedValueOnce([library[0]]);
    await open();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(mocks.tracks).not.toHaveBeenCalled();

    click($('[data-spine][aria-label="云端，20 首"]'));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(document.body.textContent).toContain("平台没有给出曲目");
    click(word("再试一次"));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect($("[data-stage] [data-list-row]").textContent).toContain("晴天");
    vi.useRealTimers();
  });
});
