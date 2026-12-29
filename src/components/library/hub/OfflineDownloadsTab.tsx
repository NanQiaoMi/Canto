"use client";

import React, { useState, useEffect } from "react";
import { Waiting } from "@/components/paper/Waiting";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { useAudioStore } from "@/store/audioStore";
import { formatStorageBytes } from "@/store/useStorageAnalyticsStore";
import {
  Download,
  Play,
  Pause,
  Trash2,
  CheckCircle2,
  RotateCw,
  FolderDown,
  Pin,
  Sliders,
  XCircle,
  Search,
} from "lucide-react";
import { Song } from "@/types/song";

export const OfflineDownloadsTab: React.FC = () => {
  const tasks = useOfflineDownloadStore((state) => state.tasks);
  const activeCount = useOfflineDownloadStore((state) => state.activeCount);
  const concurrencyLimit = useOfflineDownloadStore((state) => state.concurrencyLimit);
  const totalSpeedFormatted = useOfflineDownloadStore((state) => state.totalSpeedFormatted);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const isLoadingRecords = useOfflineDownloadStore((state) => state.isLoadingRecords);
  const setConcurrency = useOfflineDownloadStore((state) => state.setConcurrency);
  const pauseDownload = useOfflineDownloadStore((state) => state.pauseDownload);
  const resumeDownload = useOfflineDownloadStore((state) => state.resumeDownload);
  const cancelDownload = useOfflineDownloadStore((state) => state.cancelDownload);
  const pauseAll = useOfflineDownloadStore((state) => state.pauseAll);
  const resumeAll = useOfflineDownloadStore((state) => state.resumeAll);
  const clearCompleted = useOfflineDownloadStore((state) => state.clearCompleted);
  const clearAllTasks = useOfflineDownloadStore((state) => state.clearAllTasks);
  const clearFailedOrPausedTasks = useOfflineDownloadStore(
    (state) => state.clearFailedOrPausedTasks
  );
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);
  const deleteOfflineSong = useOfflineDownloadStore((state) => state.deleteOfflineSong);
  const clearAllOffline = useOfflineDownloadStore((state) => state.clearAllOffline);
  const togglePinSong = useOfflineDownloadStore((state) => state.togglePinSong);
  const exportSongAsFile = useOfflineDownloadStore((state) => state.exportSongAsFile);

  const playSong = useAudioStore((state) => state.playSong);
  const [offlineSearch, setOfflineSearch] = useState("");
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadOfflineRecords();
  }, [loadOfflineRecords]);

  const taskList = Object.values(tasks).sort((a, b) => b.addedAt - a.addedAt);
  const activeTasks = taskList.filter(
    (t) =>
      t.status === "downloading" ||
      t.status === "pending" ||
      t.status === "paused" ||
      t.status === "error"
  );

  const filteredOffline = offlineRecords.filter((rec) => {
    if (!offlineSearch) return true;
    const q = offlineSearch.toLowerCase();
    return (
      (rec.title && rec.title.toLowerCase().includes(q)) ||
      (rec.artist && rec.artist.toLowerCase().includes(q)) ||
      (rec.album && rec.album.toLowerCase().includes(q))
    );
  });

  const handleExport = async (song: Song) => {
    setExportFeedback(`正在导出「${song.title}」至系统本地文件...`);
    const ok = await exportSongAsFile(song);
    if (ok) {
      setExportFeedback(`已导出「${song.title}」`);
    } else {
      setExportFeedback("导出失败，请检查文件权限");
    }
    setTimeout(() => setExportFeedback(null), 3000);
  };

  return (
    <div className="space-y-6 animate-fade-in select-none">
      {/* 顶部下载控制台与速度仪表 */}
      <div className="p-5 bg-surface-content border border-line flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-ink/[0.07] border border-line flex items-center justify-center text-fg shrink-0">
            <Download className={`w-6 h-6 ${activeCount > 0 ? "animate-bounce" : ""}`} />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-body font-bold text-fg tracking-tight">离线下载</h3>
              <span className="text-caption tabular-nums px-2 py-0.5 bg-ink/[0.07] text-fg font-bold border border-line">
                {activeCount > 0 ? `下载中 ${activeCount}` : "就绪空闲"}
              </span>
            </div>
            <p className="text-caption text-fg-tertiary tabular-nums mt-0.5 flex items-center gap-2">
              <span>
                当前瞬时速率: <strong className="text-fg font-bold">{totalSpeedFormatted}</strong>
              </span>
              <span>·</span>
              <span>队列中: {taskList.length} 个任务</span>
            </p>
          </div>
        </div>

        {/* 快捷批量控制按钮组与并发调节 */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* 并发数调节 */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-ink/[0.05] border border-line text-caption text-fg">
            <Sliders className="w-3.5 h-3.5 text-fg-tertiary" />
            <span className="text-fg-secondary text-caption">并发:</span>
            <select
              value={concurrencyLimit}
              onChange={(e) => setConcurrency(Number(e.target.value))}
              className="bg-transparent text-fg font-bold tabular-nums text-caption focus:outline-none cursor-pointer"
            >
              <option value="1" className="bg-surface-float text-fg">
                1 线程
              </option>
              <option value="2" className="bg-surface-float text-fg">
                2 线程
              </option>
              <option value="3" className="bg-surface-float text-fg">
                3 线程
              </option>
              <option value="4" className="bg-surface-float text-fg">
                4 线程
              </option>
              <option value="5" className="bg-surface-float text-fg">
                5 线程
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={resumeAll}
            className="px-3.5 py-1.5 bg-ink text-paper hover:bg-ink/85 text-caption font-semibold transition-all cursor-pointer"
          >
            全部开始
          </button>

          <button
            type="button"
            onClick={pauseAll}
            className="px-3 py-1.5 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg text-caption font-semibold border border-line transition-all cursor-pointer"
          >
            全部暂停
          </button>

          <button
            type="button"
            onClick={clearCompleted}
            className="px-3 py-1.5 bg-surface-content hover:bg-ink/[0.06] text-fg-secondary hover:text-fg text-caption font-medium border border-line transition-all cursor-pointer"
            title="移除所有已下载完成的任务"
          >
            清空完成项
          </button>

          <button
            type="button"
            onClick={clearFailedOrPausedTasks}
            className="px-3 py-1.5 bg-surface-content hover:bg-ink/[0.06] text-fg-secondary hover:text-fg border border-line text-caption font-medium transition-all cursor-pointer"
            title="移除所有暂停与失败的任务"
          >
            清空暂停/失败
          </button>

          <button
            type="button"
            onClick={clearAllTasks}
            className="px-3 py-1.5 bg-danger/10 hover:bg-danger/10 text-danger border border-danger/40 text-caption font-semibold transition-all cursor-pointer"
            title="强制取消并清空整个下载队列"
          >
            清空全部任务
          </button>
        </div>
      </div>

      {exportFeedback && (
        <div className="p-3 bg-ink/[0.07] border border-line text-caption text-fg text-center font-medium animate-fade-in">
          {exportFeedback}
        </div>
      )}

      {/* 模块 1: 正在下载队列 (Active / Pending Tasks) */}
      {taskList.length > 0 && (
        <div className="p-5 bg-surface-content border border-line space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-caption font-bold text-fg tracking-tight flex items-center gap-1.5">
              <Download className="w-4 h-4 text-info" />
              下载任务队列 ({taskList.length} 个任务，其中 {activeCount} 个正在传输)
            </h4>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearAllTasks}
                className="px-2.5 py-1 bg-danger/10 hover:bg-danger/10 text-danger text-caption font-semibold border border-danger/40 transition-all cursor-pointer"
              >
                一键清空全部
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
            {activeTasks.map((t) => {
              const isDownloading = t.status === "downloading";
              const isPaused = t.status === "paused";
              const isError = t.status === "error";

              return (
                <div
                  key={t.id}
                  className="p-3 bg-surface-content border border-line hover:border-line transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 overflow-hidden bg-ink/[0.07] border border-line shrink-0">
                        <img
                          src={t.song.cover || "/default-cover.svg"}
                          alt={t.song.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-caption font-semibold text-fg truncate leading-tight flex items-center gap-1.5">
                          {t.song.title}
                          <span className="text-caption px-1.5 py-0.2 bg-info/10 text-info tabular-nums">
                            {t.quality === "lossless" ? "FLAC 无损" : "320K"}
                          </span>
                        </p>
                        <p className="text-caption text-fg-tertiary truncate mt-0.5">
                          {t.song.artist} · {t.speedFormatted}
                        </p>
                      </div>
                    </div>

                    {/* Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isDownloading ? (
                        <button
                          type="button"
                          onClick={() => pauseDownload(t.id)}
                          className="p-1.5 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg transition-all cursor-pointer"
                          title="暂停"
                        >
                          <Pause className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => resumeDownload(t.id)}
                          className="p-1.5 bg-ink/[0.07] hover:bg-ink/[0.06] text-fg transition-all cursor-pointer"
                          title="开始/重试"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => cancelDownload(t.id)}
                        className="p-1.5 bg-surface-content hover:bg-danger/10 text-fg-tertiary hover:text-danger transition-all cursor-pointer"
                        title="取消任务"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-ink/[0.12] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isError ? "bg-danger" : isPaused ? "bg-warning" : "bg-info"
                      }`}
                      style={{ width: `${t.progress}%` }}
                    />
                  </div>

                  {isError && t.error && (
                    <p className="text-caption text-danger tabular-nums truncate">
                      错误: {t.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 模块 2: 已离线本地曲库管理器 (Downloaded Songs & Storage Manager) */}
      <div className="p-5 bg-surface-content border border-line space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-success" />
            <h4 className="text-caption font-bold text-fg tracking-tight">
              已离线缓存曲库 ({offlineRecords.length} 首 · 纯离线秒播)
            </h4>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-fg-tertiary absolute left-3" />
              <input
                type="text"
                placeholder="搜索已离线歌曲..."
                value={offlineSearch}
                onChange={(e) => setOfflineSearch(e.target.value)}
                className="w-full sm:w-52 bg-ink/[0.07] border border-line pl-8 pr-3 py-1.5 text-caption text-fg placeholder:text-fg-tertiary focus:outline-none focus:border-success/40 transition-all"
              />
            </div>

            <button
              type="button"
              onClick={clearAllOffline}
              className="px-3 py-1.5 bg-danger/10 hover:bg-danger/10 text-danger border border-danger/40 text-caption font-semibold transition-all cursor-pointer shrink-0"
            >
              清空离线
            </button>
          </div>
        </div>

        {/* 已离线列表 */}
        {filteredOffline.length > 0 ? (
          <div data-list className="max-h-96 overflow-y-auto space-y-1.5 pr-2 custom-scrollbar">
            {filteredOffline.map((record, idx) => {
              const songItem: Song = {
                id: record.songId,
                title: record.title,
                artist: record.artist,
                album: record.album,
                duration: record.duration,
                cover: record.cover,
                lyrics: record.lyrics,
                translationLyrics: record.translationLyrics,
                audioUrl: `offline://${record.songId}`,
                source: record.source || "offline",
              };

              return (
                <div
                  key={record.songId || idx}
                  data-list-row
                  className="flex items-center justify-between p-2.5 bg-surface-content hover:bg-ink/[0.06] border border-line hover:border-line transition-all group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-caption tabular-nums text-fg-tertiary w-5 text-right shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-10 h-10 overflow-hidden bg-surface-content border border-line shrink-0">
                      <img
                        src={record.cover || "/default-cover.svg"}
                        alt={record.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-caption font-semibold text-fg truncate leading-tight flex items-center gap-1.5">
                        {record.title}
                        {record.isPinned && (
                          <Pin className="w-3 h-3 text-info fill-info shrink-0" />
                        )}
                      </p>
                      <p className="text-caption text-fg-tertiary truncate mt-0.5 tabular-nums">
                        {record.artist} · {formatStorageBytes(record.fileSize)} ·{" "}
                        {record.quality.toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePinSong(record.songId)}
                      className={`p-1.5 border transition-all cursor-pointer ${
                        record.isPinned
                          ? "bg-info/10 text-info border-info/40"
                          : "bg-surface-content hover:bg-ink/[0.06] text-fg-tertiary hover:text-fg border-line"
                      }`}
                      title={record.isPinned ? "已锁定 (防自动清理)" : "锁定此歌曲"}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport(songItem)}
                      className="p-1.5 bg-ink/[0.07] hover:bg-ink hover:text-paper text-fg transition-all cursor-pointer"
                      title="导出为本地文件 (.flac / .mp3)"
                    >
                      <FolderDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      data-row-main
                      onClick={() => playSong(songItem)}
                      className="p-1.5 bg-ink/[0.07] hover:bg-ink hover:text-paper text-fg transition-all cursor-pointer"
                      title="离线秒播"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteOfflineSong(record.songId)}
                      className="p-1.5 bg-surface-content hover:bg-danger/10 text-fg-tertiary hover:text-danger transition-all cursor-pointer"
                      title="删除离线缓存"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center text-fg-tertiary text-caption">
            {isLoadingRecords ? (
              <Waiting className="justify-center">正在读取离线的歌</Waiting>
            ) : (
              "暂无已下载离线的歌曲，在云端歌单或单曲中点击「离线下载」即可高速存入本地。"
            )}
          </div>
        )}
      </div>
    </div>
  );
};
