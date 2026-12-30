import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const songs: Song[] = [
  {
    id: "seed",
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up",
    genre: "Synthpop",
    duration: 245,
    source: "local",
    bpm: 128,
  },
  {
    id: "track-2",
    title: "Intro",
    artist: "The xx",
    album: "xx",
    genre: "Indie",
    duration: 132,
    source: "local",
    bpm: 92,
  },
  {
    id: "track-3",
    title: "A Real Hero",
    artist: "College",
    album: "Drive",
    genre: "Synthpop",
    duration: 267,
    source: "local",
    bpm: 112,
  },
];

const mocks = vi.hoisted(() => ({
  playQueue: vi.fn(),
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: "div",
  },
}));

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: Song[] }) => unknown) => selector({ songs }),
}));

vi.mock("@/store/actions/candidateActions", () => ({
  getRecentSongIds: () => [],
  getSongFeel: () => ({}),
  getSongLevel: ({ bpm }: Song) => ({ kind: "known", level: ((bpm ?? 60) - 60) / 110 }),
  collectCandidates: async () => ({
    candidates: songs.map((song) => ({ song, kind: "library", reason: "" })),
    problems: [],
  }),
  rankMix: async ({ seed }: { seed: Song }) => ({
    candidates: songs
      .filter(({ id }) => id !== seed.id)
      .map((song) => ({ song, kind: "library", reason: "" })),
    problems: [],
    reasons: {},
  }),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (state: { playQueue: typeof mocks.playQueue }) => unknown) =>
    selector({ playQueue: mocks.playQueue }),
}));

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("SmartMixSessionCard", () => {
  beforeEach(async () => {
    mocks.playQueue.mockClear();
    const { useSmartMixStore } = await import("@/store/smartMixStore");
    const { usePlaylistGroupStore } = await import("@/store/playlistGroupStore");
    useSmartMixStore.setState({ currentSession: null, lastInput: null });
    usePlaylistGroupStore.setState({ groups: [], currentGroupId: null });
    localStorage.clear();
  });

  it("announces session status when a mix is started and played", async () => {
    vi.setSystemTime(new Date("2026-05-20T00:00:00.000Z"));
    const { SmartMixSessionCard } = await import("./SmartMixSessionCard");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<SmartMixSessionCard />);
    });

    const startButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("排一组")
    );

    await act(async () => {
      startButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const status = container.querySelector('p[role="status"]');
    expect(status?.textContent).toContain("从《Midnight City》排出了 3 首");
    expect(container.textContent).toContain("Midnight City");
    expect(container.textContent).toContain("A Real Hero");

    const playButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("播放这一组")
    );

    await act(async () => {
      playButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(status?.textContent).toContain("正在放这 3 首");
    expect(mocks.playQueue).toHaveBeenCalledWith(expect.any(Array), 0);

    await act(async () => {
      root.unmount();
    });
  });

  it("announces when an existing mix is regenerated", async () => {
    vi.setSystemTime(new Date("2026-05-20T00:00:00.000Z"));
    const { SmartMixSessionCard } = await import("./SmartMixSessionCard");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<SmartMixSessionCard />);
    });

    const startButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("排一组")
    );

    await act(async () => {
      startButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const regenerateButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("换一组")
    );

    await act(async () => {
      regenerateButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const status = container.querySelector('p[role="status"]');
    expect(status?.textContent).toContain("换了一组，3 首");

    await act(async () => {
      root.unmount();
    });
  });

  it("saves the current mix as a custom playlist", async () => {
    vi.setSystemTime(new Date("2026-05-20T00:00:00.000Z"));
    const { SmartMixSessionCard } = await import("./SmartMixSessionCard");
    const { usePlaylistGroupStore } = await import("@/store/playlistGroupStore");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<SmartMixSessionCard />);
    });

    const startButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("排一组")
    );

    await act(async () => {
      startButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const saveButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("存成歌单")
    );

    await act(async () => {
      saveButton?.click();
    });

    const status = container.querySelector('p[role="status"]');
    const savedGroup = usePlaylistGroupStore
      .getState()
      .groups.find((group) => group.name.includes("Midnight City"));

    expect(status?.textContent).toContain("已存成歌单「从《Midnight City》排的」，3 首");
    expect(savedGroup?.type).toBe("custom");
    expect(savedGroup?.songs.map((song) => song.id)).toEqual(["seed", "track-3", "track-2"]);

    await act(async () => {
      root.unmount();
    });
  });

  it("挑一种走法、按 Alt 加方向键，都能换先后；第一种走法里开头那首不动", async () => {
    const { SmartMixSessionCard } = await import("./SmartMixSessionCard");
    const { useSmartMixStore } = await import("@/store/smartMixStore");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const order = () => useSmartMixStore.getState().currentSession?.songs.map(({ id }) => id);
    const click = (label: string) =>
      act(async () =>
        Array.from(container.querySelectorAll("button"))
          .find((button) => button.textContent === label)!
          .click()
      );
    await act(async () => root.render(<SmartMixSessionCard />));
    await click("排一组");
    await click("越来越有劲");
    expect(order()).toEqual(["seed", "track-2", "track-3"]);
    await click("越来越安静");
    expect(order()).toEqual(["seed", "track-3", "track-2"]);

    const first = container.querySelector('[data-mix-id="seed"]')!;
    await act(async () => {
      first.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true })
      );
    });
    expect(order()).toEqual(["track-3", "seed", "track-2"]);
    await act(async () => root.unmount());
  });
});
