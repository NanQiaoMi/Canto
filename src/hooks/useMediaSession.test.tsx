import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMediaSession } from "./useMediaSession";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";

const session: { metadata: MediaMetadataInit | null; setActionHandler: () => void } = {
  metadata: null,
  setActionHandler: () => undefined,
};

function Host() {
  useMediaSession();
  return null;
}

describe("系统的播放控件", () => {
  let root: Root;
  const show = async (song: Partial<Song>) => {
    usePlayerStore.setState({ currentSong: { id: "a", ...song } as Song });
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Host />));
  };

  beforeEach(() => {
    session.metadata = null;
    Object.defineProperty(navigator, "mediaSession", { configurable: true, value: session });
    vi.stubGlobal(
      "MediaMetadata",
      class {
        constructor(init: MediaMetadataInit) {
          Object.assign(this, init);
        }
      }
    );
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    usePlayerStore.setState({ currentSong: null });
    Reflect.deleteProperty(navigator, "mediaSession");
    vi.unstubAllGlobals();
  });

  it("没有歌名写「未知歌曲」，没有专辑就空着", async () => {
    await show({ title: "", artist: "" });
    expect(session.metadata).toMatchObject({ title: "未知歌曲", artist: "未知歌手", album: "" });
  });

  it("导入时补的占位专辑名不拿出来", async () => {
    await show({ title: "稻香", artist: "周杰伦", album: "Unknown Album" });
    expect(session.metadata).toMatchObject({ title: "稻香", album: "" });
  });

  it("有专辑就照写", async () => {
    await show({ title: "稻香", artist: "周杰伦", album: "魔杰座" });
    expect(session.metadata).toMatchObject({ album: "魔杰座" });
  });
});
