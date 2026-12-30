import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Achievement, ListeningStats } from "@/store/statsAchievementsStore";

const stats: ListeningStats = {
  totalPlayCount: 21,
  totalListenTime: 5220,
  uniqueArtists: 5,
  uniqueAlbums: 4,
  uniqueSongs: 12,
  favoriteArtist: "M83",
  favoriteAlbum: "Hurry Up",
  favoriteSong: "Midnight City",
  topArtists: [],
  topAlbums: [],
  topSongs: [],
  genreDistribution: [],
  dailyPlayData: [
    { date: "2026-05-14", playCount: 1, listenTime: 120 },
    { date: "2026-05-15", playCount: 3, listenTime: 300 },
    { date: "2026-05-16", playCount: 2, listenTime: 600 },
    { date: "2026-05-17", playCount: 0, listenTime: 0 },
    { date: "2026-05-18", playCount: 4, listenTime: 1200 },
    { date: "2026-05-19", playCount: 5, listenTime: 1500 },
    { date: "2026-05-20", playCount: 6, listenTime: 1500 },
  ],
  hourlyDistribution: {},
  dayOfWeekDistribution: {},
  audioQualityDistribution: {},
  moodDistribution: {},
  completedSongsCount: 18,
  skippedSongsCount: 3,
  proToolsUsage: {},
};

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: React.ReactNode }) => <div>{children}</div> },
}));

vi.mock("@/store/statsAchievementsStore", () => ({
  useStatsAchievementsStore: (selector?: (state: Record<string, unknown>) => unknown) => {
    const state = {
      listeningStats: stats,
      achievements: [] as Achievement[],
      unlockAchievement: vi.fn(),
    };
    return selector ? selector(state) : state;
  },
}));

describe("听歌报告里的细看", () => {
  it("renders weekly momentum and streak summary on the overview tab", async () => {
    const { StatsDetail } = await import("./StatsViews");

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 20, 12));
    const html = renderToStaticMarkup(<StatsDetail />);

    vi.useRealTimers();
    expect(html).toContain("最近 7 天");
    expect(html.replaceAll("<!-- -->", "")).toContain("放了 21 次，听了 1 小时 27 分钟");
    expect(html).toContain("连着 3 天");
    expect(html).toContain("最长 3 天");
  });

  it("没有流派记录时如实说没有，不拿示例数据充数", async () => {
    const { StatsDetail } = await import("./StatsViews");
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<StatsDetail />));
    expect(container.textContent).toContain("流派、音质、情绪、用过的工具还没有记录");
    expect(container.textContent!.match(/还没有/g)).toHaveLength(1);
    expect(container.textContent).not.toContain("Electronic");
    await act(async () => root.unmount());
  });

  it("有数据的才列出来", async () => {
    const { StatsDetail } = await import("./StatsViews");
    stats.genreDistribution = [{ genre: "电子", count: 3 }];
    const html = renderToStaticMarkup(<StatsDetail />);
    stats.genreDistribution = [];
    expect(html).toMatch(/<h3[^>]*>流派<\/h3>/);
    expect(html).toContain("电子");
    expect(html).not.toMatch(/<h3[^>]*>情绪<\/h3>/);
    expect(html).toContain("音质、情绪、用过的工具还没有记录");
  });

  it("什么都没听过时只说一句", async () => {
    const { StatsDetail } = await import("./StatsViews");
    const { totalPlayCount, dailyPlayData } = stats;
    Object.assign(stats, { totalPlayCount: 0, dailyPlayData: [] });
    const html = renderToStaticMarkup(<StatsDetail />);
    Object.assign(stats, { totalPlayCount, dailyPlayData });
    expect(html).toContain("放一首歌，这里就会从那天记起。");
    expect(html).not.toContain("<h3");
  });
});
