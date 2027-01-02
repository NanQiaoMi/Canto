import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pauseWhenAway, setPauseWhenAway } from "@/lib/playback/pauseWhenAway";
import { usePauseWhenAway } from "./usePauseWhenAway";

const mocks = vi.hoisted(() => ({ isPlaying: false, toggle: vi.fn() }));
vi.mock("@/lib/playback/playbackClock", () => ({
  getPlaybackClockSnapshot: () => ({ isPlaying: mocks.isPlaying }),
}));
vi.mock("@/domain/playback/playbackCommands", () => ({
  playbackCommands: {
    togglePlayback: ({ target }: { target: boolean }) => {
      mocks.toggle(target);
      mocks.isPlaying = target;
    },
  },
}));

let root: Root;
const Probe = () => {
  usePauseWhenAway();
  return null;
};
const show = (state: "hidden" | "visible") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};

beforeEach(async () => {
  localStorage.clear();
  mocks.toggle.mockClear();
  mocks.isPlaying = true;
  pauseWhenAway.set(false);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe("离开页面时暂停", () => {
  it("默认不停", () => {
    show("hidden");
    expect(mocks.toggle).not.toHaveBeenCalled();
  });

  it("打开以后离开就停，回来接着放；刷新后还记得", async () => {
    act(() => void setPauseWhenAway(true));
    show("hidden");
    show("visible");
    expect(mocks.toggle.mock.calls).toEqual([[false], [true]]);
    act(() => root.unmount());
    pauseWhenAway.set(false);
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Probe />));
    expect(pauseWhenAway.get()).toBe(true);
  });

  it("离开前自己停的，回来不会忽然响起来", () => {
    act(() => void setPauseWhenAway(true));
    mocks.isPlaying = false;
    show("hidden");
    show("visible");
    expect(mocks.toggle).not.toHaveBeenCalled();
  });
});
