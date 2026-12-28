"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { canExportConvertedAudio, detect } from "@/lib/audio/processingCapabilities";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import { runFormatConversionWorkerTask } from "@/lib/audio/formatConversionWorker";
import { AudioWorkerPool, createAudioWorkerPool } from "@/lib/audio/workerPool";
import { useFormatConversionStore, ConversionTask } from "@/store/formatConversionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { TextTabs } from "@/components/library/hub/TextTabs";
import {
  SideSheet,
  SwitchRow,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { VirtualList } from "@/components/shared/Glass/VirtualList";
import { PickRow, SelectRow, TaskRow, saveBlob } from "./AudioTool";
import { usePanelBusy } from "@/components/shared/panelLifecycle";

const STATUS_LABELS: Record<ConversionTask["status"], string> = {
  pending: "等着转换",
  converting: "正在转换",
  completed: "转好了",
  "preview-only": "转不了",
  error: "没转成",
};
const FORMATS = ["mp3", "wav", "flac", "aac", "ogg"].map((id) => [id, id.toUpperCase()] as const);
const BITRATES = [
  [128, "128 kbps"],
  [192, "192 kbps"],
  [256, "256 kbps"],
  [320, "320 kbps，最好"],
] as const;
const SAMPLE_RATES = [
  [44100, "44,100 Hz，CD"],
  [48000, "48,000 Hz"],
  [96000, "96,000 Hz，文件更大"],
] as const;
const CHANNELS = [
  [2, "立体声"],
  [1, "单声道"],
] as const;

interface FormatConverterProps {
  isOpen: boolean;
  onClose: () => void;
}

const FormatConverter: React.FC<FormatConverterProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const tasks = useFormatConversionStore((state) => state.tasks);
  const settings = useFormatConversionStore((state) => state.settings);
  const isConverting = useFormatConversionStore((state) => state.isConverting);
  const totalConverted = useFormatConversionStore((state) => state.totalConverted);
  const totalFailed = useFormatConversionStore((state) => state.totalFailed);
  const setSettings = useFormatConversionStore((state) => state.setSettings);
  const addConversionTasks = useFormatConversionStore((state) => state.addConversionTasks);
  const updateTaskProgress = useFormatConversionStore((state) => state.updateTaskProgress);
  const updateTaskStatus = useFormatConversionStore((state) => state.updateTaskStatus);
  const removeTask = useFormatConversionStore((state) => state.removeTask);
  const clearCompletedTasks = useFormatConversionStore((state) => state.clearCompletedTasks);
  const setIsConverting = useFormatConversionStore((state) => state.setIsConverting);
  usePanelBusy(isConverting);
  const incrementConverted = useFormatConversionStore((state) => state.incrementConverted);
  const incrementFailed = useFormatConversionStore((state) => state.incrementFailed);

  const [selectedSongs, setSelectedSongs] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"select" | "queue" | "settings">("select");
  const poolRef = useRef<AudioWorkerPool | null>(null);
  const convertingRef = useRef<Map<string, boolean>>(new Map());
  const capabilities = detect();
  const exportAvailable = canExportConvertedAudio(capabilities);

  useEffect(() => {
    return () => {
      poolRef.current?.terminateAll();
      poolRef.current = null;
    };
  }, []);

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
    setSelectedSongs(new Set(songs.map((s) => s.id)));
  }, [songs]);

  const clearSelection = useCallback(() => {
    setSelectedSongs(new Set());
  }, []);

  const addToQueue = useCallback(() => {
    const songsToAdd = songs.filter((s) => selectedSongs.has(s.id));
    if (songsToAdd.length === 0) return;

    addConversionTasks(
      songsToAdd.map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        path: s.audioUrl || "",
        // 未知就留空，交给 resolveAudioSourceBlob 按文件名/MIME 判断；填 mp3 会误导转换。
        format: s.format || "",
      })),
      settings.targetFormat
    );

    clearSelection();
    setActiveTab("queue");
  }, [songs, selectedSongs, addConversionTasks, clearSelection, settings.targetFormat]);

  const startConversion = useCallback(async () => {
    const pendingTasks = tasks.filter((t) => t.status === "pending");
    if (pendingTasks.length === 0) return;

    // Bounded pool (queue + timeout + restart); unavailable workers reject per task.
    const pool =
      poolRef.current ??
      createAudioWorkerPool(
        () =>
          new Worker(new URL("../../workers/conversion.worker.ts", import.meta.url), {
            type: "module",
          }),
        { onWorkerUnavailable: (reason) => console.warn("[format-conversion] " + reason) }
      );
    poolRef.current = pool;

    setIsConverting(true);

    for (const task of pendingTasks) {
      if (convertingRef.current.get(task.id)) continue;
      convertingRef.current.set(task.id, true);

      try {
        updateTaskStatus(task.id, "converting");

        if (!exportAvailable) {
          updateTaskStatus(task.id, "preview-only", "这个浏览器不支持在本机转换");
          incrementFailed();
          continue;
        }

        const sourceSong = songs.find((song) => song.id === task.songId);
        const source = await resolveAudioSourceBlob({
          id: task.songId,
          title: task.songTitle,
          audioUrl: task.sourcePath || sourceSong?.audioUrl,
          format: task.sourceFormat || sourceSong?.format,
        });

        const fileBuffer = await source.blob.arrayBuffer();

        const outputBlob = await runFormatConversionWorkerTask({
          pool,
          fileBuffer,
          sourceFormat: source.inferredFormat,
          targetFormat: task.targetFormat,
          bitrate: settings.bitrate,
          sampleRate: settings.sampleRate,
          channels: settings.channels,
          preserveMetadata: settings.preserveMetadata,
          onProgress: (progress) => updateTaskProgress(task.id, progress),
          onCoreSource: (coreSource) =>
            console.info("[format-conversion] ffmpeg core:", coreSource),
        });

        updateTaskStatus(task.id, "completed", undefined, outputBlob);
        incrementConverted();
      } catch (error) {
        updateTaskStatus(
          task.id,
          "error",
          error instanceof Error && error.message !== "Conversion failed"
            ? error.message
            : "转换失败"
        );
        incrementFailed();
      } finally {
        convertingRef.current.delete(task.id);
      }
    }

    setIsConverting(false);
  }, [
    tasks,
    updateTaskProgress,
    updateTaskStatus,
    incrementConverted,
    incrementFailed,
    setIsConverting,
    exportAvailable,
    songs,
    settings.bitrate,
    settings.channels,
    settings.preserveMetadata,
    settings.sampleRate,
  ]);

  const downloadFile = useCallback((task: ConversionTask) => {
    if (!task.outputBlob) return;

    saveBlob(task.outputBlob, `${task.songTitle}.${task.targetFormat}`);
  }, []);

  const waiting = tasks.filter((task) => task.status !== "completed").length;
  const tabs = [
    ["select", "选歌"],
    ["queue", waiting > 0 ? `转换列表 ${waiting}` : "转换列表"],
    ["settings", "转成什么"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="格式转换" width={640}>
      <p className={sheetStyles.sub}>在这台电脑上转换，不会上传。转好的是新文件，原来的歌不变。</p>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="格式转换" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {!exportAvailable && (
        <p role="alert" className={`${sheetStyles.notice} mb-3`}>
          这个浏览器不支持在本机转换，换成新版的 Chrome 或 Edge 再试。
        </p>
      )}

      {activeTab === "select" && (
        <>
          <div className={`${sheetStyles.sub} mb-3`}>
            <span>
              已选 {selectedSongs.size} 首，共 {songs.length} 首
            </span>
            <div className={sheetStyles.acts}>
              <Word onClick={selectAll} disabled={songs.length === 0}>
                全选
              </Word>
              <Word onClick={clearSelection} disabled={selectedSongs.size === 0}>
                不选了
              </Word>
            </div>
          </div>
          {songs.length === 0 ? (
            <p className="py-4 text-soft">曲库里还没有歌，先导入音乐。</p>
          ) : (
            <VirtualList
              items={songs}
              itemHeight={70}
              getItemKey={(song) => song.id}
              className="custom-scrollbar min-h-0 flex-1 pr-3"
              renderItem={(song) => (
                <PickRow
                  title={song.title}
                  note={formatArtist(song.artist)}
                  meta={song.format?.toUpperCase() || "格式未知"}
                  picked={selectedSongs.has(song.id)}
                  onClick={() => toggleSongSelection(song.id)}
                />
              )}
            />
          )}
          <div className={sheetStyles.foot}>
            <span className="text-soft">转成 {settings.targetFormat.toUpperCase()}</span>
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={selectedSongs.size === 0}
              onClick={addToQueue}
            >
              加入转换列表
            </button>
          </div>
        </>
      )}

      {activeTab === "queue" && (
        <>
          <div className={`${sheetStyles.sub} mb-3`}>
            <span>
              转好 {totalConverted} 首，{totalFailed} 首没转成
            </span>
            <Word
              onClick={clearCompletedTasks}
              disabled={tasks.every((t) => t.status !== "completed")}
            >
              清掉转好的
            </Word>
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar`}>
            {tasks.length === 0 && (
              <p className="py-4 text-soft">列表是空的，先到「选歌」里挑几首。</p>
            )}
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                title={task.songTitle}
                note={`${task.sourceFormat.toUpperCase() || "格式未知"} 转成 ${task.targetFormat.toUpperCase()}`}
                status={STATUS_LABELS[task.status]}
                percent={task.status === "converting" ? task.progress : undefined}
                error={
                  task.status === "error" || task.status === "preview-only" ? task.error : undefined
                }
                onDownload={
                  task.status === "completed" && task.outputBlob
                    ? () => downloadFile(task)
                    : undefined
                }
                onRemove={() => removeTask(task.id)}
              />
            ))}
          </div>
          {tasks.some((t) => t.status === "pending") && (
            <div className={sheetStyles.foot}>
              <span className="text-soft">转换时可以继续听歌</span>
              <button
                type="button"
                className={sheetStyles.solid}
                disabled={isConverting}
                onClick={startConversion}
              >
                {isConverting ? "正在转换" : "开始转换"}
              </button>
            </div>
          )}
        </>
      )}

      {activeTab === "settings" && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <SelectRow
            label="格式"
            value={settings.targetFormat}
            options={FORMATS}
            onChange={(targetFormat) => setSettings({ targetFormat })}
          />
          <SelectRow
            label="比特率"
            note="越高音质越好，文件越大"
            value={settings.bitrate}
            options={BITRATES}
            onChange={(bitrate) => setSettings({ bitrate })}
          />
          <SelectRow
            label="采样率"
            value={settings.sampleRate}
            options={SAMPLE_RATES}
            onChange={(sampleRate) => setSettings({ sampleRate })}
          />
          <SelectRow
            label="声道"
            value={settings.channels}
            options={CHANNELS}
            onChange={(channels) => setSettings({ channels })}
          />
          <SwitchRow
            label="保留歌曲信息"
            note="封面、歌词、专辑这些一起带过去"
            checked={settings.preserveMetadata}
            onChange={(preserveMetadata) => setSettings({ preserveMetadata })}
          />
        </div>
      )}
    </SideSheet>
  );
};

export default FormatConverter;
