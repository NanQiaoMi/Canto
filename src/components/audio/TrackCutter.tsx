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
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { PickRow, SelectRow, TaskRow, saveBlob } from "./AudioTool";

/** Album files by task id. Tasks live in memory only, so a reload clears both together. */
const sourceFiles = new Map<string, File>();

const AUDIO_ACCEPT = "audio/*,.flac,.wav,.mp3,.m4a,.ogg,.wv,.ape,.dsf";

const TASK_STATUS_LABELS: Record<CuttingTask["status"], string> = {
  loading: "还缺分割表",
  ready: "可以切了",
  cutting: "正在切",
  completed: "切好了",
  error: "有几首没切成",
};
const TRACK_STATUS_LABELS: Record<CutTrack["status"], string> = {
  pending: "等着切",
  cutting: "正在切",
  completed: "切好了",
  error: "没切成",
};
const FORMATS = [
  ["mp3", "MP3"],
  ["wav", "WAV"],
  ["flac", "FLAC"],
  ["aac", "AAC (.m4a)"],
] as const;
const BITRATES = [128, 192, 256, 320].map((rate) => [rate, `${rate} kbps`] as const);
const NAMINGS = [
  ["number_title", "01 - 歌曲名"],
  ["number", "01"],
  ["title", "歌曲名"],
] as const;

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
        setFeedback(`这份分割表用不了：${validation.error ?? "读不懂里面的内容"}`);
        return;
      }

      if (currentTaskId) {
        setParsedCUE(currentTaskId, parsed);
        setActiveTab("tracks");
      } else {
        pendingCueRef.current = parsed;
        setFeedback("分割表读好了，再选整轨音频");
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
      setFeedback("至少选一首");
      return;
    }
    if (!file) {
      setFeedback("找不到整轨音频，重新选一次文件");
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
      if (failed > 0) setFeedback(`${failed} 首没切成，原因写在下面`);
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

      saveBlob(
        track.outputBlob,
        buildCutFileName(track, settings.outputNaming, getCutExtension(track.outputBlob))
      );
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

  const tabs = [
    ["upload", "选文件"],
    ["tracks", currentTask?.tracks.length ? `歌曲 ${currentTask.tracks.length}` : "歌曲"],
    ["settings", "存成什么"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="整轨切割" width={640}>
      <p className={sheetStyles.sub}>
        把一整张专辑的长音频，按 CUE 分割表切成一首一首。原文件不会改动。
      </p>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="整轨切割" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {feedback && (
        <p role="alert" className={`${sheetStyles.notice} mb-3 break-words`}>
          {feedback}
        </p>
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
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <div className={sheetStyles.row}>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.name}>整轨音频</b>
              <span className={sheetStyles.note}>FLAC、WAV、MP3、M4A、OGG、DSF 都可以</span>
            </div>
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={isCutting}
              onClick={() => fileInputRef.current?.click()}
            >
              选音频
            </button>
          </div>
          <div className={sheetStyles.row}>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.name}>CUE 分割表</b>
              <span className={sheetStyles.note}>写着每首歌从哪里开始，一般和音频放在一起</span>
            </div>
            <Word disabled={isCutting} onClick={() => cueInputRef.current?.click()}>
              选分割表
            </Word>
          </div>
          {tasks.length > 0 && (
            <>
              <h3 className={sheetStyles.group}>最近选过的</h3>
              {tasks.slice(-3).map((task) => (
                <div key={task.id} className={sheetStyles.row}>
                  <div className={sheetStyles.text}>
                    <b className={sheetStyles.name} title={task.sourceFileName}>
                      {task.sourceFileName}
                    </b>
                    <span className={sheetStyles.note}>
                      {task.tracks.length} 首，{TASK_STATUS_LABELS[task.status]}
                    </span>
                  </div>
                  <Word
                    disabled={isCutting && task.id !== currentTaskId}
                    onClick={() => {
                      setCurrentLocalTaskId(task.id);
                      setActiveTab("tracks");
                    }}
                  >
                    打开
                  </Word>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {activeTab === "tracks" && !currentTask && (
        <p className="py-4 text-soft">先选好整轨音频和分割表。</p>
      )}

      {activeTab === "tracks" && currentTask && (
        <>
          <div className={`${sheetStyles.sub} mb-3`}>
            <span className="min-w-0 break-words">
              {currentTask.sourceFileName}，选了 {selectedTrackCount} / {currentTask.tracks.length}{" "}
              首{totalCut + totalFailed > 0 && `。切好 ${totalCut} 首，${totalFailed} 首没切成`}
            </span>
            <div className={sheetStyles.acts}>
              <Word
                onClick={() => selectAllTracks(currentTask.id)}
                disabled={isCutting || currentTask.tracks.length === 0}
              >
                全选
              </Word>
              <Word
                onClick={() => deselectAllTracks(currentTask.id)}
                disabled={isCutting || selectedTrackCount === 0}
              >
                不选了
              </Word>
              <Word onClick={removeCurrentTask} disabled={isCutting}>
                移除这张
              </Word>
            </div>
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar`}>
            {currentTask.tracks.length === 0 && (
              <div className={sheetStyles.row}>
                <p className={sheetStyles.text}>还缺分割表，选了才知道在哪里切。</p>
                <button
                  type="button"
                  className={sheetStyles.solid}
                  onClick={() => cueInputRef.current?.click()}
                >
                  选分割表
                </button>
              </div>
            )}
            {currentTask.tracks.map((track) => {
              const note = `${track.performer || "未知歌手"}，从 ${secondsToTime(track.startTime)} 开始，${
                track.duration > 0 ? `长 ${secondsToTime(track.duration)}` : "到结尾"
              }`;
              const title = `${track.trackNumber.toString().padStart(2, "0")} ${track.title}`;
              const toggle = () => toggleTrackSelection(currentTask.id, track.trackNumber);
              return track.status === "pending" ? (
                <PickRow
                  key={track.trackNumber}
                  title={title}
                  note={note}
                  picked={track.selected}
                  disabled={isCutting}
                  onClick={toggle}
                />
              ) : (
                <TaskRow
                  key={track.trackNumber}
                  title={title}
                  note={note}
                  status={TRACK_STATUS_LABELS[track.status]}
                  percent={track.status === "cutting" ? track.progress || 0 : undefined}
                  error={track.status === "error" ? track.error : undefined}
                  onDownload={
                    track.status === "completed" && track.outputBlob
                      ? () => downloadTrack(track)
                      : undefined
                  }
                  picked={track.selected}
                  onPick={isCutting ? undefined : toggle}
                />
              );
            })}
          </div>
          {currentTask.tracks.length > 0 && (
            <div className={sheetStyles.foot}>
              {finishedTracks.length > 0 && !isCutting ? (
                <Word onClick={downloadAll}>全部下载 {finishedTracks.length} 首</Word>
              ) : (
                <span className="text-soft">
                  {selectedTrackCount === 0
                    ? "至少选一首"
                    : `存成 ${settings.outputFormat.toUpperCase()}`}
                </span>
              )}
              {isCutting ? (
                <button type="button" className={sheetStyles.solid} onClick={cancelCutting}>
                  停下
                </button>
              ) : (
                <button
                  type="button"
                  className={sheetStyles.solid}
                  disabled={selectedTrackCount === 0}
                  onClick={startCutting}
                >
                  {finishedTracks.length > 0 ? "再切一次" : "开始切"}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {activeTab === "settings" && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <SelectRow
            label="格式"
            value={settings.outputFormat}
            options={FORMATS}
            onChange={(outputFormat) => setSettings({ outputFormat })}
          />
          <SelectRow
            label="比特率"
            note="只对 MP3 和 AAC 有用"
            value={settings.bitrate}
            options={BITRATES}
            disabled={settings.outputFormat === "wav" || settings.outputFormat === "flac"}
            onChange={(bitrate) => setSettings({ bitrate })}
          />
          <SelectRow
            label="文件名"
            value={settings.outputNaming}
            options={NAMINGS}
            onChange={(outputNaming) => setSettings({ outputNaming })}
          />
          <SwitchRow
            label="写入歌曲信息"
            note="歌名、歌手、专辑和曲号"
            checked={settings.preserveMetadata}
            onChange={(preserveMetadata) => setSettings({ preserveMetadata })}
          />
          <p className="py-4 text-soft">
            全部下载时，浏览器可能会问要不要允许下载多个文件，选允许。
          </p>
        </div>
      )}
    </SideSheet>
  );
};

export default TrackCutter;
