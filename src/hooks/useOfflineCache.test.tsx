import "fake-indexeddb/auto";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { getStoredMusicIds, saveMusicFile } from "@/services/localMusicStorage";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { useOfflineCache } from "./useOfflineCache";

const song = (id: string, audioUrl: string) =>
  ({ id, title: id, artist: "a", album: "", duration: 1, audioUrl }) as Song;

describe("离线缓存", () => {
  it("导入的歌不算缓存：不计数，单首移除和清空都不碰它的文件", async () => {
    for (const id of ["mine", "online"]) {
      await saveMusicFile({
        ...song(id, ""),
        album: "",
        fileData: new ArrayBuffer(10),
        fileType: "audio/mpeg",
        fileName: id,
        addedAt: 1,
      });
    }
    usePlaylistStore.setState({
      songs: [song("mine", "stored://mine"), song("online", "https://x.test/a.mp3")],
    });
    let cache!: ReturnType<typeof useOfflineCache>;
    const Probe = () => {
      cache = useOfflineCache();
      return null;
    };
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Probe />));
    await vi.waitFor(() => expect(cache.getCacheStats().cachedSongs).toEqual(["online"]));

    await act(async () => {
      expect(await cache.removeCachedSong("mine")).toBe(false);
      await cache.clearAllCache();
    });
    expect([...(await getStoredMusicIds())]).toEqual(["mine"]);
    await act(async () => root.unmount());
  });

  it("一口气存几首，每一首都记得；没有网上地址的不去存", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("bad")
          ? new Response(null, { status: 404 })
          : new Response(new ArrayBuffer(10), { headers: { "Content-Type": "audio/mpeg" } })
      )
    );
    usePlaylistStore.setState({
      songs: [
        song("one", "https://x.test/1.mp3"),
        song("two", "https://x.test/2.mp3"),
        song("bad", "https://x.test/bad.mp3"),
        song("later", ""),
        song("offline", "offline://offline"),
      ],
    });
    let cache!: ReturnType<typeof useOfflineCache>;
    const Probe = () => {
      cache = useOfflineCache();
      return null;
    };
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Probe />));
    await act(async () => {
      expect(await cache.cacheAllSongs()).toEqual({ success: 2, failed: 1 });
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(cache.getCacheStats().cachedSongs.sort()).toEqual(["one", "two"]);
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
