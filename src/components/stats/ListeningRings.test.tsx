import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import type { Song } from "@/types/song";
import { ListeningRings } from "./ListeningRings";

describe("听歌年轮", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 28, 12));
    useStatsAchievementsStore.setState(useStatsAchievementsStore.getInitialState(), true);
    useListeningJournalStore.setState(useListeningJournalStore.getInitialState(), true);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    usePlaylistStore.setState({ songs: [] });
    vi.useRealTimers();
  });

  const listen = (...days: [string, number, number][]) =>
    useStatsAchievementsStore.setState((state) => ({
      listeningStats: {
        ...state.listeningStats,
        dailyPlayData: days.map(([date, playCount, listenTime]) => ({
          date,
          playCount,
          listenTime,
        })),
      },
    }));
  const show = () => act(async () => root.render(<ListeningRings />));
  const slider = () => host.querySelector('[role="slider"]')!;
  const press = (key: string) =>
    act(async () => {
      slider().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });

  it("没有记录就说没有，不画假的圈", async () => {
    await show();
    expect(host.textContent).toContain("还没有年轮");
    expect(host.querySelector('[role="slider"]')).toBeNull();
  });

  it("先看最近听歌的那天，左右键一天一天走，不带动播放进度", async () => {
    listen(["2026-12-26", 6, 1500]);
    const onWindowKey = vi.fn();
    window.addEventListener("keydown", onWindowKey);
    await show();
    expect(slider().getAttribute("aria-valuetext")).toBe(
      "2026 年 12 月 26 日，放了 6 次，听了 25 分钟"
    );
    await press("ArrowRight");
    expect(slider().getAttribute("aria-valuetext")).toContain("12 月 27 日，这天没有听歌");
    await press("Home");
    expect(slider().getAttribute("aria-valuetext")).toContain("11 月 29 日");
    expect(onWindowKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", onWindowKey);
  });

  it("按本地日期列出那天的歌，记不全就直说", async () => {
    listen(["2026-12-10", 2, 60], ["2026-12-28", 3, 600]);
    usePlaylistStore.setState({
      songs: [{ id: "a", title: "清晨的歌", artist: "某人", audioUrl: "" } as Song],
    });
    const playedAt = new Date(2026, 11, 28, 1).getTime();
    useListeningJournalStore.setState({
      eventsByDate: {
        "2026-12-27": [
          { songId: "a", playedAt, listenSeconds: 200 },
          { songId: "gone", playedAt, listenSeconds: 200 },
        ],
      },
    });
    await show();
    expect(host.textContent).toContain("清晨的歌");
    expect(host.textContent).toContain("只记着最后 2 次");
    expect(host.textContent).toContain("还有 1 首已经不在曲库里");
    await press("Home");
    for (let i = 0; i < 11; i++) await press("ArrowRight");
    expect(slider().getAttribute("aria-valuetext")).toContain("12 月 10 日");
    expect(host.textContent).toContain("这天放了哪些歌没有留下来");
  });

  it("有更早的记录才给看 90 天", async () => {
    listen(["2026-12-28", 1, 60]);
    await show();
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("90 天");
    await act(async () => listen(["2026-10-20", 1, 60], ["2026-12-28", 1, 60]));
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "90 天")!;
    await act(async () => button.click());
    expect(slider().getAttribute("aria-valuemax")).toBe("90");
  });
});
