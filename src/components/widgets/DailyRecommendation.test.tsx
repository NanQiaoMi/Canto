import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Song } from "@/types/song";

const recommendedSong: Song = {
  id: "song-1",
  title: "Midnight City",
  artist: "M83",
  album: "Hurry Up",
  genre: "Synthpop",
  duration: 245,
  source: "recommendation",
  audioUrl: "blob:midnight-city",
};

const onlineSubSong: Song = {
  id: "online-wy-2",
  title: "Wait",
  artist: "M83",
  album: "Hurry Up",
  genre: "Synthpop",
  duration: 343,
  source: "netease",
};

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: "div",
  },
}));

vi.mock("@/hooks/useDailyRecommendation", () => ({
  useDailyRecommendation: () => ({
    recommendation: [recommendedSong, onlineSubSong],
    isLoading: false,
    refreshRecommendation: vi.fn(),
    hasRecommendation: true,
    recommendationGroups: [],
    recommendationMode: {
      id: "morning",
      title: "Morning focus",
      description: "Fresh picks for this part of the day.",
    },
    onlineReasons: {
      "online-wy-2": "同歌手补充 · M83",
    },
  }),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (state: unknown) => unknown) =>
    selector({
      playQueue: vi.fn(),
    }),
}));

vi.mock("@/store/queueStore", () => ({
  useQueueStore: (selector: (state: unknown) => unknown) =>
    selector({
      addToQueue: vi.fn(),
      insertNext: vi.fn(),
      history: [],
    }),
}));

vi.mock("@/store/statsAchievementsStore", () => ({
  useStatsAchievementsStore: (selector: (state: unknown) => unknown) =>
    selector({
      listeningStats: {
        topArtists: [{ artist: "M83", playCount: 9 }],
        genreDistribution: [{ genre: "Synthpop", count: 5 }],
        topSongs: [{ song: recommendedSong, playCount: 4 }],
      },
    }),
}));

vi.mock("@/store/recommendationStore", () => ({
  useRecommendationStore: (selector: (state: unknown) => unknown) =>
    selector({
      addNegativeFeedback: vi.fn(),
      playHistory: [],
      recommendations: [],
      onlineSupplementEnabled: true,
      setOnlineSupplementEnabled: vi.fn(),
    }),
}));

describe("DailyRecommendation", () => {
  it("renders a keyboard-reachable why-this explanation for each recommendation", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("Daily Recommendations");
    expect(html).toContain("Why this");
    expect(html).toContain('aria-keyshortcuts="?"');
    expect(html).toContain("Common artist");
    expect(html).toContain("+24");
  });

  it("keeps the why-this region collapsed until the row is focused, hovered, or pinned", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain('aria-controls="recommendation-reasons-song-1"');
    expect(html).toContain('id="recommendation-reasons-song-1"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("max-h-0");
    expect(html).toContain("group-hover:max-h-64");
  });

  it("shows real batch composition instead of hard-coded calibration copy", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain('data-testid="recommendation-batch-composition"');
    expect(html).toContain("近期没听过");
    expect(html).not.toContain("Calibrated");
    expect(html).not.toContain("Anti-Monopoly");
    expect(html).not.toContain("声学能量");
  });

  it("uses honest naming, per-song reasons, online source attribution, and supplement toggle", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("和你最近常听的相近");
    expect(html).not.toContain("协同好歌推荐");
    expect(html).toContain('data-testid="recommendation-reason-song-1"');
    expect(html).toContain("常听歌手");
    expect(html).toContain('data-testid="recommendation-reason-online-wy-2"');
    expect(html).toContain("同歌手补充 · M83");
    expect(html).toContain('data-testid="recommendation-source-online-wy-2"');
    expect(html).toContain("在线 · 网易云");
    expect(html).toContain('aria-label="在线补充候选"');
    expect(html).toContain('aria-checked="true"');
  });
});
