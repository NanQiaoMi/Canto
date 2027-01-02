import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const mocks = vi.hoisted(() => ({ render: vi.fn(), resolve: vi.fn(), play: vi.fn() }));
vi.mock("@/lib/audio/audioSource", () => ({ resolveAudioSourceBlob: mocks.resolve }));
vi.mock("@/lib/audio/crossfadeRenderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/crossfadeRenderer")>()),
  loadSongEdge: async () => ({ duration: 12 }),
  readPeaks: () => Array(36).fill(0.5),
  renderCrossfade: mocks.render,
}));
vi.mock("@/hooks/usePreviewPlayer", () => ({
  usePreviewPlayer: () => ({ playingKey: null, seconds: 0, play: mocks.play, stop: vi.fn() }),
}));
import { CrossfadeStage } from "./CrossfadeStage";

const song = (id: string): Song => ({ id, title: id, artist: "", duration: 12, source: "local" });

describe("CrossfadeStage", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onDuration = vi.fn();
  const show = () =>
    act(async () => {
      root.render(
        <CrossfadeStage
          from={song("甲")}
          to={song("乙")}
          duration={5}
          curveType="linear"
          active
          onDuration={onDuration}
        />
      );
    });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolve.mockResolvedValue({ blob: new Blob() });
    mocks.render.mockResolvedValue(new Blob());
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("drags to change the overlap, never longer than the shorter song, and plays on release", async () => {
    await show();
    const join = container.querySelector<HTMLElement>("[data-join]")!;
    join.getBoundingClientRect = () => ({ width: 440 }) as DOMRect;
    const point = (type: string, clientX: number) =>
      act(async () => {
        join.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, button: 0 }));
      });
    await point("pointerdown", 300);
    await point("pointermove", 280);
    expect(container.textContent).toContain("叠 7 秒");
    expect(onDuration).not.toHaveBeenCalled();
    await point("pointermove", 0);
    expect(container.textContent).toContain("叠 12 秒");
    await point("pointerup", 0);
    expect(onDuration).toHaveBeenCalledWith(12);
    expect(mocks.render.mock.calls[0][2]).toMatchObject({ durationSeconds: 12, leadSeconds: 4 });
    expect(mocks.play).toHaveBeenCalledTimes(1);
  });

  it("says so when a song cannot be read", async () => {
    mocks.resolve.mockRejectedValue(new Error("文件不在了"));
    await show();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("文件不在了");
  });
});
