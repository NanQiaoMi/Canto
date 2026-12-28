"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useTrackCuttingStore, CutTrack, CuttingTask } from "@/store/trackCuttingStore";
import {
  decodeCUE,
  parseCUEFile,
  validateCUEFile,
  secondsToTime,
  type ParsedCUE,
} from "@/lib/audio/cueParser";
import {
  buildCutFileName,
  getCutExtension,
  runTrackCuttingWorkerTask,
} from "@/lib/audio/trackCutting";
import { AudioWorkerPool, createAudioWorkerPool } from "@/lib/audio/workerPool";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import { motion, AnimatePresence } from "framer-motion";
import {
  Scissors,
  Upload,
  FileAudio,
  CheckCircle,
  XCircle,
  Loader2,
  Download,
  Trash2,
  Check,
} from "lucide-react";

/** Album files by task id. Tasks live in memory only, so a reload clears both together. */
const sourceFiles = new Map<string, File>();

const AUDIO_ACCEPT = "audio/*,.flac,.wav,.mp3,.m4a,.ogg,.wv,.ape,.dsf";

const TASK_STATUS_LABELS: Record<CuttingTask["status"], string> = {
  loading: "待导入 CUE",
  ready: "待切割",
  cutting: "切割中",
  completed: "已完成",
  error: "有失败",
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface TrackCutterProps {
  isOpen: boolean;
  onClose: () => void;
}

const TrackCutter: React.FC<TrackCutterProps> = ({ isOpen, onClose }) => {
  const tasks = useTrackCuttingStore((state) => state.tasks);
  const settings = useTrackCuttingStore((state) => state.settings);
  const totalCut = useTrackCuttingStore((state) => state.totalCut);
  const totalFailed = useTrackCuttingStore((state) => state.totalFailed);
  const createTask = useTrackCuttingStore((state) => state.createTask);
  const updateTaskStatus = useTrackCuttingStore((state) => state.updateTaskStatus);
  const setParsedCUE = useTrackCuttingStore((state) => state.setParsedCUE);
  const toggleTrackSelection = useTrackCuttingStore((state) => state.toggleTrackSelection);
  const selectAllTracks = useTrackCuttingStore((state) => state.selectAllTracks);
  const deselectAllTracks = useTrackCuttingStore((state) => state.deselectAllTracks);
  const updateTrackStatus = useTrackCuttingStore((state) => state.updateTrackStatus);
  const removeTask = useTrackCuttingStore((state) => state.removeTask);
  const updateTrackProgress = useTrackCuttingStore((state) => state.updateTrackProgress);
  const setSettings = useTrackCuttingStore((state) => state.setSettings);
  const incrementCut = useTrackCuttingStore((state) => state.incrementCut);
  const incrementFailed = useTrackCuttingStore((state) => state.incrementFailed);

  const [activeTab, setActiveTab] = useState<"upload" | "tracks" | "settings">("upload");
  const [currentTaskId, setCurrentLocalTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cueInputRef = useRef<HTMLInputElement>(null);

  const pendingCueRef = useRef<ParsedCUE | null>(null);
  const poolRef = useRef<AudioWorkerPool | null>(null);
  const cancelledRef = useRef(false);
  const [isCutting, setIsCutting] = useState(false);
  usePanelBusy(isCutting);

  const currentTask = tasks.find((t) => t.id === currentTaskId);
  const finishedTracks = currentTask?.tracks.filter((track) => track.outputBlob) ?? [];
  const selectedTrackCount = currentTask?.tracks.filter((track) => track.selected).length ?? 0;

  const cancelCutting = useCallback(() => {
    cancelledRef.current = true;
    poolRef.current?.terminateAll();
    poolRef.current = null;
  }, []);

  useEffect(() => cancelCutting, [cancelCutting]);

  const handleAudioUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      setFeedback(null);
      const taskId = createTask(file.name, "");
      sourceFiles.set(taskId, file);
      setCurrentLocalTaskId(taskId);
      if (pendingCueRef.current) {
        setParsedCUE(taskId, pendingCueRef.current);
        pendingCueRef.current = null;
      }
      setActiveTab("tracks");
    },
    [createTask, setParsedCUE]
  );

  const handleCueUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      setFeedback(null);
      const cueContent = decodeCUE(await file.arrayBuffer());
      const validation = validateCUEFile(cueContent);
      const parsed = validation.valid ? parseCUEFile(cueContent) : null;
      if (!parsed) {
        setFeedback(`CUE 文件无效：${validation.error ?? "无法解析"}`);
        return;
      }

      if (currentTaskId) {
        setParsedCUE(currentTaskId, parsed);
        setActiveTab("tracks");
      } else {
        pendingCueRef.current = parsed;
        setFeedback("已读取 CUE，请再选择整轨音频文件");
      }
    },
    [setParsedCUE, currentTaskId]
  );

  const startCutting = useCallback(async () => {
    if (!currentTask || isCutting) return;

    const taskId = currentTask.id;
    const selectedTracks = currentTask.tracks.filter((t) => t.selected);
    const file = sourceFiles.get(taskId);
    if (selectedTracks.length === 0) {
      setFeedback("请选择至少一个要切割的音轨");
      return;
    }
    if (!file) {
      setFeedback("找不到整轨音频，请重新选择文件");
      return;
    }

    setFeedback(null);
    setIsCutting(true);
    cancelledRef.current = false;
    updateTaskStatus(taskId, "cutting");
    for (const track of selectedTracks) {
      updateTrackStatus(taskId, track.trackNumber, "pending");
      updateTrackProgress(taskId, track.trackNumber, 0);
    }

    const pool = createAudioWorkerPool(
      () =>
        new Worker(new URL("../../workers/conversion.worker.ts", import.meta.url), {
          type: "module",
        }),
      { maxWorkers: 1 }
    );
    poolRef.current = pool;

    const unfinished = new Set(selectedTracks.map((track) => track.trackNumber));
    let failed = 0;
    const fail = (trackNumber: number, error: string) => {
      unfinished.delete(trackNumber);
      failed += 1;
      updateTrackStatus(taskId, trackNumber, "error", undefined, error);
      incrementFailed();
    };

    try {
      await runTrackCuttingWorkerTask({
        pool,
        request: {
          file,
          sourceFormat: file.name.split(".").pop()?.toLowerCase() ?? "",
          tracks: selectedTracks.map(({ trackNumber, title, performer, startTime, duration }) => ({
            trackNumber,
            title,
            performer,
            startTime,
            duration,
          })),
          format: settings.outputFormat,
          bitrate: settings.bitrate,
          writeMetadata: settings.preserveMetadata,
          album: currentTask.parsedCUE?.title,
          albumPerformer: currentTask.parsedCUE?.performer,
          totalTracks: currentTask.tracks.length,
        },
        onTrackCutting: (trackNumber, progress) => {
          if (progress === 0) updateTrackStatus(taskId, trackNumber, "cutting");
          updateTrackProgress(taskId, trackNumber, progress);
        },
        onTrackCompleted: (trackNumber, output) => {
          unfinished.delete(trackNumber);
          updateTrackStatus(taskId, trackNumber, "completed", output);
          incrementCut();
        },
        onTrackError: fail,
      });
      updateTaskStatus(taskId, failed > 0 ? "error" : "completed");
      if (failed > 0) setFeedback(`${failed} 首切割失败，原因见列表`);
    } catch (error) {
      if (cancelledRef.current) {
        for (const trackNumber of unfinished) updateTrackStatus(taskId, trackNumber, "pending");
        updateTaskStatus(taskId, "ready");
      } else {
        const reason = error instanceof Error ? error.message : "切割失败";
        for (const trackNumber of [...unfinished]) fail(trackNumber, reason);
        updateTaskStatus(taskId, "error", reason);
        setFeedback(reason);
      }
    } finally {
      // Releases the FFmpeg memory right away instead of waiting for the idle timeout.
      pool.terminateAll();
      if (poolRef.current === pool) poolRef.current = null;
      setIsCutting(false);
    }
  }, [
    currentTask,
    isCutting,
    settings,
    updateTaskStatus,
    updateTrackStatus,
    updateTrackProgress,
    incrementCut,
    incrementFailed,
  ]);

  const removeCurrentTask = useCallback(() => {
    if (!currentTaskId) return;
    sourceFiles.delete(currentTaskId);
    removeTask(currentTaskId);
    setCurrentLocalTaskId(null);
    setFeedback(null);
    setActiveTab("upload");
  }, [currentTaskId, removeTask]);

  const downloadTrack = useCallback(
    (track: CutTrack) => {
      if (!track.outputBlob) return;

      const url = URL.createObjectURL(track.outputBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = buildCutFileName(
        track,
        settings.outputNaming,
        getCutExtension(track.outputBlob)
      );
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Large files are still being written when click() returns.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    [settings.outputNaming]
  );

  const downloadAll = async () => {
    for (const track of finishedTracks) {
      downloadTrack(track);
      // Browsers drop downloads that are started in the same instant.
      await wait(300);
    }
  };

  const getStatusIcon = (status: CutTrack["status"]) => {
    switch (status) {
      case "pending":
        return <div className="w-4 h-4 rounded-full border-2 border-gray-500" />;
      case "cutting":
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
                  <Scissors className="w-6 h-6 text-orange-400" />
                  <h2 className="text-xl font-bold text-white">整轨切割工具</h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs text-gray-400">
                    <span className="text-green-400">{totalCut}</span> 成功，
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
                    onClick={() => setActiveTab("upload")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "upload"
                        ? "text-orange-400 border-b-2 border-orange-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    上传文件
                  </button>
                  <button
                    onClick={() => setActiveTab("tracks")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "tracks"
                        ? "text-orange-400 border-b-2 border-orange-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                    disabled={!currentTask}
                  >
                    音轨列表 ({currentTask?.tracks.length || 0})
                  </button>
                  <button
                    onClick={() => setActiveTab("settings")}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === "settings"
                        ? "text-orange-400 border-b-2 border-orange-400"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    设置
                  </button>
                </div>

                {feedback && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
                  >
                    {feedback}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={AUDIO_ACCEPT}
                  className="hidden"
                  onChange={handleAudioUpload}
                />
                <input
                  ref={cueInputRef}
                  type="file"
                  accept=".cue"
                  className="hidden"
                  onChange={handleCueUpload}
                />

                {activeTab === "upload" && (
                  <div className="space-y-6">
                    <div
                      className="border-2 border-dashed border-white/20 rounded-xl p-12 text-center hover:border-orange-400/50 transition-colors cursor-pointer"
                      onClick={() => !isCutting && fileInputRef.current?.click()}
                    >
                      <Upload className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                      <p className="text-white font-medium mb-2">点击上传整轨音频文件</p>
                      <p className="text-gray-400 text-sm">支持 FLAC、WAV、MP3、M4A、OGG、DSF</p>
                    </div>

                    <div
                      className="border-2 border-dashed border-white/20 rounded-xl p-8 text-center hover:border-orange-400/50 transition-colors cursor-pointer"
                      onClick={() => !isCutting && cueInputRef.current?.click()}
                    >
                      <FileAudio className="w-10 h-10 mx-auto text-gray-400 mb-4" />
                      <p className="text-white font-medium mb-2">点击上传 CUE 分割表文件</p>
                      <p className="text-gray-400 text-sm">CUE 文件定义了每个音轨的起始时间</p>
                    </div>

                    {tasks.length > 0 && (
                      <div className="mt-6">
                        <h3 className="text-white font-medium mb-3">最近的任务</h3>
                        <div className="space-y-2">
                          {tasks.slice(-3).map((task) => (
                            <div
                              key={task.id}
                              className="flex items-center justify-between p-3 bg-white/5 rounded-lg"
                            >
                              <div>
                                <p className="text-white text-sm">{task.sourceFileName}</p>
                                <p className="text-gray-400 text-xs">
                                  {task.tracks.length} 音轨 • {TASK_STATUS_LABELS[task.status]}
                                </p>
                              </div>
                              <button
                                disabled={isCutting && task.id !== currentTaskId}
                                onClick={() => {
                                  setCurrentLocalTaskId(task.id);
                                  setActiveTab("tracks");
                                }}
                                className="px-3 py-1 text-xs bg-orange-500/20 hover:bg-orange-500/30 disabled:opacity-40 rounded-lg transition-colors text-orange-400"
                              >
                                查看
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "tracks" && currentTask && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h3 className="text-white font-medium">{currentTask.sourceFileName}</h3>
                        <p className="text-gray-400 text-xs">
                          {selectedTrackCount} / {currentTask.tracks.length} 已选择
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => selectAllTracks(currentTask.id)}
                          disabled={isCutting}
                          className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded-lg transition-colors text-white"
                        >
                          全选
                        </button>
                        <button
                          onClick={() => deselectAllTracks(currentTask.id)}
                          disabled={isCutting}
                          className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded-lg transition-colors text-white"
                        >
                          清除
                        </button>
                        <button
                          onClick={removeCurrentTask}
                          disabled={isCutting}
                          className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded-lg transition-colors text-white flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          移除任务
                        </button>
                      </div>
                    </div>

                    {currentTask.tracks.length === 0 && (
                      <button
                        onClick={() => cueInputRef.current?.click()}
                        className="w-full py-3 bg-orange-500 hover:bg-orange-600 rounded-lg transition-colors text-white font-medium flex items-center justify-center gap-2"
                      >
                        <FileAudio className="w-4 h-4" />
                        选择 CUE 分割表
                      </button>
                    )}

                    {currentTask.tracks.length > 0 && (
                      <div className="flex gap-2">
                        {isCutting ? (
                          <button
                            onClick={cancelCutting}
                            className="flex-1 py-3 bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-white font-medium"
                          >
                            取消切割
                          </button>
                        ) : (
                          <button
                            onClick={startCutting}
                            disabled={selectedTrackCount === 0}
                            className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors text-white font-medium flex items-center justify-center gap-2"
                          >
                            <Scissors className="w-4 h-4" />
                            开始切割 ({selectedTrackCount})
                          </button>
                        )}
                        {finishedTracks.length > 0 && !isCutting && (
                          <button
                            onClick={downloadAll}
                            className="flex-1 py-3 bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-white font-medium flex items-center justify-center gap-2"
                          >
                            <Download className="w-4 h-4" />
                            全部下载 ({finishedTracks.length})
                          </button>
                        )}
                      </div>
                    )}

                    {currentTask.tracks.length > 0 && selectedTrackCount === 0 && (
                      <p className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-sm text-yellow-200">
                        {"请选择至少一个要切割的音轨"}
                      </p>
                    )}

                    <div className="max-h-64 overflow-y-auto space-y-2 pr-2 custom-scrollbar min-h-0">
                      <AnimatePresence>
                        {currentTask.tracks.map((track) => (
                          <motion.div
                            key={track.trackNumber}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`flex items-center gap-3 p-4 rounded-lg transition-all ${
                              track.selected
                                ? "bg-orange-500/20 border border-orange-500/50"
                                : "bg-white/5 border border-transparent"
                            }`}
                            onClick={() =>
                              !isCutting && toggleTrackSelection(currentTask.id, track.trackNumber)
                            }
                          >
                            <div
                              className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                                track.selected
                                  ? "bg-orange-500 border-orange-500"
                                  : "border-gray-500"
                              }`}
                            >
                              {track.selected && <Check className="w-4 h-4 text-white" />}
                            </div>

                            {getStatusIcon(track.status)}

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-orange-400 font-mono text-sm">
                                  {track.trackNumber.toString().padStart(2, "0")}
                                </span>
                                <span className="text-white text-sm truncate">{track.title}</span>
                              </div>
                              <div className="text-gray-400 text-xs">
                                {track.performer} • {secondsToTime(track.startTime)} •{" "}
                                {track.duration > 0 ? secondsToTime(track.duration) : "到结尾"}
                              </div>
                              {track.error && (
                                <div className="text-red-300 text-xs break-words">
                                  {track.error}
                                </div>
                              )}
                            </div>

                            {track.status === "cutting" && (
                              <div className="w-24 bg-gray-700 rounded-full h-1.5">
                                <motion.div
                                  className="bg-orange-500 h-1.5 rounded-full"
                                  animate={{ width: `${track.progress || 0}%` }}
                                  transition={{ duration: 0.3 }}
                                />
                              </div>
                            )}

                            {track.status === "completed" && track.outputBlob && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  downloadTrack(track);
                                }}
                                className="p-1.5 bg-green-500/20 hover:bg-green-500/30 rounded-lg transition-colors"
                                title={`下载 ${track.title}`}
                              >
                                <Download className="w-4 h-4 text-green-400" />
                              </button>
                            )}
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {activeTab === "tracks" && !currentTask && (
                  <div className="text-center py-12">
                    <Scissors className="w-12 h-12 mx-auto text-gray-600 mb-4" />
                    <p className="text-gray-400">请先上传音频文件和 CUE 文件</p>
                  </div>
                )}

                {activeTab === "settings" && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        输出格式
                      </label>
                      <select
                        value={settings.outputFormat}
                        onChange={(e) =>
                          setSettings({
                            outputFormat: e.target.value as "mp3" | "wav" | "flac" | "aac",
                          })
                        }
                        className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="mp3" className="bg-gray-800">
                          MP3
                        </option>
                        <option value="wav" className="bg-gray-800">
                          WAV
                        </option>
                        <option value="flac" className="bg-gray-800">
                          FLAC
                        </option>
                        <option value="aac" className="bg-gray-800">
                          AAC (.m4a)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        比特率 (kbps，仅 MP3 和 AAC)
                      </label>
                      <select
                        value={settings.bitrate}
                        disabled={
                          settings.outputFormat === "wav" || settings.outputFormat === "flac"
                        }
                        onChange={(e) => setSettings({ bitrate: Number(e.target.value) })}
                        className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="128" className="bg-gray-800">
                          128 kbps
                        </option>
                        <option value="192" className="bg-gray-800">
                          192 kbps
                        </option>
                        <option value="256" className="bg-gray-800">
                          256 kbps
                        </option>
                        <option value="320" className="bg-gray-800">
                          320 kbps
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        命名格式
                      </label>
                      <select
                        value={settings.outputNaming}
                        onChange={(e) =>
                          setSettings({
                            outputNaming: e.target.value as "title" | "number_title" | "number",
                          })
                        }
                        className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="number_title" className="bg-gray-800">
                          01 - 歌曲名
                        </option>
                        <option value="number" className="bg-gray-800">
                          01
                        </option>
                        <option value="title" className="bg-gray-800">
                          歌曲名
                        </option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="preserveMetadata"
                        checked={settings.preserveMetadata}
                        onChange={(e) => setSettings({ preserveMetadata: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-600 text-orange-500 focus:ring-orange-500 bg-white/10"
                      />
                      <label htmlFor="preserveMetadata" className="text-sm text-gray-300">
                        写入歌曲信息（标题、歌手、专辑、曲号）
                      </label>
                    </div>

                    <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-4 mt-6">
                      <div className="flex items-start gap-3">
                        <Scissors className="w-5 h-5 text-orange-400 mt-0.5" />
                        <div>
                          <div className="text-sm font-medium text-orange-300 mb-1">
                            整轨切割说明
                          </div>
                          <ul className="text-xs text-gray-400 space-y-1">
                            <li>• 上传整轨音频文件和对应的 CUE 分割表文件</li>
                            <li>• CUE 文件包含每个音轨的起始时间和元数据</li>
                            <li>• 选择要切割的音轨，点击开始切割</li>
                            <li>• 切割后的文件会自动按命名格式命名</li>
                            <li>
                              • 可以单首下载，也可以全部下载；浏览器可能会询问是否允许下载多个文件
                            </li>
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

export default TrackCutter;
