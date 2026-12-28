"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePlaylistStore } from "@/store/playlistStore";
import {
  selectImportSongs,
  selectRemoveSong,
  selectSongs,
} from "@/store/selectors/playlistSelectors";
import { Song } from "@/types/song";
import { generateSongId } from "@/utils/songValidation";
import {
  saveMusicFile,
  getAllStoredMusicInfo,
  deleteStoredMusic,
  clearAllStoredMusic,
  type StoredMusic,
  type StoredMusicInfo,
} from "@/services/localMusicStorage";
import { useGradualCount } from "@/hooks/useGradualCount";
import { associateLyricsWithAudioFiles } from "@/services/lyricsService";
import Image from "next/image";
import { Trash2 } from "lucide-react";

import type { MediaTagResult } from "jsmediatags";
import { DIRECTORY_INPUT_PROPS } from "./directoryInputProps";
import { readAudioDuration } from "@/utils/audioDuration";
import { createPlaceholderCover } from "@/utils/placeholderCover";
import { storedMusicToSong } from "@/utils/storedMusicToSong";
import {
  buildImportBatchSummary,
  createDuplicateDetector,
  formatDuplicateOriginReason,
  formatImportSummaryLine,
  type ImportBatchSummary,
  type ImportItemResult,
} from "@/lib/library/importSummary";

// Supported audio formats
const SUPPORTED_AUDIO_FORMATS = [".mp3", ".wav", ".flac", ".aac", ".ogg", ".m4a", ".wma", ".opus"];
const DEFAULT_COVER_SRC = "/default-cover.svg";

interface ProcessingFile {
  file: File;
  status: "pending" | "processing" | "done" | "duplicate" | "error";
  error?: string;
  detail?: string;
}

interface LocalMusicManagerProps {
  /** 拖到曲库页任意位置的文件，由外层转交 */
  droppedFiles?: File[] | null;
  onDropHandled?: () => void;
}

export const LocalMusicManager: React.FC<LocalMusicManagerProps> = ({
  droppedFiles,
  onDropHandled,
}) => {
  const removeSong = usePlaylistStore(selectRemoveSong);
  const importSongs = usePlaylistStore(selectImportSongs);
  const playlistSongs = usePlaylistStore(selectSongs);
  const [localSongs, setLocalSongs] = useState<Song[]>([]);
  const rowCount = useGradualCount(localSongs.length);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingFiles, setProcessingFiles] = useState<ProcessingFile[]>([]);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [importError, setImportError] = useState<string | null>(null);
  const [lastImportSummary, setLastImportSummary] = useState<ImportBatchSummary | null>(null);
  const [showSkippedDuplicates, setShowSkippedDuplicates] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const autoCloseTimerRef = useRef<number | null>(null);

  const loadStoredMusic = useCallback(async () => {
    setIsLoading(true);
    try {
      const stored = await getAllStoredMusicInfo();
      const songList: Song[] = stored.map(storedMusicToSong);

      setLocalSongs(songList);

      // Also add to playlist store if not already there
      const existingIds = new Set(playlistSongs.map((s) => s.id));
      const newSongs = songList.filter((s) => !existingIds.has(s.id));
      if (newSongs.length > 0) {
        importSongs(newSongs);
      }
    } catch (error) {
      console.error("Error loading stored music:", error);
    } finally {
      setIsLoading(false);
    }
  }, [importSongs, playlistSongs]);

  // Load stored music on mount
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadStoredMusic();
    }, 0);

    return () => {
      window.clearTimeout(timeout);
      if (autoCloseTimerRef.current !== null) {
        window.clearTimeout(autoCloseTimerRef.current);
        autoCloseTimerRef.current = null;
      }
    };
  }, [loadStoredMusic]);

  const isSupportedAudioFile = (file: File): boolean => {
    const extension = "." + file.name.split(".").pop()?.toLowerCase();
    return SUPPORTED_AUDIO_FORMATS.includes(extension);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const extractMetadata = async (
    file: File
  ): Promise<{ title: string; artist: string; album: string; cover?: string }> => {
    const fileName = file.name.replace(/\.[^/.]+$/, "");
    const parts = fileName.split(/\s*[-–—]\s*/);

    const defaultResult = {
      title: parts.length >= 2 ? parts[1].trim() : fileName.trim(),
      artist: parts.length >= 2 ? parts[0].trim() : "未知艺术家",
      album: "未知专辑",
    };

    let jsmediatags: (typeof import("jsmediatags"))["default"];
    try {
      // S4-1: load on demand so jsmediatags stays out of the initial route chunk.
      ({ default: jsmediatags } = await import("jsmediatags"));
    } catch (error) {
      console.warn("[LocalMusicManager] jsmediatags 加载失败，降级文件名解析", error);
      return defaultResult;
    }

    return new Promise((resolve) => {
      jsmediatags.read(file, {
        onSuccess: async (tag: MediaTagResult) => {
          const tags = tag.tags || {};
          let coverData: string | undefined;

          if (tags.picture) {
            const { data, format } = tags.picture;
            const byteArray = new Uint8Array(data);
            // Convert to base64 for persistent storage (safe for large arrays)
            let binary = "";
            for (let i = 0; i < byteArray.length; i++) {
              binary += String.fromCharCode(byteArray[i]);
            }
            const base64 = btoa(binary);
            coverData = `data:${format};base64,${base64}`;
          }

          resolve({
            title: tags.title || defaultResult.title,
            artist: tags.artist || defaultResult.artist,
            album: tags.album || defaultResult.album,
            cover: coverData,
          });
        },
        onError: () => resolve(defaultResult),
      });
    });
  };

  const fileToArrayBuffer = (file: File): Promise<ArrayBuffer> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error || new Error("读取文件失败"));
      reader.readAsArrayBuffer(file);
    });
  };

  const processFile = async (
    file: File,
    normalizedDuration: number,
    lyricsContent?: string
  ): Promise<StoredMusic> => {
    const [metadata, fileData] = await Promise.all([
      extractMetadata(file),
      fileToArrayBuffer(file),
    ]);

    const id = generateSongId();

    return {
      id,
      fileData,
      fileType: file.type || "audio/mpeg",
      fileName: file.name,
      fileSize: file.size,
      title: metadata.title,
      artist: metadata.artist,
      album: metadata.album,
      duration: normalizedDuration,
      coverData: metadata.cover,
      lyrics: lyricsContent,
      addedAt: Date.now(),
    };
  };

  const handleFiles = async (files: File[]) => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }

    const audioFiles = files.filter(isSupportedAudioFile);
    if (files.length === 0) {
      setImportError(null);
      return;
    }

    if (audioFiles.length === 0) {
      const visibleNames = files
        .slice(0, 3)
        .map((file) => file.name)
        .join(", ");
      const moreCount = files.length > 3 ? ` 等 ${files.length} 个文件` : "";
      setImportError(`未找到支持的音频文件${visibleNames ? `：${visibleNames}${moreCount}` : ""}`);
      return;
    }

    setImportError(null);
    setLastImportSummary(null);
    setShowSkippedDuplicates(false);
    setProcessingFiles(audioFiles.map((f) => ({ file: f, status: "pending" })));
    setShowProcessModal(true);
    setIsProcessing(true);

    let existingRecords: StoredMusicInfo[] = [];
    try {
      existingRecords = await getAllStoredMusicInfo();
    } catch (error) {
      console.warn("[LocalMusicManager] 读取已有本地曲库失败，跳过历史查重", error);
    }
    const duplicateDetector = createDuplicateDetector(existingRecords);

    // Associate lyrics files with audio files
    let lyricsAssociations: Map<string, string> = new Map();
    try {
      lyricsAssociations = await associateLyricsWithAudioFiles(audioFiles, files);
    } catch (error) {
      console.warn("Failed to associate lyrics files:", error);
    }

    const batchResults: ImportItemResult[] = [];
    const importedSongs: Song[] = [];

    for (let i = 0; i < audioFiles.length; i++) {
      const file = audioFiles[i];

      setProcessingFiles((prev) =>
        prev.map((pf, idx) => (idx === i ? { ...pf, status: "processing" } : pf))
      );

      if (file.size === 0) {
        const reason = "文件为空";
        setProcessingFiles((prev) =>
          prev.map((pf, idx) => (idx === i ? { ...pf, status: "error", error: reason } : pf))
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "failed",
          reason,
        });
        continue;
      }

      let rawDuration: number;
      try {
        rawDuration = await readAudioDuration(file);
      } catch (error) {
        const reason =
          error instanceof Error && error.message ? error.message : "音频文件损坏或格式不受支持";
        setProcessingFiles((prev) =>
          prev.map((pf, idx) => (idx === i ? { ...pf, status: "error", error: reason } : pf))
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "failed",
          reason,
        });
        continue;
      }

      const normalizedDuration = Math.round(rawDuration) || 180;
      const fingerprint = {
        fileName: file.name,
        fileSize: file.size,
        duration: normalizedDuration,
      };
      const duplicateCheck = duplicateDetector.check(fingerprint);

      if (duplicateCheck.isDuplicate) {
        const reason = formatDuplicateOriginReason(duplicateCheck.origin);
        setProcessingFiles((prev) =>
          prev.map((pf, idx) =>
            idx === i ? { ...pf, status: "duplicate", detail: `重复已跳过（${reason}）` } : pf
          )
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "duplicate",
          reason,
          duplicateOrigin: duplicateCheck.origin,
        });
        continue;
      }

      // Get associated lyrics content if available
      const lyricsContent = lyricsAssociations.get(file.name);

      let storedMusic: StoredMusic;
      try {
        storedMusic = await processFile(file, normalizedDuration, lyricsContent);
      } catch (error) {
        console.error("Error processing file:", file.name, error);
        const reason = error instanceof Error && error.message ? error.message : "处理失败";
        setProcessingFiles((prev) =>
          prev.map((pf, idx) => (idx === i ? { ...pf, status: "error", error: reason } : pf))
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "failed",
          reason,
        });
        continue;
      }

      try {
        // Save to IndexedDB
        await saveMusicFile(storedMusic);

        // Create song object
        const song: Song = {
          id: storedMusic.id,
          title: storedMusic.title,
          artist: storedMusic.artist,
          album: storedMusic.album,
          cover:
            storedMusic.coverData || createPlaceholderCover(storedMusic.title, storedMusic.artist),
          audioUrl: `stored://${storedMusic.id}`,
          lyrics: lyricsContent,
          duration: storedMusic.duration,
          source: "local",
          format: storedMusic.fileName.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase(),
        };

        importedSongs.push(song);
        duplicateDetector.recordImported(fingerprint);

        setProcessingFiles((prev) =>
          prev.map((pf, idx) => (idx === i ? { ...pf, status: "done" } : pf))
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "succeeded",
        });
      } catch (error) {
        console.error("Error saving file:", error);
        const reason =
          error instanceof Error && error.message ? `保存失败：${error.message}` : "保存失败";
        setProcessingFiles((prev) =>
          prev.map((pf, idx) => (idx === i ? { ...pf, status: "error", error: reason } : pf))
        );
        batchResults.push({
          fileName: file.name,
          fileSize: file.size,
          status: "failed",
          reason,
        });
      }
    }

    const summary = buildImportBatchSummary(batchResults);
    setLastImportSummary(summary);
    setShowSkippedDuplicates(summary.duplicates > 0 && summary.duplicates <= 5);
    setIsProcessing(false);

    // 整批只更新一次曲库：曲库每变一次，本面板和存储统计都会把 IndexedDB 里的音频全部重读一遍，
    // 逐首更新会让导入越来越慢。更新后由上面的 effect 重新加载本地列表。
    if (importedSongs.length > 0) {
      importSongs(importedSongs);
    }

    // Auto close modal only when all files succeeded cleanly
    if (summary.failed === 0 && summary.duplicates === 0) {
      autoCloseTimerRef.current = window.setTimeout(() => {
        setShowProcessModal(false);
        setProcessingFiles([]);
        autoCloseTimerRef.current = null;
      }, 1500);
    }
  };

  const handleFilesRef = useRef(handleFiles);
  useEffect(() => {
    handleFilesRef.current = handleFiles;
  });
  useEffect(() => {
    if (!droppedFiles) return;
    const timer = window.setTimeout(() => {
      void handleFilesRef.current(droppedFiles).finally(() => onDropHandled?.());
    }, 0);
    return () => window.clearTimeout(timer);
  }, [droppedFiles, onDropHandled]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await handleFiles(files);

    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
  };

  const handleDelete = async (songId: string) => {
    if (confirm("确定要删除这首本地音乐吗？")) {
      try {
        await deleteStoredMusic(songId);
        removeSong(songId);
        await loadStoredMusic();
      } catch (error) {
        console.error("Error deleting music:", error);
      }
    }
  };

  const handleClearAll = async () => {
    if (confirm(`确定要清空所有 ${localSongs.length} 首本地音乐吗？`)) {
      try {
        await clearAllStoredMusic();
        localSongs.forEach((song) => removeSong(song.id));
        setLocalSongs([]);
      } catch (error) {
        console.error("Error clearing music:", error);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-subhead text-soft">
          选择文件，或者直接拖到这个页面。支持 MP3、WAV、FLAC、AAC、OGG、M4A、WMA、OPUS。
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="bg-ink px-6 py-3 text-subhead font-bold text-paper hover:bg-ink/85"
          >
            选择文件
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="border-2 border-ink px-6 py-3 text-subhead font-bold text-ink hover:bg-ink/[0.06]"
          >
            选择文件夹
          </button>
        </div>

        {importError && (
          <div className="mt-4 border border-danger/40 bg-danger/10 px-4 py-3 text-body text-danger">
            {importError}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".mp3,.wav,.flac,.aac,.ogg,.m4a,.wma,.opus"
          onChange={handleFileSelect}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          {...DIRECTORY_INPUT_PROPS}
          multiple
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      {/* Batch Import Summary */}
      {lastImportSummary && (
        <div
          role="status"
          aria-live="polite"
          data-testid="import-batch-summary"
          className="rounded-card border border-line bg-surface-content p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-body font-medium text-fg">
                导入完成：{formatImportSummaryLine(lastImportSummary)}
              </p>
              <p className="text-caption text-fg-tertiary">
                共处理 {lastImportSummary.total} 个音频文件
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLastImportSummary(null)}
              className="rounded-control px-2.5 py-1 text-caption text-fg-secondary hover:text-fg transition-colors"
            >
              关闭
            </button>
          </div>

          {lastImportSummary.failedFiles.length > 0 && (
            <div className="space-y-1.5 border-t border-line pt-3">
              <p className="text-caption font-medium text-danger">
                失败文件（{lastImportSummary.failedFiles.length}）
              </p>
              <ul className="space-y-1 max-h-32 overflow-y-auto custom-scrollbar">
                {lastImportSummary.failedFiles.map((item, idx) => (
                  <li
                    key={`${item.fileName}-${idx}`}
                    className="flex items-baseline justify-between gap-2 text-caption"
                  >
                    <span className="text-fg truncate">{item.fileName}</span>
                    <span className="text-danger flex-shrink-0">{item.reason || "处理失败"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {lastImportSummary.duplicateFiles.length > 0 && (
            <div className="space-y-1.5 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-medium text-warning">
                  重复已跳过（{lastImportSummary.duplicateFiles.length}）
                </p>
                <button
                  type="button"
                  aria-expanded={showSkippedDuplicates}
                  onClick={() => setShowSkippedDuplicates((prev) => !prev)}
                  className="text-caption text-fg-secondary hover:text-fg transition-colors"
                >
                  {showSkippedDuplicates ? "收起列表" : "展开列表"}
                </button>
              </div>
              {showSkippedDuplicates && (
                <ul className="space-y-1 max-h-32 overflow-y-auto custom-scrollbar">
                  {lastImportSummary.duplicateFiles.map((item, idx) => (
                    <li
                      key={`${item.fileName}-${idx}`}
                      className="flex items-baseline justify-between gap-2 text-caption"
                    >
                      <span className="text-fg-secondary truncate">{item.fileName}</span>
                      <span className="text-fg-tertiary flex-shrink-0">
                        {item.reason || "已在曲库中"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="flex justify-between items-center">
        <div className="text-fg-secondary">
          本地音乐库: <span className="text-fg font-medium">{localSongs.length}</span> 首
          {isLoading && <span className="text-fg-tertiary ml-2">(加载中...)</span>}
        </div>
        {localSongs.length > 0 && (
          <button
            onClick={handleClearAll}
            className="text-danger hover:text-danger text-body transition-colors"
          >
            清空全部
          </button>
        )}
      </div>

      {/* Song List */}
      <div>
        {isLoading ? (
          <div className="text-center py-12 text-fg-tertiary">
            <div className="w-8 h-8 border-2 border-line-strong border-t-ink rounded-full animate-spin mx-auto mb-4" />
            <p>正在加载本地音乐...</p>
          </div>
        ) : (
          localSongs.slice(0, rowCount).map((song) => (
            <div
              key={song.id}
              className="flex items-center gap-4 border-t border-line py-2 [contain-intrinsic-size:auto_61px] [content-visibility:auto] hover:bg-ink/[0.06]"
            >
              <div className="relative h-11 w-11 shrink-0">
                <Image
                  src={song.cover || DEFAULT_COVER_SRC}
                  alt=""
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-subhead font-bold text-fg">{song.title}</h2>
                <p className="truncate text-body text-fg-tertiary">{song.artist}</p>
              </div>
              <span className="text-body tabular-nums text-fg-tertiary">
                {Math.floor(song.duration / 60)}:{(song.duration % 60).toString().padStart(2, "0")}
              </span>
              <button
                type="button"
                aria-label={`删除 ${song.title}`}
                title="删除"
                onClick={() => handleDelete(song.id)}
                className="p-2 text-fg-tertiary hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}

        {!isLoading && localSongs.length === 0 && (
          <div className="border-t border-line py-12 text-fg-tertiary">
            <p className="text-title font-bold text-fg">暂无本地音乐</p>
            <p className="text-body mt-1">导入音乐文件开始构建您的音乐库</p>
            <p className="text-body mt-1">音乐将保存在浏览器本地存储中</p>
          </div>
        )}
      </div>

      {/* Processing Modal */}
      <AnimatePresence>
        {showProcessModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-surface-float p-6 max-w-md w-full mx-4 border border-line"
            >
              <h3 className="text-xl font-semibold text-fg mb-4">导入音乐</h3>

              <div className="space-y-2 mb-4 max-h-60 overflow-y-auto custom-scrollbar min-h-0">
                {processingFiles.map((pf, index) => (
                  <div key={index} className="flex items-center gap-3 p-2 bg-surface-content">
                    {pf.status === "pending" && (
                      <div className="w-5 h-5 rounded-full border-2 border-line" />
                    )}
                    {pf.status === "processing" && (
                      <div className="w-5 h-5 border-2 border-line-strong border-t-transparent rounded-full animate-spin" />
                    )}
                    {pf.status === "done" && (
                      <svg
                        className="w-5 h-5 text-success"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    )}
                    {pf.status === "duplicate" && (
                      <svg
                        className="w-5 h-5 text-warning flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                    )}
                    {pf.status === "error" && (
                      <svg
                        className="w-5 h-5 text-danger flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-fg text-body truncate">{pf.file.name}</p>
                      <p className="text-fg-tertiary text-caption">
                        {formatFileSize(pf.file.size)}
                        {pf.status === "duplicate" && pf.detail ? ` · ${pf.detail}` : ""}
                        {pf.status === "error" && pf.error ? ` · ${pf.error}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {!isProcessing && lastImportSummary && (
                <p className="text-caption text-fg-secondary mb-3">
                  {formatImportSummaryLine(lastImportSummary)}
                </p>
              )}

              {!isProcessing && (
                <button
                  onClick={() => {
                    setShowProcessModal(false);
                    setProcessingFiles([]);
                  }}
                  className="w-full px-4 py-2 bg-emphasis hover:bg-ink/85 text-emphasis-contrast transition-colors"
                >
                  完成
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
