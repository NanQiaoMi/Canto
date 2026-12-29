"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useAudioStore } from "@/store/audioStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { showUndo } from "@/store/actions/undoActions";
import {
  LIBRARY_PLAYLIST_ID,
  readSavedPlaylists,
  withLibraryPlaylist,
  writeSavedPlaylists,
} from "@/lib/library/savedPlaylists";
import { resyncPlaylist } from "@/store/actions/playlistImportActions";
import { useUserAccountStore } from "@/store/userAccountStore";
import { PlaylistImportSheet } from "./PlaylistImportSheet";
import {
  PLAYLISTS_RESTORED,
  putPlaylistBack,
  putSongsBack,
  restorePlaylists,
} from "@/lib/library/playlistUndo";
import { PLAYLIST_PLATFORM_NAMES, type PlaylistPlatform } from "@/lib/playlists/platforms";
import { Playlist, Song } from "@/types/song";
import {
  Plus,
  Play,
  Download,
  Trash2,
  Search,
  CheckSquare,
  Square,
  FileSpreadsheet,
  FileCode,
} from "lucide-react";

const NO_SONGS: Song[] = [];

export const PlaylistHubTab: React.FC = () => {
  const librarySongs = usePlaylistStore(selectSongs);
  const playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const accountPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const isSongOffline = useOfflineDownloadStore((state) => state.isSongOffline);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);

  useEffect(() => {
    loadOfflineRecords();
  }, [loadOfflineRecords]);

  const offlineSongs = useMemo<Song[]>(() => {
    return (offlineRecords || []).map((r) => ({
      id: r.songId,
      title: r.title || "离线曲目",
      artist: r.artist || "未知歌手",
      album: r.album || "离线母带",
      duration: r.duration || 240,
      cover: r.cover || "/default-cover.svg",
      lyrics: r.lyrics,
      translationLyrics: r.translationLyrics,
      source: r.source || "offline",
      audioUrl: `offline://${r.songId}`,
      format: (r as { format?: string }).format,
    }));
  }, [offlineRecords]);

  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    withLibraryPlaylist(readSavedPlaylists())
  );

  const allPlaylists = useMemo<Playlist[]>(() => {
    // 「全部曲库」跟着曲库走；以前存的是一份旧副本，导入新歌后还停在示例歌上
    const list: Playlist[] = playlists.map((item) =>
      item.id === LIBRARY_PLAYLIST_ID
        ? { ...item, songs: librarySongs, cover: librarySongs[0]?.cover || item.cover }
        : item
    );
    if (offlineSongs.length > 0) {
      const exists = list.some((p) => p.id === "offline-downloads-vault");
      if (!exists) {
        list.splice(1, 0, {
          id: "offline-downloads-vault",
          title: "离线下载曲库",
          cover:
            offlineSongs[0]?.cover && offlineSongs[0]?.cover !== "/default-cover.svg"
              ? offlineSongs[0].cover
              : "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&h=800&fit=crop",
          songs: offlineSongs,
          // 展示用的合成歌单，createdAt 只能取当前时刻；仅用于渲染，不落盘
          // eslint-disable-next-line react-hooks/purity
          createdAt: Date.now(),
        });
      }
    }
    return list;
  }, [playlists, offlineSongs, librarySongs]);

  const [activePlaylistId, setActivePlaylistId] = useState<string>(
    playlists[0]?.id || "default-favorites"
  );
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [isResyncing, setIsResyncing] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // 导入、撤销都直接改存着的那份，听到后重读
  useEffect(() => {
    const reload = () => setPlaylists(withLibraryPlaylist(readSavedPlaylists()));
    window.addEventListener(PLAYLISTS_RESTORED, reload);
    return () => window.removeEventListener(PLAYLISTS_RESTORED, reload);
  }, []);

  // 登录后在账号里发现、但还没导入的歌单
  const waiting = accountPlaylists.filter(
    (found) =>
      !playlists.some(({ origin }) => origin?.platform === found.source && origin.id === found.id)
  );

  const handleResync = async (origin: NonNullable<Playlist["origin"]>) => {
    setIsResyncing(true);
    try {
      const { title, saved } = await resyncPlaylist(origin);
      setActionFeedback(`「${title}」更新好了，现在 ${saved} 首`);
    } catch (error) {
      setActionFeedback(`没更新成：${error instanceof Error ? error.message : "网络不通"}`);
    }
    setIsResyncing(false);
    setTimeout(() => setActionFeedback(null), 4000);
  };

  // Persist playlists to localStorage
  const savePlaylists = (newLists: Playlist[]) => {
    const persistable = newLists.filter((p) => p.id !== "offline-downloads-vault");
    setPlaylists(persistable);
    const saved = writeSavedPlaylists(
      persistable.map((p) => (p.id === LIBRARY_PLAYLIST_ID ? { ...p, songs: [] } : p))
    );
    if (!saved) setActionFeedback("浏览器里存不下了，这次的改动刷新后会丢，先删掉几张不用的歌单");
  };

  const createPlaylist = (name: string) => {
    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      title: name,
      cover: "/default-cover.svg",
      songs: [],
      createdAt: Date.now(),
    };
    const next = [...playlists, newPl];
    savePlaylists(next);
    setActivePlaylistId(newPl.id);
  };

  const deletePlaylist = (id: string) => {
    if (id === "offline-downloads-vault" || id === "default-favorites") return;
    const index = playlists.findIndex((p: Playlist) => p.id === id);
    const removed = playlists[index];
    if (!removed) return;
    const next = playlists.filter((p: Playlist) => p.id !== id);
    savePlaylists(next);
    showUndo(`已删除歌单「${removed.title}」`, () => {
      restorePlaylists((lists) => putPlaylistBack(lists, removed, index));
      if (activePlaylistId === id) setActivePlaylistId(id);
    });
    if (activePlaylistId === id && next.length > 0) {
      setActivePlaylistId(next[0].id);
    }
  };

  const removeSongFromPlaylist = (playlistId: string, songId: string) => {
    if (playlistId === "offline-downloads-vault" || playlistId === LIBRARY_PLAYLIST_ID) return;
    const next = playlists.map((p: Playlist) => {
      if (p.id !== playlistId) return p;
      return {
        ...p,
        songs: p.songs.filter((s: Song) => s.id !== songId),
      };
    });
    savePlaylists(next);
    const playlist = playlists.find((p: Playlist) => p.id === playlistId);
    const removed = (playlist?.songs ?? [])
      .map((song, index) => ({ song, index }))
      .filter(({ song }) => song.id === songId);
    if (!playlist || removed.length === 0) return;
    showUndo(`已从「${playlist.title}」移除《${removed[0].song.title}》`, () => {
      restorePlaylists((lists) => putSongsBack(lists, playlistId, removed));
    });
  };

  const activePlaylist =
    allPlaylists.find((p: Playlist) => p.id === activePlaylistId) || allPlaylists[0];
  // 存着的歌单不带大封面，从曲库里借
  const playlistSongs = useKnownCovers(activePlaylist?.songs ?? NO_SONGS);

  const filteredSongs = playlistSongs.filter((s: Song) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.title && s.title.toLowerCase().includes(q)) ||
      (s.artist && s.artist.toLowerCase().includes(q)) ||
      (s.album && s.album.toLowerCase().includes(q))
    );
  });

  const handleCreate = () => {
    if (!newPlaylistName.trim()) return;
    createPlaylist(newPlaylistName.trim());
    setNewPlaylistName("");
    setShowCreateModal(false);
    setActionFeedback("已创建新歌单");
    setTimeout(() => setActionFeedback(null), 2500);
  };

  const handleToggleSelectAll = () => {
    if (selectedSongIds.size === filteredSongs.length) {
      setSelectedSongIds(new Set());
    } else {
      setSelectedSongIds(new Set(filteredSongs.map((s: Song) => String(s.id))));
    }
  };

  const handleToggleSelectSong = (id: string) => {
    const next = new Set(selectedSongIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedSongIds(next);
  };

  const handleBatchDownload = () => {
    const targetSongs = filteredSongs.filter((s: Song) => selectedSongIds.has(String(s.id)));
    if (targetSongs.length === 0) return;
    addBatchDownloads(targetSongs);
    setActionFeedback(`已将选中的 ${targetSongs.length} 首歌曲加入离线下载队列`);
    setSelectedSongIds(new Set());
    setTimeout(() => setActionFeedback(null), 3000);
  };

  // Export Playlist formats
  const handleExportM3U = () => {
    if (!activePlaylist) return;
    let content = "#EXTM3U\n";
    activePlaylist.songs.forEach((s: Song) => {
      content += `#EXTINF:${Math.round(s.duration || 0)},${s.artist} - ${s.title}\n`;
      content += `${s.audioUrl || ""}\n`;
    });

    const blob = new Blob([content], { type: "audio/x-mpegurl;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePlaylist.title || "playlist"}.m3u8`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setActionFeedback("已导出 M3U8 播放列表文件");
    setTimeout(() => setActionFeedback(null), 2500);
  };

  const handleExportCSV = () => {
    if (!activePlaylist) return;
    let csv = "序号,歌曲名,歌手,专辑,时长(秒),音源平台\n";
    activePlaylist.songs.forEach((s: Song, i: number) => {
      csv += `${i + 1},"${(s.title || "").replace(/"/g, '""')}","${(s.artist || "").replace(/"/g, '""')}","${(s.album || "").replace(/"/g, '""')}",${Math.round(s.duration || 0)},"${s.source || "online"}"\n`;
    });

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePlaylist.title || "playlist"}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setActionFeedback("已导出 CSV 歌单清单");
    setTimeout(() => setActionFeedback(null), 2500);
  };

  useEffect(() => {
    if (!showCreateModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowCreateModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showCreateModal]);

  return (
    <div className="space-y-6 animate-fade-in select-none">
      {/* 顶部标题与新建歌单 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-subhead text-fg-tertiary">
            {waiting.length > 0
              ? `账号里有 ${waiting.length} 张歌单还没导入`
              : "自己建的歌单，和从账号或分享链接导入的歌单"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="flex min-h-[44px] items-center gap-1.5 border-2 border-ink px-4 text-body font-bold text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Plus className="h-4 w-4" />
            新建歌单
          </button>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="min-h-[44px] bg-ink px-5 text-body font-bold text-paper transition-colors hover:bg-ink/85"
          >
            导入歌单
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div className="p-3 bg-ink/[0.07] border border-line text-caption text-fg text-center font-medium animate-fade-in">
          {actionFeedback}
        </div>
      )}

      {/* 歌单管理主区域 (左侧歌单选择器 + 右侧歌单曲目明细) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 左侧歌单列表 (4 栅格) */}
        <div className="lg:col-span-4 p-4 bg-surface-content border border-line space-y-2">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-caption font-bold text-fg-secondary">
              所有歌单 ({allPlaylists.length})
            </span>
          </div>

          <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
            {allPlaylists.map((pl: Playlist) => {
              const isActive = pl.id === activePlaylistId;
              const count = pl.songs ? pl.songs.length : 0;
              const isOfflineVault = pl.id === "offline-downloads-vault";

              return (
                <div
                  key={pl.id}
                  onClick={() => {
                    setActivePlaylistId(pl.id);
                    setSelectedSongIds(new Set());
                  }}
                  className={`flex items-center justify-between p-2.5 border transition-all cursor-pointer group ${
                    isActive
                      ? "border-transparent border-l-4 border-l-spot bg-ink/[0.07] text-fg"
                      : "border-transparent text-fg-secondary hover:bg-ink/[0.06] hover:text-fg"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 overflow-hidden bg-ink/[0.07] border border-line shrink-0">
                      <img
                        src={pl.cover || "/default-cover.svg"}
                        alt={pl.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-caption font-bold truncate leading-tight">
                          {pl.title || "未命名歌单"}
                        </p>
                        {isOfflineVault && (
                          <span className="text-caption tabular-nums px-1 py-0.2 bg-info/10 text-info border border-info/40">
                            母带
                          </span>
                        )}
                      </div>
                      <p className="text-caption text-fg-tertiary truncate mt-0.5">
                        {count} 首曲目{isOfflineVault ? "，本地沙盒" : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 ">
                    {pl.id !== "default-favorites" && pl.id !== "offline-downloads-vault" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePlaylist(pl.id);
                        }}
                        className="p-1.5 hover:bg-danger/10 text-fg-tertiary hover:text-danger transition-colors"
                        title="删除歌单"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 右侧歌单曲目明细 (8 栅格) */}
        <div className="lg:col-span-8 p-5 bg-surface-content border border-line space-y-4">
          {activePlaylist ? (
            <>
              {/* 歌单头部信息与快捷工具条 */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 overflow-hidden bg-ink/[0.07] border border-line shrink-0">
                    <img
                      src={activePlaylist.cover || "/default-cover.svg"}
                      alt={activePlaylist.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-fg leading-tight truncate">
                      {activePlaylist.title}
                    </h4>
                    <p className="text-caption text-fg-tertiary truncate mt-1">
                      {playlistSongs.length} 首
                      {activePlaylist.origin &&
                        `，来自${PLAYLIST_PLATFORM_NAMES[activePlaylist.origin.platform as PlaylistPlatform] ?? "平台"}`}
                    </p>
                  </div>
                </div>

                {/* 歌单全局操作按钮 */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (playlistSongs.length > 0) playQueue(playlistSongs, 0);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-ink text-paper font-bold text-caption hover:bg-ink/85 transition-all cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>播放全部</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (playlistSongs.length > 0) {
                        addBatchDownloads(playlistSongs);
                        setActionFeedback(`正在批量下载歌单（共 ${playlistSongs.length} 首）`);
                        setTimeout(() => setActionFeedback(null), 3000);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 border border-ink text-fg hover:bg-ink/[0.06] text-caption font-semibold transition-all cursor-pointer"
                    title="整单批量离线下载"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>整单离线</span>
                  </button>

                  {activePlaylist.origin && (
                    <button
                      type="button"
                      disabled={isResyncing}
                      onClick={() => activePlaylist.origin && handleResync(activePlaylist.origin)}
                      className="border border-ink px-3.5 py-1.5 text-caption font-semibold text-fg transition-colors hover:bg-ink/[0.06] disabled:opacity-50"
                    >
                      {isResyncing ? "正在更新" : "更新"}
                    </button>
                  )}

                  {/* 导出菜单 */}
                  <button
                    type="button"
                    onClick={handleExportM3U}
                    className="p-2 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg transition-all cursor-pointer"
                    title="导出 M3U8 播放列表"
                  >
                    <FileCode className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="p-2 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg transition-all cursor-pointer"
                    title="导出 CSV 歌曲清单"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 搜索与多选工具条 */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="flex items-center gap-1.5 text-caption text-fg-secondary hover:text-fg font-medium transition-colors cursor-pointer"
                >
                  {selectedSongIds.size === filteredSongs.length && filteredSongs.length > 0 ? (
                    <CheckSquare className="w-4 h-4 text-info" />
                  ) : (
                    <Square className="w-4 h-4 text-fg-tertiary" />
                  )}
                  <span>
                    全选 ({selectedSongIds.size}/{filteredSongs.length})
                  </span>
                </button>

                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-fg-tertiary absolute left-3" />
                  <input
                    type="text"
                    placeholder="在歌单内快速过滤..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-48 sm:w-56 bg-ink/[0.07] border border-line pl-8 pr-3 py-1 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus:border-info/40 transition-all"
                  />
                </div>
              </div>

              {/* 曲目列表 */}
              <div data-list className="max-h-80 overflow-y-auto space-y-1.5 pr-2 custom-scrollbar">
                {filteredSongs.length > 0 ? (
                  filteredSongs.map((song: Song, idx: number) => {
                    const isSelected = selectedSongIds.has(String(song.id));
                    const isOffline = isSongOffline(song.id);

                    return (
                      <div
                        key={song.id || idx}
                        data-list-row
                        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 58px" }}
                        className={`flex items-center justify-between p-2.5 border transition-all ${
                          isSelected
                            ? "bg-info/10 border-info/40"
                            : "bg-surface-content hover:bg-ink/[0.06] border-line"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleSelectSong(String(song.id))}
                            className="cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-info" />
                            ) : (
                              <Square className="w-4 h-4 text-fg-tertiary" />
                            )}
                          </button>

                          <div className="w-9 h-9 overflow-hidden bg-surface-content border border-line shrink-0">
                            <img
                              src={song.cover || "/default-cover.svg"}
                              alt={song.title}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="min-w-0">
                            <p className="text-caption font-semibold text-fg truncate leading-tight flex items-center gap-1.5">
                              {song.title}
                              {isOffline && (
                                <span className="text-caption px-1.5 py-0.2 bg-success/10 text-success tabular-nums">
                                  已离线
                                </span>
                              )}
                            </p>
                            <p className="text-caption text-fg-tertiary truncate mt-0.5">
                              {song.artist}，{song.album || "没有专辑名"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-row-main
                            onClick={() => playSong(song)}
                            className="grid min-h-[44px] min-w-[44px] place-items-center text-fg-secondary transition-colors hover:bg-ink/[0.06] hover:text-fg"
                            title="试听"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>

                          {activePlaylist.id !== LIBRARY_PLAYLIST_ID && (
                            <button
                              type="button"
                              onClick={() => removeSongFromPlaylist(activePlaylist.id, song.id)}
                              className="p-1.5 hover:bg-danger/10 text-fg-tertiary hover:text-danger transition-colors cursor-pointer"
                              title="从歌单移除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-fg-tertiary text-caption">
                    歌单内暂无曲目，可从「云端曲库」或「本地音乐」添加歌曲。
                  </div>
                )}
              </div>

              {/* 浮动批量操作 Dock (当选中曲目时出现) */}
              {selectedSongIds.size > 0 && (
                <div className="p-3 bg-info/10 border border-info/40 flex items-center justify-between gap-3 animate-fade-in">
                  <span className="text-caption text-fg font-medium">
                    已选中 <strong className="text-info">{selectedSongIds.size}</strong> 首歌曲
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBatchDownload}
                      className="px-3 py-1.5 bg-emphasis text-emphasis-contrast font-bold text-caption hover:bg-emphasis/90 transition-all cursor-pointer"
                    >
                      批量离线下载
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedSongIds(new Set())}
                      className="px-2.5 py-1.5 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg-secondary text-caption transition-all cursor-pointer"
                    >
                      取消选择
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-fg-tertiary text-caption">
              请在左侧选择或新建一个歌单开始管理。
            </div>
          )}
        </div>
      </div>

      <PlaylistImportSheet
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        saved={playlists}
        onImported={setActivePlaylistId}
      />
      {/* 开着导入页时按 Esc 只关这一页 */}
      {showImport && <span data-library-layer hidden />}

      {/* 新建歌单 Modal 弹窗 */}
      {showCreateModal && (
        <div
          data-library-layer=""
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-fade-in"
        >
          <div className="w-full max-w-sm p-6 bg-surface-float border border-line shadow-float space-y-4">
            <h4 className="text-body font-bold text-fg tracking-tight flex items-center gap-2">
              <Plus className="w-4 h-4 text-info" />
              创建新自建歌单
            </h4>

            <input
              type="text"
              placeholder="请输入歌单标题（如：夜间散步精选）..."
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              className="w-full bg-ink/[0.07] border border-line px-4 py-2.5 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus:border-info"
              autoFocus
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-surface-content hover:bg-ink/[0.06] text-fg-secondary text-caption transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleCreate}
                className="px-4 py-2 bg-emphasis hover:bg-emphasis/90 text-emphasis-contrast font-bold text-caption transition-all"
              >
                立即创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
