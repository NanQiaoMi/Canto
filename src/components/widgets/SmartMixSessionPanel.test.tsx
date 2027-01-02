import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const songs: Song[] = ["a", "b", "c", "d", "e", "f", "g"].map((id, index) => ({
  id,
  title: `Song ${id}`,
  artist: `Artist ${index % 3}`,
  duration: 180,
  source: "local",
}));

const mocks = vi.hoisted(() => ({ playQueue: vi.fn() }));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: React.ReactNode }) => <div>{children}</div> },
}));

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: Song[] }) => unknown) => selector({ songs }),
}));

vi.mock("@/store/actions/candidateActions", () => ({
  getRecentSongIds: () => [],
  getSongFeel: () => ({}),
  getSongLevel: () => ({ kind: "none", level: null }),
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

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  mocks.playQueue.mockClear();
  localStorage.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container?.remove();
  container = null;
});

describe("SmartMixSessionPanel (merged 智能混音 panel)", () => {
  it("shows the seeded session and the quick random row in one panel", async () => {
    const onClose = vi.fn();
    const { SmartMixSessionPanel } = await import("./SmartMixSessionPanel");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(<SmartMixSessionPanel isOpen onClose={onClose} />);
    });

    expect(container.textContent).toContain("智能混音");
    expect(container.textContent).toContain("随手来一组");

    const fivePick = Array.from(container.querySelectorAll("button")).find(
      (el) => el.textContent === "5 首"
    );
    await act(async () => fivePick!.click());

    expect(mocks.playQueue).toHaveBeenCalledTimes(1);
    const [queued, startIndex] = mocks.playQueue.mock.calls[0];
    expect(startIndex).toBe(0);
    expect(queued).toHaveLength(5);
    expect(new Set((queued as Song[]).map((s) => s.id)).size).toBe(5);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
