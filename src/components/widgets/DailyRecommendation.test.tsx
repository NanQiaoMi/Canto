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

const plainSong: Song = { ...recommendedSong, id: "plain", title: "Plain", artist: "Nobody" };
const rejectedSong: Song = { ...plainSong, id: "rejected", title: "Rejected One" };

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: "div",
  },
}));

vi.mock("@/hooks/useDailyRecommendation", () => ({
  useDailyRecommendation: () => ({
    recommendation: [recommendedSong, onlineSubSong, plainSong, rejectedSong],
    isLoading: false,
    refreshRecommendation: vi.fn(),
    failedCount: 2,
    problems: ["酷狗 TOP500"],
    switchMode: vi.fn(),
    recommendationMode: {
      id: "morning",
      title: "Morning focus",
      description: "Fresh picks for this part of the day.",
    },
    reasons: new Map([
      ["song-1", ["你放过 8 次，3 个月没听了", "你喜欢过这首"]],
      ["online-wy-2", ["也是 M83 的歌"]],
      ["plain", []],
    ]),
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

vi.mock("@/store/recommendationStore", () => ({
  useRecommendationStore: (selector: (state: unknown) => unknown) =>
    selector({
      playHistory: [],
      negativeFeedback: [{ songId: "rejected", artist: "", createdAt: 1 }],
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

    expect(html).toContain('aria-label="每日推荐"');
    expect(html).toContain("为什么");
    expect(html).toContain("你喜欢过这首");
  });

  it("keeps the why-this region collapsed until it is asked for", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain('aria-controls="recommendation-reasons-song-1"');
    expect(html).toContain('id="recommendation-reasons-song-1" hidden=""');
  });

  it("shows real batch composition instead of hard-coded calibration copy", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain('data-testid="recommendation-batch-composition"');
    expect(html).toContain("近期没听过");
    expect(html).toContain("放不了的 2 首没有拿出来");
    expect(html).toContain("这次没连上的有酷狗 TOP500");
    expect(html).not.toContain("Calibrated");
    expect(html).not.toContain("Anti-Monopoly");
    expect(html).not.toContain("声学能量");
  });

  it("uses honest naming, per-song reasons, online source attribution, and supplement toggle", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");

    const html = renderToStaticMarkup(
      <DailyRecommendation isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("今日首推");
    expect(html).not.toContain("协同好歌推荐");
    expect(html).toContain('data-testid="recommendation-reason-song-1"');
    expect(html).toContain("你放过 8 次，3 个月没听了");
    expect(html).toContain('data-testid="recommendation-reason-online-wy-2"');
    expect(html).toContain("也是 M83 的歌");
    expect(html).toContain('data-testid="recommendation-source-online-wy-2"');
    expect(html).toContain("，来自网易云");
    expect(html).toContain('aria-label="联网补充"');
    expect(html).toContain('aria-checked="true"');
  });

  it("查不到理由就不写，只有一条的不用再点开；说过不推的不出现", async () => {
    const { DailyRecommendation } = await import("./DailyRecommendation");
    const html = renderToStaticMarkup(<DailyRecommendation isOpen onClose={() => undefined} />);

    expect(html).toContain("Plain");
    expect(html).not.toContain('data-testid="recommendation-reason-plain"');
    expect(html).not.toContain('id="recommendation-reasons-online-wy-2"');
    expect(html).not.toContain("Rejected One");
  });
});
