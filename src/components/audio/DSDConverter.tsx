"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  useDSDProcessingStore,
  DSDRate,
  DSDTask,
  formatDSDRate,
  getDSDRateFromFormat,
} from "@/store/dsdProcessingStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { DSD_FILE_ACCEPT, readDSDHeader } from "@/lib/audio/dsdFile";
import { resolveDSDSourceBlob } from "@/lib/audio/dsdSource";
import { runTrackCuttingWorkerTask } from "@/lib/audio/trackCutting";
import { AudioWorkerPool, createAudioWorkerPool } from "@/lib/audio/workerPool";
import type { Song } from "@/types/song";
import { motion, AnimatePresence } from "framer-motion";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import {
  Cpu,
  Trash2,
  CheckCircle,
  XCircle,
  Loader2,
  Download,
  FileAudio,
  Upload,
  Zap,
} from "lucide-react";

/** Picked files by task `songId`. Tasks live in memory only, so a reload clears both together. */
const sourceFiles = new Map<string, File>();
let pickedFileCount = 0;

interface DSDConverterProps {
  isOpen: boolean;
  onClose: () => void;
}

type DSDSongOption = Pick<Song, "id" | "title" | "artist" | "audioUrl"> & {
  format: string;
  sourceRate: DSDRate;
};

const DSDConverter: React.FC<DSDConverterProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const settings = useDSDProcessingStore((state) => state.settings);
  const tasks = useDSDProcessingStore((state) => state.tasks);
  const totalProcessed = useDSDProcessingStore((state) => state.totalProcessed);
  const totalFailed = useDSDProcessingStore((state) => state.totalFailed);
  const setSettings = useDSDProcessingStore((state) => state.setSettings);
  const addTask = useDSDProcessingStore((state) => state.addTask);
  const updateTaskProgress = useDSDProcessingStore((state) => state.updateTaskProgress);
  const updateTaskStatus = useDSDProcessingStore((state) => state.updateTaskStatus);
  const removeTask = useDSDProcessingStore((state) => state.removeTask);
  const clearCompletedTasks = useDSDProcessingStore((state) => state.clearCompletedTasks);
  const incrementProcessed = useDSDProcessingStore((state) => state.incrementProcessed);
  const incrementFailed = useDSDProcessingStore((state) => state.incrementFailed);
  const reportUsage = useStatsAchievementsStore((state) => state.reportProToolsUsage);

  const [selectedSongs, setSelectedSongs] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"select" | "queue" | "settings">("select");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  usePanelBusy(isRunning);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const poolRef = useRef<AudioWorkerPool | null>(null);
  const cancelledRef = useRef(false);

  const dsdSongs = useMemo<DSDSongOption[]>(() => {
    return songs.flatMap((song) => {
      const format = song.format || "";
      const lowerFormat = format.toLowerCase();
      const detectedRate = getDSDRateFromFormat(format);
      const isDSD =
        detectedRate ||
        lowerFormat.includes("dsd") ||
        lowerFormat.includes("dsf") ||
        lowerFormat.includes("dff");

      if (!isDSD) {
        return [];
      }

      return [
        {
          id: song.id,
          title: song.title,
          artist: song.artist,
          audioUrl: song.audioUrl,
          format: format || "DSD",
          sourceRate: detectedRate || "dsd64",
        },
      ];
    });
  }, [songs]);

  useEffect(() => {
    if (!isOpen) return;
    return () => {
      cancelledRef.current = true;
      poolRef.current?.terminateAll();
      poolRef.current = null;
    };
  }, [isOpen]);

  const handleFilesPicked = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length === 0) return;

      const rejected: string[] = [];
      for (const file of files) {
        const header = await readDSDHeader(file);
        if (!header) {
          rejected.push(file.name);
          continue;
        }
        pickedFileCount += 1;
        const sourceId = `file-${pickedFileCount}`;
        sourceFiles.set(sourceId, file);
        addTask(sourceId, file.name.replace(/\.[^.]+$/, ""), header.rate);
      }

      setFeedback(
        rejected.length > 0 ? `不是有效的 DSF / DFF 文件，已跳过：${rejected.join("、")}` : null
      );
      if (rejected.length < files.length) setActiveTab("queue");
    },
    [addTask]
  );

  const toggleSongSelection = useCallback((songId: string) => {
    setSelectedSongs((prev) => {
      const next = new Set(prev);
      if (next.has(songId)) {
        next.delete(songId);
      } else {
        next.add(songId);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedSongs(new Set(dsdSongs.map((s) => s.id)));
  }, [dsdSongs]);

  const clearSelection = useCallback(() => {
    setSelectedSongs(new Set());
  }, []);

  const addToQueue = useCallback(() => {
    const songsToAdd = dsdSongs.filter((s) => selectedSongs.has(s.id));
    if (songsToAdd.length === 0) return;

    songsToAdd.forEach((song) => {
      addTask(song.id, song.title, song.sourceRate);
    });

    clearSelection();
    setActiveTab("queue");
  }, [dsdSongs, selectedSongs, addTask, clearSelection]);

  const loadSource = useCallback(
    async (task: DSDTask): Promise<{ file: Blob; name: string }> => {
      const picked = sourceFiles.get(task.songId);
      if (picked) return { file: picked, name: picked.name };

      const song = dsdSongs.find((item) => item.id === task.songId);
      if (!song) throw new Error(`找不到《${task.songTitle}》的源文件，请重新选择`);
      const { blob, sourceLabel } = await resolveDSDSourceBlob(song);
      return { file: blob, name: sourceLabel };
    },
    [dsdSongs]
  );

  const startConversion = useCallback(async () => {
    const pendingTasks = tasks.filter((t) => t.status === "pending");
    if (!isOpen || isRunning || pendingTasks.length === 0) return;

    setIsRunning(true);
    cancelledRef.current = false;
    const pool = createAudioWorkerPool(
      () =>
        new Worker(new URL("../../workers/conversion.worker.ts", import.meta.url), {
          type: "module",
        }),
      { maxWorkers: 1 }
    );
    poolRef.current = pool;

    for (const task of pendingTasks) {
      if (cancelledRef.current) break;
      updateTaskStatus(task.id, "converting");
      try {
        const source = await loadSource(task);
        // FFmpeg 会按残缺文件的实际长度转换且不报错，所以先核对文件头声明的大小
        const header = await readDSDHeader(source.file);
        if (header && source.file.size < header.expectedBytes) {
          throw new Error("文件不完整，可能没有下载完");
        }
        const result: { output?: Blob; error?: string } = {};
        await runTrackCuttingWorkerTask({
          pool,
          request: {
            file: source.file,
            sourceFormat: source.name.split(".").pop()?.toLowerCase() ?? "",
            // 整个文件当作一条音轨转换
            tracks: [
              { trackNumber: 1, title: task.songTitle, performer: "", startTime: 0, duration: 0 },
            ],
            totalTracks: 1,
            format: "wav",
            bitrate: 0,
            writeMetadata: false,
            keepSourceTags: true,
            dsdSampleRate: settings.targetSampleRate,
            dither: settings.dithering,
          },
          onTrackCutting: (_track, progress) => updateTaskProgress(task.id, progress),
          onTrackCompleted: (_track, output) => {
            result.output = output;
          },
          onTrackError: (_track, error) => {
            result.error = error;
          },
        });
        if (!result.output) throw new Error(result.error ?? "没有生成文件");

        updateTaskStatus(task.id, "completed", result.output);
        sourceFiles.delete(task.songId);
        incrementProcessed();
        reportUsage("dsd_conv");
      } catch (error) {
        if (cancelledRef.current) {
          // 关闭面板时中断的任务留在队列里，下次打开可以继续
          updateTaskStatus(task.id, "pending");
          updateTaskProgress(task.id, 0);
          break;
        }
        updateTaskStatus(
          task.id,
          "error",
          undefined,
          error instanceof Error ? error.message : "转换失败"
        );
        incrementFailed();
      }
    }

    // 立即释放 FFmpeg 占用的内存，不等空闲超时
    pool.terminateAll();
    if (poolRef.current === pool) poolRef.current = null;
    setIsRunning(false);
  }, [
    isOpen,
    isRunning,
    tasks,
    loadSource,
    settings.targetSampleRate,
    settings.dithering,
    updateTaskProgress,
    updateTaskStatus,
    incrementProcessed,
    incrementFailed,
    reportUsage,
  ]);

  const discardTask = useCallback(
    (task: DSDTask) => {
      sourceFiles.delete(task.songId);
      removeTask(task.id);
    },
    [removeTask]
  );

  const downloadFile = useCallback((task: DSDTask) => {
    if (!task.outputBlob) return;

    const url = URL.createObjectURL(task.outputBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${task.songTitle}_${task.sourceRate}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // 文件较大，click() 返回时浏览器还在写盘
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, []);

  const getStatusIcon = (status: DSDTask["status"]) => {
    switch (status) {
      case "pending":
        return <div className="w-4 h-4 rounded-full border-2 border-gray-500" />;
      case "converting":
        return <Loader2 className="w-4 h-4 animate-spin text-blue-500" />;
      case "completed":
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "error":
        return <XCircle className="w-4 h-4 text-red-500" />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-x-0 top-20 z-50 mx-auto w-full max-w-2xl"
          >
            <div className="bg-neutral-800/95 backdrop-blur-xl rounded-2xl border border-white/20 shadow-2xl mx-4 overflow-hidden">
              <div className="flex items-center justify-between p-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <Cpu className="w-6 h-6 text-cyan-400" />
                  <h2 className="text-xl font-bold text-white">DSD 转换器</h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs text-gray-400">
                    <span className="text-green-400">{totalProcessed}</span> 成功，
                    <span className="text-red-400">{totalFailed}</span> 失败
                  </div>
                  <button
                    onClick={onClose}
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-4">
                <div className="flex gap-2 mb-6 border-b border-white/10">
                  <button
                    onClick={() => setActiveTab("select")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "select"
                        ? "text-cyan-400 border-b-2 border-cyan-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    选择文件
                  </button>
                  <button
                    onClick={() => setActiveTab("queue")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "queue"
                        ? "text-cyan-400 border-b-2 border-cyan-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    转换队列 ({tasks.filter((t) => t.status !== "completed").length})
                  </button>
                  <button
                    onClick={() => setActiveTab("settings")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "settings"
                        ? "text-cyan-400 border-b-2 border-cyan-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    设置
                  </button>
                </div>

                {feedback && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 break-words"
                  >
                    {feedback}
                  </div>
                )}

                {activeTab === "select" && (
                  <div className="space-y-4">
                    <div className="text-center py-8 border-2 border-dashed border-white/20 rounded-xl">
                      <FileAudio className="w-12 h-12 mx-auto text-gray-600 mb-4" />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 text-sm bg-cyan-500 hover:bg-cyan-600 rounded-lg transition-colors text-white font-medium inline-flex items-center gap-2"
                      >
                        <Upload className="w-4 h-4" />
                        选择 DSD 文件
                      </button>
                      <p className="text-xs text-gray-500 mt-3 px-4">
                        支持 DSF、DFF（DSD64/128/256/512），可多选，转换后导出 24 位 WAV
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept={DSD_FILE_ACCEPT}
                        onChange={handleFilesPicked}
                        className="hidden"
                      />
                    </div>

                    {dsdSongs.length > 0 && (
                      <>
                        <div className="flex justify-between items-center">
                          <div className="text-sm text-gray-400">
                            曲库中的 DSD 歌曲，已选择{" "}
                            <span className="text-cyan-400 font-bold">{selectedSongs.size}</span> 首
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={selectAll}
                              className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-white"
                            >
                              全选
                            </button>
                            <button
                              onClick={clearSelection}
                              className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-white"
                            >
                              清除
                            </button>
                            <button
                              onClick={addToQueue}
                              disabled={selectedSongs.size === 0}
                              className="px-4 py-1.5 text-xs bg-cyan-500 hover:bg-cyan-600 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors text-white font-medium flex items-center gap-2"
                            >
                              <Zap className="w-3 h-3" />
                              添加到队列
                            </button>
                          </div>
                        </div>

                        <div className="max-h-64 overflow-y-auto space-y-2 pr-2 custom-scrollbar min-h-0">
                          {dsdSongs.map((song) => (
                            <motion.div
                              key={song.id}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${
                                selectedSongs.has(song.id)
                                  ? "bg-cyan-500/20 border border-cyan-500/50"
                                  : "bg-white/5 hover:bg-white/10 border border-transparent"
                              }`}
                              onClick={() => toggleSongSelection(song.id)}
                            >
                              <div
                                className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                                  selectedSongs.has(song.id)
                                    ? "bg-cyan-500 border-cyan-500"
                                    : "border-gray-500"
                                }`}
                              >
                                {selectedSongs.has(song.id) && (
                                  <CheckCircle className="w-3 h-3 text-white" />
                                )}
                              </div>
                              <FileAudio className="w-4 h-4 text-gray-400" />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-white truncate">
                                  {song.title}
                                </div>
                                <div className="text-xs text-gray-400 truncate">
                                  {song.artist} • {song.format}
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeTab === "queue" && (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center mb-4">
                      <div className="text-sm text-gray-400">
                        总计：<span className="text-green-400">{totalProcessed}</span> 成功，
                        <span className="text-red-400">{totalFailed}</span> 失败
                      </div>
                      <div className="flex gap-2">
                        {(isRunning || tasks.some((t) => t.status === "pending")) && (
                          <button
                            onClick={startConversion}
                            disabled={isRunning}
                            className="px-4 py-1.5 text-xs bg-cyan-500 hover:bg-cyan-600 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors text-white font-medium flex items-center gap-2"
                          >
                            {isRunning ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Zap className="w-3 h-3" />
                            )}
                            {isRunning ? "转换中..." : "开始转换"}
                          </button>
                        )}
                        <button
                          onClick={clearCompletedTasks}
                          disabled={tasks.every((t) => t.status !== "completed")}
                          className="px-3 py-1.5 text-xs bg-white/10 hover:bg-white/20 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors text-white flex items-center gap-2"
                        >
                          <Trash2 className="w-3 h-3" />
                          清空已完成
                        </button>
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto space-y-2 pr-2 custom-scrollbar min-h-0">
                      <AnimatePresence>
                        {tasks.map((task) => (
                          <motion.div
                            key={task.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            className="bg-white/5 rounded-lg p-4 border border-white/10"
                          >
                            <div className="flex items-center gap-3 mb-2">
                              {getStatusIcon(task.status)}
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-white truncate">
                                  {task.songTitle}
                                </div>
                                <div className="text-xs text-gray-400">
                                  {formatDSDRate(task.sourceRate)} → 24 位 WAV
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {task.status === "completed" && task.outputBlob && (
                                  <button
                                    onClick={() => downloadFile(task)}
                                    className="p-1.5 bg-green-500/20 hover:bg-green-500/30 rounded-lg transition-colors"
                                    title="下载"
                                  >
                                    <Download className="w-4 h-4 text-green-400" />
                                  </button>
                                )}
                                <button
                                  onClick={() => discardTask(task)}
                                  disabled={task.status === "converting"}
                                  className="p-1.5 bg-red-500/20 hover:bg-red-500/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors"
                                  title="删除"
                                >
                                  <Trash2 className="w-4 h-4 text-red-400" />
                                </button>
                              </div>
                            </div>
                            {task.status === "converting" && (
                              <div className="w-full bg-gray-700 rounded-full h-1.5 mt-2">
                                <motion.div
                                  className="bg-cyan-500 h-1.5 rounded-full"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${task.progress}%` }}
                                  transition={{ duration: 0.3 }}
                                />
                              </div>
                            )}
                            {task.status === "error" && task.error && (
                              <div className="text-xs text-red-400 mt-2">{task.error}</div>
                            )}
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {tasks.length === 0 && (
                        <div className="text-center py-12">
                          <Zap className="w-12 h-12 mx-auto text-gray-600 mb-4" />
                          <p className="text-gray-400">暂无转换任务</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "settings" && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        最高采样率 (Hz)
                      </label>
                      <select
                        value={settings.targetSampleRate}
                        onChange={(e) => setSettings({ targetSampleRate: Number(e.target.value) })}
                        className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      >
                        <option value="88200" className="bg-gray-800">
                          88,200 Hz
                        </option>
                        <option value="176400" className="bg-gray-800">
                          176,400 Hz (首选)
                        </option>
                        <option value="352800" className="bg-gray-800">
                          352,800 Hz
                        </option>
                        <option value="705600" className="bg-gray-800">
                          705,600 Hz (DSD128 及以上)
                        </option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="dithering"
                        checked={settings.dithering}
                        onChange={(e) => setSettings({ dithering: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-600 text-cyan-500 focus:ring-cyan-500 bg-white/10"
                      />
                      <label htmlFor="dithering" className="text-sm text-gray-300">
                        启用抖动（Dithering）- 减少转成 24 位时的量化失真
                      </label>
                    </div>

                    <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-4 mt-6">
                      <div className="flex items-start gap-3">
                        <Cpu className="w-5 h-5 text-cyan-400 mt-0.5" />
                        <div>
                          <div className="text-sm font-medium text-cyan-300 mb-1">DSD 转换说明</div>
                          <ul className="text-xs text-gray-400 space-y-1">
                            <li>• DSD (Direct Stream Digital) 是一种超高采样率的数字音频格式</li>
                            <li>• 支持 DSD64/DSD128/DSD256/DSD512 多种规格</li>
                            <li>• 转成 24 位 WAV 后，大多数播放器都能直接播放</li>
                            <li>• 采样率越高文件越大；立体声 176,400 Hz 每分钟约 64 MB</li>
                            <li>• 转好的文件只暂存在内存里，请及时下载</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default DSDConverter;
