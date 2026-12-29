import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DNAJournalPanel } from "@/components/widgets/DNAJournal";
import { useAudioStore } from "@/store/audioStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import type { Song } from "@/types/song";
import { drawLongPicture } from "./longPicture";

vi.mock("./longPicture", () => ({ drawLongPicture: vi.fn(async () => new Blob(["x"])) }));

const NOW = new Date(2026, 11, 29, 12);
const song = (id: string, source = "local") =>
  ({ id, title: `歌${id}`, artist: `歌手${id}`, source }) as Song;

describe("听歌报告小册子", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    localStorage.clear();
    useStatsAchievementsStore.setState(useStatsAchievementsStore.getInitialState(), true);
    useKnowledgeStore.setState(useKnowledgeStore.getInitialState(), true);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    usePlaylistStore.setState({ songs: [] });
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** a 在曲库里，b 是删掉的本地歌，c 是网上的歌；都是上个月放的 */
  const seed = () => {
    const last = new Date(2026, 10, 20).getTime();
    const songs = [song("a"), song("b"), song("c", "netease")];
    localStorage.setItem(
      "listening_history",
      JSON.stringify(
        Object.fromEntries(
          songs.map((item, index) => [
            item.id,
            {
              songId: item.id,
              song: item,
              playCount: 9 - index,
              totalListenTime: 60_000,
              lastPlayedAt: last,
              weekPlayCount: 1,
              monthPlayCount: 1,
            },
          ])
        )
      )
    );
    usePlaylistStore.setState({ songs: [songs[0]] });
    useStatsAchievementsStore.setState((state) => ({
      listeningStats: {
        ...state.listeningStats,
        totalPlayCount: 24,
        totalListenTime: 5400,
        dailyPlayData: [{ date: "2026-11-20", playCount: 24, listenTime: 5400 }],
        hourlyDistribution: { 22: 24 },
      },
    }));
  };
  const show = (onClose = () => undefined) =>
    act(async () => root.render(<DNAJournalPanel isOpen onClose={onClose} />));
  const button = (text: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent === text);
  const click = (text: string) => act(async () => button(text)!.click());
  const press = (key: string, target: Element = host.querySelector('[role="dialog"]')!) =>
    act(async () => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  const openPages = () =>
    [...host.querySelectorAll("[data-page]:not([inert])")].map((page) =>
      page.getAttribute("data-page")
    );

  it("没有 AI 也是完整的一本，只印有记录的页", async () => {
    seed();
    await show();
    expect(
      [...host.querySelectorAll("[data-page]")].map((el) => el.getAttribute("data-page"))
    ).toEqual(["cover", "total", "top", "songs", "artists", "hours", "rings", "writing", "end"]);
    expect(host.textContent).toContain("1 小时 30 分钟");
    expect(host.textContent).toContain("最常在晚上 10 点听歌");
    expect(host.textContent).toContain("还没有写过");
  });

  it("按钮、目录和左右键都能翻，不带动播放进度；到头就停", async () => {
    seed();
    const onWindowKey = vi.fn();
    window.addEventListener("keydown", onWindowKey);
    await show();
    expect(openPages()).toEqual(["cover"]);
    await click("下一页");
    expect(openPages()).toEqual(["total"]);
    await press("ArrowRight");
    expect(openPages()).toEqual(["top"]);
    await click("年轮");
    expect(openPages()).toEqual(["rings"]);
    // 焦点在年轮上时，左右键是换一天，不翻页
    await press("ArrowLeft", host.querySelector('[role="slider"]')!);
    expect(openPages()).toEqual(["rings"]);
    await press("End");
    expect(openPages()).toEqual(["end"]);
    expect(button("下一页")!.disabled).toBe(true);
    await press("Home");
    expect(button("上一页")!.disabled).toBe(true);
    expect(onWindowKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", onWindowKey);
  });

  it("宽屏摊开两页，封面和封底单独一页", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("min-width: 900px"),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    seed();
    await show();
    expect(openPages()).toEqual(["cover"]);
    await click("下一页");
    expect(openPages()).toEqual(["total", "top"]);
    await click("歌手");
    expect(openPages()).toEqual(["songs", "artists"]);
    await press("End");
    expect(openPages()).toEqual(["writing", "end"]);
  });

  it("删掉的本地歌留在榜上，但不能放", async () => {
    seed();
    const playQueue = vi.fn();
    useAudioStore.setState({ playQueue } as never);
    await show();
    const rows = [...host.querySelectorAll('[data-page="songs"] li')];
    expect(rows.map((row) => Boolean(row.querySelector("button")))).toEqual([true, false, true]);
    await act(async () => rows[2].querySelector("button")!.click());
    expect(playQueue.mock.calls[0][0].map((item: Song) => item.id)).toEqual(["a", "c"]);
    expect(playQueue.mock.calls[0][1]).toBe(1);
  });

  it("这段时间没听歌就直说，换回有记录的还是一本", async () => {
    seed();
    await show();
    await click("这个月");
    expect(host.textContent).toContain("这个月还没有听歌");
    expect(button("存成长图")).toBeUndefined();
    await click("全部");
    expect(openPages()).toEqual(["cover"]);
  });

  it("长图没写 AI 就不印那页，写了才印；没存成会说", async () => {
    seed();
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} })
    );
    const printed = () => vi.mocked(drawLongPicture).mock.lastCall![0].length;
    await show();
    const print = async () => {
      await click("存成长图");
      await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
    };
    await print();
    expect(printed()).toBe(8);
    expect(button("存成长图")!.disabled).toBe(false);

    await act(async () =>
      useKnowledgeStore.setState({
        dnaJournal: {
          archetype: "夜行者",
          motto: "听见夜色",
          genre: "爵士",
          description: "偏爱慢板",
          timestamp: NOW.getTime(),
        },
      } as never)
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(drawLongPicture).mockRejectedValueOnce(new Error("no"));
    await print();
    expect(printed()).toBe(9);
    expect(button("存成长图")!.disabled).toBe(false);
  });
});
