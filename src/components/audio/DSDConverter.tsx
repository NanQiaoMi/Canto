"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  useDSDProcessingStore,
  DSDRate,
  DSDTask,
  getDSDRateFromFormat,
} from "@/store/dsdProcessingStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { DSD_FILE_ACCEPT, estimateDSDWavBytes, readDSDHeader } from "@/lib/audio/dsdFile";
import { describeBytes, describeSizeChange, describeTimeLeft } from "@/lib/audio/formatConversion";
import { resolveDSDSourceBlob } from "@/lib/audio/dsdSource";
import { runTrackCuttingWorkerTask } from "@/lib/audio/trackCutting";
import { usePreviewPlayer } from "@/hooks/usePreviewPlayer";
import { useToolQueue } from "@/hooks/useToolQueue";
import type { Song } from "@/types/song";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SelectRow, TaskRow, saveBlob, saveBlobs } from "./AudioTool";
import { SongPicker, describeFile } from "./SongPicker";
import { ToolStage } from "./ToolStage";
import { usePanelBusy } from "@/components/shared/panelLifecycle";

/** Picked files by task `songId`. Tasks live in memory only, so a reload clears both together. */
const sourceFiles = new Map<string, File>();
let pickedFileCount = 0;
/** 每个源文件多大、多长：用来算转完有多大。和任务一样只在内存里 */
const sourceInfo = new Map<string, { bytes?: number; seconds?: number; channels?: number }>();
/** 上一个文件里，转一秒的声音用了几秒；没转过就不知道 */
let pace: number | null = null;

const STATUS: Record<
  DSDTask["status"],
  { text: string; state: "waiting" | "running" | "done" | "failed" }
> = {
  pending: { text: "等着转", state: "waiting" },
  converting: { text: "正在转", state: "running" },
  completed: { text: "转好了", state: "done" },
  error: { text: "没转成", state: "failed" },
};
const fileName = (task: DSDTask) => `${task.songTitle}_${task.sourceRate}.wav`;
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

type DSDSongOption = Song & { sourceRate: DSDRate };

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

  const [selectedSongs, setSelectedSongs] = useState<ReadonlySet<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"select" | "queue" | "settings">("select");
  const [feedback, setFeedback] = useState<string | null>(null);
  const preview = usePreviewPlayer(isOpen);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

      return [{ ...song, format: format || "DSD", sourceRate: detectedRate || "dsd64" }];
    });
  }, [songs]);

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
        sourceInfo.set(sourceId, {
          bytes: file.size,
          seconds: header.seconds,
          channels: header.channels,
        });
        addTask(sourceId, file.name.replace(/\.[^.]+$/, ""), header.rate);
      }

      setFeedback(
        rejected.length > 0
          ? `这几个不是能转的 DSF 或 DFF 文件，跳过了：${rejected.join("、")}`
          : null
      );
      if (rejected.length < files.length) setActiveTab("queue");
    },
    [addTask]
  );

  const addToQueue = useCallback(() => {
    const songsToAdd = dsdSongs.filter((s) => selectedSongs.has(s.id));
    if (songsToAdd.length === 0) return;

    songsToAdd.forEach((song) => {
      sourceInfo.set(song.id, { bytes: song.fileSize, seconds: song.duration });
      addTask(song.id, song.title, song.sourceRate);
    });

    setSelectedSongs(new Set());
    setActiveTab("queue");
  }, [dsdSongs, selectedSongs, addTask]);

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

  const { isRunning, secondsLeft, start, stop, stopAll } = useToolQueue<DSDTask>({
    tasks,
    convert: async (task, pool, onProgress) => {
      const source = await loadSource(task);
      // FFmpeg 会按残缺文件的实际长度转换且不报错，所以先核对文件头声明的大小
      const header = await readDSDHeader(source.file);
      if (header && source.file.size < header.expectedBytes) {
        throw new Error("文件不完整，可能没有下载完");
      }
      const seconds = header?.seconds ?? sourceInfo.get(task.songId)?.seconds;
      sourceInfo.set(task.songId, {
        bytes: source.file.size,
        seconds,
        channels: header?.channels,
      });
      const startedAt = performance.now();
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
        onTrackCutting: (_track, progress) => onProgress(progress),
        onTrackCompleted: (_track, output) => {
          result.output = output;
        },
        onTrackError: (_track, error) => {
          result.error = error;
        },
      });
      if (!result.output) throw new Error(result.error ?? "没有生成文件");
      if (seconds) pace = (performance.now() - startedAt) / 1000 / seconds;
      return result.output;
    },
    onStart: (task) => updateTaskStatus(task.id, "converting"),
    onProgress: (task, percent) => updateTaskProgress(task.id, percent),
    onDone: (task, output) => {
      updateTaskStatus(task.id, "completed", output);
      sourceFiles.delete(task.songId);
      incrementProcessed();
      reportUsage("dsd_conv");
    },
    onFail: (task, reason) => {
      updateTaskStatus(task.id, "error", undefined, reason);
      incrementFailed();
    },
    // 停下的留在列表里，下次可以接着转
    onStop: (task) => {
      updateTaskStatus(task.id, "pending");
      updateTaskProgress(task.id, 0);
    },
  });
  usePanelBusy(isRunning);

  // 关上面板就停：一张 DSD 要占很多内存，不在看不见的地方继续
  useEffect(() => {
    if (isOpen) return stopAll;
  }, [isOpen, stopAll]);

  const discardTask = (task: DSDTask) => {
    sourceFiles.delete(task.songId);
    removeTask(task.id);
  };

  const waiting = tasks.filter((task) => task.status !== "completed");
  const finished = tasks.filter((task) => task.status === "completed" && task.outputBlob);
  const running = tasks.find((task) => task.status === "converting");

  /** 转完多大、要多久。文件头没写清楚的就不估 */
  const describeWaiting = () => {
    const infos = waiting.map((task) => ({ task, info: sourceInfo.get(task.songId) }));
    if (infos.some(({ info }) => !info?.seconds)) return "转成 24 位 WAV";
    const seconds = infos.reduce((sum, { info }) => sum + info!.seconds!, 0);
    const to = infos.reduce(
      (sum, { task, info }) =>
        sum +
        estimateDSDWavBytes(
          { rate: task.sourceRate, seconds: info!.seconds!, channels: info!.channels },
          settings.targetSampleRate
        ),
      0
    );
    const from = infos.reduce((sum, { info }) => sum + (info!.bytes ?? 0), 0);
    const change = infos.every(({ info }) => info!.bytes)
      ? `，${describeSizeChange(from, to)}`
      : "";
    const time = pace === null ? "开始后就能看到还要多久" : describeTimeLeft(pace * seconds);
    return `转完约 ${describeBytes(to)}${change}。${time}`;
  };

  const stage = () => {
    if (running) {
      return {
        headline: running.songTitle,
        line: `正在转成 24 位 WAV${
          secondsLeft === null ? "" : `，${describeTimeLeft(secondsLeft)}`
        }`,
      };
    }
    if (waiting.length > 0) {
      const rates = new Set(waiting.map((task) => task.sourceRate.toUpperCase()));
      return { headline: `${[...rates].join("、")} 变 WAV`, line: describeWaiting() };
    }
    if (finished.length > 0) return { headline: `转好 ${finished.length} 个`, line: "记得下载" };
    return { headline: "DSD 变 WAV", line: "先选文件，就能看到转完多大" };
  };
  const { headline, line } = stage();
  const coverOf = (task: DSDTask) => songs.find((song) => song.id === task.songId)?.cover;
  const tabs = [
    ["select", "选文件"],
    ["queue", waiting.length > 0 ? `转换列表 ${waiting.length}` : "转换列表"],
    ["settings", "音质"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="DSD 转换" width={720}>
      <p className={sheetStyles.sub}>
        DSD 是一种很多播放器放不了的高音质格式，这里把它转成通用的 24 位 WAV。
      </p>
      <ToolStage
        covers={(running ? [running] : waiting).map(coverOf)}
        headline={headline}
        line={line}
        percent={running ? running.progress : finished.length > 0 && !waiting.length ? 100 : 0}
      />
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="DSD 转换" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {feedback && (
        <p role="alert" className={`${sheetStyles.notice} mb-3 break-words`}>
          {feedback}
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={DSD_FILE_ACCEPT}
        onChange={handleFilesPicked}
        className="hidden"
      />

      {activeTab === "select" && (
        <>
          {dsdSongs.length > 0 ? (
            <SongPicker
              songs={dsdSongs}
              picked={selectedSongs}
              onPick={setSelectedSongs}
              metaOf={(song) => describeFile(song)}
            />
          ) : (
            <div className={`${sheetStyles.body} custom-scrollbar`}>
              <EmptyNote
                art="record"
                title="曲库里没有 DSD"
                hint="从电脑里选就行。这类文件的名字以 .dsf 或 .dff 结尾，多半来自 SACD 或高音质音乐商店。不记得放在哪，就在电脑里搜「*.dsf」。"
              />
            </div>
          )}
          <div className={sheetStyles.foot}>
            {selectedSongs.size > 0 ? (
              <>
                <Word onClick={() => fileInputRef.current?.click()}>从电脑里选</Word>
                <button type="button" className={sheetStyles.solid} onClick={addToQueue}>
                  加入转换列表
                </button>
              </>
            ) : (
              <>
                <span className="text-soft">DSF 或 DFF，可以一次选几个</span>
                <button
                  type="button"
                  className={sheetStyles.solid}
                  onClick={() => fileInputRef.current?.click()}
                >
                  从电脑里选
                </button>
              </>
            )}
          </div>
        </>
      )}

      {activeTab === "queue" && (
        <>
          <div className={`${sheetStyles.sub} !mt-0 mb-2`}>
            <span>
              一共转好过 {totalProcessed} 个{totalFailed > 0 && `，${totalFailed} 个没转成`}
            </span>
            <Word onClick={clearCompletedTasks} disabled={finished.length === 0}>
              清掉转好的
            </Word>
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar`}>
            {tasks.length === 0 && (
              <EmptyNote
                art="record"
                title="还没有要转的文件"
                hint="到「选文件」里挑几个，加进来就能开始。"
              />
            )}
            {tasks.map((task) => {
              const { text, state } = STATUS[task.status];
              const output = task.outputBlob;
              const isListening = preview.playingKey === task.id;
              return (
                <TaskRow
                  key={task.id}
                  title={task.songTitle}
                  note={`${task.sourceRate.toUpperCase()} 变 WAV${
                    output ? ` ${describeBytes(output.size)}` : ""
                  }`}
                  state={state}
                  status={text}
                  percent={task.progress}
                  error={state === "failed" ? task.error : undefined}
                  isListening={isListening}
                  onListen={
                    output &&
                    (() => (isListening ? preview.stop() : void preview.play(task.id, output)))
                  }
                  onDownload={output && (() => saveBlob(output, fileName(task)))}
                  onStop={state === "running" ? () => stop(task.id) : undefined}
                  onRetry={
                    state === "failed" ? () => updateTaskStatus(task.id, "pending") : undefined
                  }
                  onRemove={state === "running" ? undefined : () => discardTask(task)}
                />
              );
            })}
          </div>
          {tasks.length > 0 && (
            <div className={sheetStyles.foot}>
              {finished.length > 1 && !isRunning ? (
                <Word
                  onClick={() =>
                    void saveBlobs(
                      finished.map((task) => ({ blob: task.outputBlob!, name: fileName(task) }))
                    )
                  }
                >
                  全部下载 {finished.length} 个
                </Word>
              ) : (
                <span className="text-soft">
                  {isRunning ? "关上这张纸就会停下" : "转好的关掉网页就没了，记得下载"}
                </span>
              )}
              {isRunning ? (
                <button type="button" className={sheetStyles.solid} onClick={stopAll}>
                  全部停下
                </button>
              ) : (
                tasks.some((task) => task.status === "pending") && (
                  <button type="button" className={sheetStyles.solid} onClick={start}>
                    开始转换
                  </button>
                )
              )}
            </div>
          )}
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
