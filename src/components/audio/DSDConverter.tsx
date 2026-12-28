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
import { TextTabs } from "@/components/library/hub/TextTabs";
import {
  SideSheet,
  SwitchRow,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { PickRow, SelectRow, TaskRow, saveBlob } from "./AudioTool";
import { usePanelBusy } from "@/components/shared/panelLifecycle";

/** Picked files by task `songId`. Tasks live in memory only, so a reload clears both together. */
const sourceFiles = new Map<string, File>();
let pickedFileCount = 0;

const STATUS_LABELS: Record<DSDTask["status"], string> = {
  pending: "等着转换",
  converting: "正在转换",
  completed: "转好了",
  error: "没转成",
};
const SAMPLE_RATES = [
  [88200, "88,200 Hz"],
  [176400, "176,400 Hz，推荐"],
  [352800, "352,800 Hz"],
  [705600, "705,600 Hz"],
] as const;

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

    saveBlob(task.outputBlob, `${task.songTitle}_${task.sourceRate}.wav`);
  }, []);

  const waiting = tasks.filter((task) => task.status !== "completed").length;
  const tabs = [
    ["select", "选文件"],
    ["queue", waiting > 0 ? `转换列表 ${waiting}` : "转换列表"],
    ["settings", "音质"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="DSD 转换" width={640}>
      <p className={sheetStyles.sub}>
        DSD 是一种很多播放器放不了的高音质格式，这里把它转成通用的 24 位 WAV。
      </p>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="DSD 转换" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {feedback && (
        <p role="alert" className={`${sheetStyles.notice} mb-3 break-words`}>
          {feedback}
        </p>
      )}

      {activeTab === "select" && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <div className={sheetStyles.now}>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.big}>从电脑里选</b>
              <p>DSF 或 DFF 文件，可以一次选几个</p>
            </div>
            <button
              type="button"
              className={sheetStyles.solid}
              onClick={() => fileInputRef.current?.click()}
            >
              选择文件
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={DSD_FILE_ACCEPT}
            onChange={handleFilesPicked}
            className="hidden"
          />
          {dsdSongs.length > 0 && (
            <>
              <h3 className={sheetStyles.group}>曲库里的 DSD</h3>
              <div className={`${sheetStyles.sub} mb-3 !mt-0`}>
                <span>
                  已选 {selectedSongs.size} 首，共 {dsdSongs.length} 首
                </span>
                <div className={sheetStyles.acts}>
                  <Word onClick={selectAll}>全选</Word>
                  <Word onClick={clearSelection} disabled={selectedSongs.size === 0}>
                    不选了
                  </Word>
                  <Word onClick={addToQueue} disabled={selectedSongs.size === 0}>
                    加入转换列表
                  </Word>
                </div>
              </div>
              {dsdSongs.map((song) => (
                <PickRow
                  key={song.id}
                  title={song.title}
                  note={formatArtist(song.artist)}
                  meta={song.format}
                  picked={selectedSongs.has(song.id)}
                  onClick={() => toggleSongSelection(song.id)}
                />
              ))}
            </>
          )}
        </div>
      )}

      {activeTab === "queue" && (
        <>
          <div className={`${sheetStyles.sub} mb-3`}>
            <span>
              转好 {totalProcessed} 个，{totalFailed} 个没转成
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
              <p className="py-4 text-soft">列表是空的，先到「选文件」里挑几个。</p>
            )}
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                title={task.songTitle}
                note={`${formatDSDRate(task.sourceRate)} 转成 24 位 WAV`}
                status={STATUS_LABELS[task.status]}
                percent={task.status === "converting" ? task.progress : undefined}
                error={task.status === "error" ? task.error : undefined}
                onDownload={
                  task.status === "completed" && task.outputBlob
                    ? () => downloadFile(task)
                    : undefined
                }
                onRemove={() => discardTask(task)}
                removeDisabled={task.status === "converting"}
              />
            ))}
          </div>
          <div className={sheetStyles.foot}>
            <span className="text-soft">转好的文件关掉网页就没了，记得下载</span>
            {(isRunning || tasks.some((t) => t.status === "pending")) && (
              <button
                type="button"
                className={sheetStyles.solid}
                disabled={isRunning}
                onClick={startConversion}
              >
                {isRunning ? "正在转换" : "开始转换"}
              </button>
            )}
          </div>
        </>
      )}

      {activeTab === "settings" && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <SelectRow
            label="最高采样率"
            note="越高文件越大。立体声 176,400 Hz 每分钟约 64 MB"
            value={settings.targetSampleRate}
            options={SAMPLE_RATES}
            onChange={(targetSampleRate) => setSettings({ targetSampleRate })}
          />
          <SwitchRow
            label="加抖动"
            note="减少转成 24 位时的失真，一般开着就好"
            checked={settings.dithering}
            onChange={(dithering) => setSettings({ dithering })}
          />
        </div>
      )}
    </SideSheet>
  );
};

export default DSDConverter;
