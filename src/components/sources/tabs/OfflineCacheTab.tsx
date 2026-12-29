"use client";

import React, { useState, useCallback, useMemo } from "react";
import { Waiting } from "@/components/paper/Waiting";
import { useNetworkAudioCache } from "@/hooks/useNetworkAudioCache";
import {
  getAllCachedAudioMeta,
  readCacheLimitGb,
  type CachedNetworkAudioMeta,
} from "@/services/networkAudioCache";
import { useAudioStore } from "@/store/audioStore";
import { ErrorBanner } from "@/components/ui/settings";
import { EmptyState } from "@/components/shared/Glass/EmptyState";
import { Button } from "@/components/ui/base";

/**
 * 离线缓存页不接外壳的 loading/error：那是「音源配置同步」的状态，
 * 与本页要读的 IndexedDB 缓存列表是两回事。本页的加载与失败全部由 loadSongs 自己管，
 * 否则会出现「音源同步失败 → 离线缓存页也报错」这种张冠李戴的提示。
 */
export function OfflineCacheTab() {
  const { stats, clearAllCache, deleteSongCache, refreshStats } = useNetworkAudioCache();
  const playSong = useAudioStore((state) => state.playSong);
  const [cachedSongs, setCachedSongs] = useState<CachedNetworkAudioMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const loadSongs = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const list = await getAllCachedAudioMeta();
      setCachedSongs(list.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt));
    } catch (e) {
      // 以前这里静默吞掉异常并置空列表，读失败看起来就像「缓存被清空了」。
      // 现在保留上一次已知的列表，只把失败原因挂到横幅上交给用户决定是否重试。
      setLoadError(e instanceof Error ? e.message : "没能读出缓存");
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    // 挂载时拉取曲库列表（调用外部接口）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSongs();
  }, [loadSongs]);

  const filteredSongs = useMemo(() => {
    if (!searchQuery.trim()) return cachedSongs;
    const q = searchQuery.toLowerCase();
    return cachedSongs.filter(
      (s) =>
        (s.title && s.title.toLowerCase().includes(q)) ||
        (s.artist && s.artist.toLowerCase().includes(q))
    );
  }, [cachedSongs, searchQuery]);

  const handleDelete = async (songId: string, source: string) => {
    await deleteSongCache(songId, source);
    await loadSongs();
  };

  const handleClearAll = async () => {
    if (window.confirm("清空所有缓存的歌？下次播放会重新下载。")) {
      await clearAllCache();
      await loadSongs();
    }
  };

  const handlePlaySong = (item: CachedNetworkAudioMeta) => {
    const src = item.source || "netease";
    playSong({
      id: item.songId,
      title: item.title || "未知歌曲",
      artist: item.artist || "未知歌手",
      album: item.album,
      duration: item.duration || 0,
      cover: item.cover,
      source: src,
      audioUrl: `cached://${src}/${item.songId}`,
    });
  };

  // 非阻断错误横幅：读失败时挂在列表容器之上，不遮挡上一次已读到的缓存数据。
  const errorBanner = loadError ? (
    <ErrorBanner message={loadError} onRetry={() => void loadSongs()} />
  ) : null;

  return (
    <>
      <div className="space-y-4">
        <p className="text-subhead text-fg-secondary">
          网上的歌放过一次就会存在这台电脑上，下次直接放。已存 {stats.count} 首，占{" "}
          {stats.totalSizeMB} MB，最多用 {readCacheLimitGb()} GB，满了先清掉最久没听的。
        </p>

        {/* Action Header & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1">
            <input
              type="text"
              placeholder="搜索已缓存的歌名或歌手..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:max-w-xs bg-surface-content border border-line rounded-control px-3 py-1.5 text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 focus-visible:border-emphasis/50"
            />
            <Button
              variant="secondary"
              onClick={() => {
                refreshStats();
                loadSongs();
              }}
            >
              刷新
            </Button>
          </div>

          {stats.count > 0 && (
            <Button variant="danger" onClick={handleClearAll} className="self-end sm:self-auto">
              全部清空
            </Button>
          )}
        </div>

        {/* Cached Songs List：三态分派（优先级 读取中 > 横幅 + （失败/空态 | 列表））。
            顶部统计卡保留在上方，仅替换列表区。
            错误不再阻断：横幅挂在列表容器之上，不遮挡本地已缓存数据。 */}
        {errorBanner}
        <div className="border-t border-line">
          {isLoading ? (
            <Waiting className="py-6 text-subhead text-fg-tertiary">正在读取缓存</Waiting>
          ) : cachedSongs.length === 0 && loadError ? (
            // 读失败时不再冒充「还没有缓存」——那是把故障说成了空库。
            <div className="py-6 text-subhead text-fg-tertiary">
              没能读出缓存，点上面的「重试」再来一次
            </div>
          ) : cachedSongs.length === 0 ? (
            <EmptyState title="还没有缓存的歌曲" description="放一首网上的歌，放完就会存在这里" />
          ) : filteredSongs.length === 0 ? (
            <div className="py-6 text-subhead text-fg-tertiary">没有匹配的缓存歌曲</div>
          ) : (
            <div className="divide-y divide-line">
              {filteredSongs.map((item) => {
                const sizeMB = item.fileSize ? (item.fileSize / 1024 / 1024).toFixed(1) : "0.0";
                const cachedTimeStr = item.cachedAt
                  ? new Date(item.cachedAt).toLocaleDateString()
                  : "未知时间";
                const displaySource = (item.source || "NET").toUpperCase();
                const displayFormat = item.fileType?.split("/")[1]?.toUpperCase() || "MP3";

                return (
                  <div
                    key={item.cacheKey || `${item.source || "cache"}:${item.songId}`}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Button
                        variant="secondary"
                        onClick={() => handlePlaySong(item)}
                        className="shrink-0"
                      >
                        播放
                      </Button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-subhead font-medium text-fg truncate">
                            {item.title || "未知曲目"}
                          </span>
                        </div>
                        <div className="text-body text-fg-tertiary truncate mt-0.5">
                          {item.artist || "未知歌手"}，{displayFormat}，{sizeMB} MB，来自
                          {displaySource}，{cachedTimeStr} 存下
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="danger"
                        onClick={() => handleDelete(item.songId, item.source || "")}
                      >
                        删除
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
