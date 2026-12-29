"use client";

import React, { useState, useMemo } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import { useOfflineCache } from "@/hooks/useOfflineCache";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";

const TABS = [
  ["all", "全部歌曲"],
  ["cached", "已缓存"],
] as const;

interface OfflineCachePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OfflineCachePanel: React.FC<OfflineCachePanelProps> = ({ isOpen, onClose }) => {
  const {
    cacheStatus: _cacheStatus,
    isLoading,
    isCaching,
    cacheSong,
    removeCachedSong,
    isSongCached,
    getCacheStats,
    formatSize,
    clearAllCache,
    cacheAllSongs,
  } = useOfflineCache();
  usePanelBusy(Boolean(isCaching));

  const songs = usePlaylistStore(selectSongs);
  const [activeTab, setActiveTab] = useState<"all" | "cached">("all");

  const stats = useMemo(() => getCacheStats(), [getCacheStats]);

  const filteredSongs = useMemo(() => {
    if (activeTab === "cached") {
      return songs.filter((song) => isSongCached(song.id));
    }
    return songs;
  }, [songs, activeTab, isSongCached]);

  const listed = useKnownCovers(filteredSongs);

  const handleCacheAll = async () => {
    await cacheAllSongs();
  };

  const handleClearAll = async () => {
    if (confirm(`清空缓存的 ${stats.totalCached} 首？导入的歌不会动。`)) {
      await clearAllCache();
    }
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="离线缓存"
      width={620}
      actions={
        <>
          <Word onClick={handleCacheAll} disabled={isLoading || songs.length === 0}>
            {isLoading ? "正在缓存" : "缓存全部"}
          </Word>
          {stats.totalCached > 0 && <Word onClick={handleClearAll}>清空</Word>}
        </>
      }
    >
      <p className={sheetStyles.sub}>
        {stats.totalCached > 0
          ? `已缓存 ${stats.totalCached} 首，占 ${formatSize(stats.totalSize)}`
          : "缓存之后，没有网络也能放。"}
      </p>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="缓存范围" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>
      {listed.length === 0 ? (
        <p className="py-4 text-soft">
          {activeTab === "cached"
            ? "还没有缓存的歌，到「全部歌曲」里挑几首。"
            : "曲库里还没有歌，先导入音乐。"}
        </p>
      ) : (
        <VirtualList
          items={listed}
          itemHeight={70}
          getItemKey={(song) => song.id}
          className="custom-scrollbar min-h-0 flex-1 pr-3"
          renderItem={(song) => (
            <SongRow
              song={song}
              title={song.title}
              note={formatArtist(song.artist) + (isSongCached(song.id) ? "，已缓存" : "")}
              cover={song.cover}
              meta={
                isSongCached(song.id) ? (
                  <Word onClick={() => removeCachedSong(song.id)}>移除缓存</Word>
                ) : song.audioUrl?.startsWith("stored://") ? (
                  "本来就在这台电脑上"
                ) : (
                  <Word onClick={() => cacheSong(song)} disabled={isCaching === song.id}>
                    {isCaching === song.id ? "正在缓存" : "缓存"}
                  </Word>
                )
              }
            />
          )}
        />
      )}
    </SideSheet>
  );
};
