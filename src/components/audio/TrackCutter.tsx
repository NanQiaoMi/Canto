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
import { useFileSeconds } from "@/hooks/useFileSeconds";
import { usePreviewPlayer } from "@/hooks/usePreviewPlayer";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import { isWrongSheet, pieceSeconds } from "@/lib/disc/cutRings";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { Song } from "@/types/song";
import { PickRow, SelectRow, TaskRow, saveBlob, saveBlobs } from "./AudioTool";
import { CutDisc } from "./CutDisc";
import { SongPicker, describeFile } from "./SongPicker";
import styles from "./AudioTools.module.css";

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
const TRACK_STATUS: Record<
  CutTrack["status"],
  { text: string; state: "waiting" | "running" | "done" | "failed" }
> = {
  pending: { text: "等着切", state: "waiting" },
  cutting: { text: "正在切", state: "running" },
  completed: { text: "切好了", state: "done" },
  error: { text: "没切成", state: "failed" },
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

/** 浏览器放不了的格式（APE 这类）先切一小段出来听 */
const SAMPLE_SECONDS = 20;

const makePool = () =>
  createAudioWorkerPool(
    () =>
      new Worker(new URL("../../workers/conversion.worker.ts", import.meta.url), {
        type: "module",
      }),
    { maxWorkers: 1 }
  );

const extensionOf = (file: File) => file.name.split(".").pop()?.toLowerCase() ?? "";
const nameOf = (track: CutTrack) =>
  `${track.trackNumber.toString().padStart(2, "0")} ${track.title}`;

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
  const songs = usePlaylistStore(selectSongs);
  const preview = usePreviewPlayer(isOpen);
  const [isChoosing, setIsChoosing] = useState(false);
  const [pointed, setPointed] = useState<number | null>(null);
  /** 正在为试听切的那一首 */
  const [preparing, setPreparing] = useState<number | null>(null);
  const samplePoolRef = useRef<AudioWorkerPool | null>(null);

  const currentTask = tasks.find((t) => t.id === currentTaskId);
  const finishedTracks = currentTask?.tracks.filter((track) => track.outputBlob) ?? [];
  const albumFile = currentTaskId ? sourceFiles.get(currentTaskId) : undefined;
  const total = useFileSeconds(isOpen ? albumFile : undefined);
  const tracks = currentTask?.tracks ?? [];
  const isWrong = isWrongSheet(tracks, total);
  const listening = preview.playingKey === null ? null : Number(preview.playingKey);
  const selectedTrackCount = currentTask?.tracks.filter((track) => track.selected).length ?? 0;

  const cancelCutting = useCallback(() => {
    cancelledRef.current = true;
    poolRef.current?.terminateAll();
    poolRef.current = null;
  }, []);

  useEffect(() => cancelCutting, [cancelCutting]);

  const dropSample = useCallback(() => {
    samplePoolRef.current?.terminateAll();
    samplePoolRef.current = null;
    setPreparing(null);
  }, []);
  useEffect(() => {
    if (isOpen) return dropSample;
  }, [isOpen, currentTaskId, dropSample]);

  const listen = async (trackNumber: number) => {
    const track = tracks.find((item) => item.trackNumber === trackNumber);
    dropSample();
    if (!track || !albumFile || listening === trackNumber) return preview.stop();
    setFeedback(null);
    const key = String(trackNumber);
    if (await preview.play(key, albumFile, track.startTime, track.duration || undefined)) return;

    const pool = makePool();
    samplePoolRef.current = pool;
    setPreparing(trackNumber);
    const sample: { blob?: Blob; error?: string } = {};
    try {
      await runTrackCuttingWorkerTask({
        pool,
        request: {
          file: albumFile,
          sourceFormat: extensionOf(albumFile),
          tracks: [{ ...track, duration: Math.min(SAMPLE_SECONDS, track.duration || Infinity) }],
          totalTracks: 1,
          format: "wav",
          bitrate: 0,
          writeMetadata: false,
        },
        onTrackCutting: () => undefined,
        onTrackCompleted: (_trackNumber, blob) => {
          sample.blob = blob;
        },
        onTrackError: (_trackNumber, error) => {
          sample.error = error;
        },
      });
    } catch (error) {
      sample.error = error instanceof Error ? error.message : undefined;
    }
    pool.terminateAll();
    // 等的时候又点了别的，这一段就不要了
    if (samplePoolRef.current !== pool) return;
    samplePoolRef.current = null;
    setPreparing(null);
    if (sample.blob) await preview.play(key, sample.blob);
    else setFeedback(`这一段放不出来：${sample.error ?? "读不懂这个文件"}`);
  };

  const openAlbum = useCallback(
    (file: File) => {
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

  const handleAudioUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) openAlbum(file);
  };

  const chooseSong = async (song: Song) => {
    setIsChoosing(false);
    try {
      const { blob, inferredFormat } = await resolveAudioSourceBlob(song);
      openAlbum(new File([blob], `${song.title}.${inferredFormat}`, { type: blob.type }));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "读不到文件";
      setFeedback(`《${song.title}》打不开：${reason}`);
    }
  };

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

  const startCutting = async () => {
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
    preview.stop();
    dropSample();
    setIsCutting(true);
    cancelledRef.current = false;
    updateTaskStatus(taskId, "cutting");
    for (const track of selectedTracks) {
      updateTrackStatus(taskId, track.trackNumber, "pending");
      updateTrackProgress(taskId, track.trackNumber, 0);
    }

    const pool = makePool();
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
          sourceFormat: extensionOf(file),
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
  };

  const removeCurrentTask = () => {
    if (!currentTaskId) return;
    preview.stop();
    sourceFiles.delete(currentTaskId);
    removeTask(currentTaskId);
    setCurrentLocalTaskId(null);
    setFeedback(null);
    setActiveTab("upload");
  };

  const cutName = (track: CutTrack) =>
    buildCutFileName(track, settings.outputNaming, getCutExtension(track.outputBlob!));

  const shownTrack = tracks.find(({ trackNumber }) => trackNumber === (pointed ?? listening));
  const describePiece = (track: CutTrack) => {
    const seconds = pieceSeconds(track, total);
    return `${secondsToTime(track.startTime)} 开始，${
      seconds === null ? "到结尾" : `长 ${secondsToTime(seconds)}`
    }`;
  };

  const stage = () => {
    if (shownTrack) {
      return {
        headline: nameOf(shownTrack),
        line: `${describePiece(shownTrack)}${
          preparing === shownTrack.trackNumber
            ? "。正在取这一段"
            : listening === shownTrack.trackNumber
              ? "。正在放"
              : ""
        }`,
      };
    }
    if (tracks.length > 0) {
      return {
        headline: currentTask?.parsedCUE?.title || `${tracks.length} 首歌`,
        line: `一圈是一首，从外往里${
          total === null ? "" : `，一共 ${secondsToTime(total)}`
        }。点一圈就能听，看看分得对不对。`,
      };
    }
    if (currentTask) return { headline: "还不知道在哪里切", line: "再选一份分割表。" };
    return { headline: "一整轨，切成一首一首", line: "先选整轨音频，再选写着时间的分割表。" };
  };
  const { headline, line } = stage();

  const tabs = [
    ["upload", "选文件"],
    ["tracks", currentTask?.tracks.length ? `歌曲 ${currentTask.tracks.length}` : "歌曲"],
    ["settings", "存成什么"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="整轨切割" width={720}>
      <p className={sheetStyles.sub}>
        把一整张专辑的长音频，按 CUE 分割表切成一首一首。原文件不会改动。
      </p>
      <div className={`${styles.stage} ${styles.album}`} data-tool-stage>
        <CutDisc
          tracks={tracks}
          total={total}
          pointed={pointed ?? listening ?? preparing}
          onPoint={setPointed}
          onListen={(trackNumber) => !isCutting && void listen(trackNumber)}
        />
        <div className={styles.words}>
          <p className={styles.headline}>{headline}</p>
          <p className={styles.line}>{line}</p>
          {(listening !== null || preparing !== null) && (
            <div className={styles.act}>
              <Word
                onClick={() => {
                  dropSample();
                  preview.stop();
                }}
              >
                别放了
              </Word>
            </div>
          )}
        </div>
      </div>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="整轨切割" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {feedback && (
        <p role="alert" className={`${sheetStyles.notice} mb-3 break-words`}>
          {feedback}
        </p>
      )}

      {isWrong && total !== null && (
        <p role="alert" className={`${sheetStyles.notice} mb-3`}>
          分割表写到了 {secondsToTime(Math.max(...tracks.map((track) => track.startTime)))}
          ，音频只有 {secondsToTime(total)}，多半不是同一张。换一份分割表再切。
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

      {activeTab === "upload" && isChoosing && (
        <>
          <div className={`${sheetStyles.sub} !mt-0 mb-2`}>
            <span>点一首当作整轨</span>
            <Word onClick={() => setIsChoosing(false)}>返回</Word>
          </div>
          <SongPicker
            songs={songs}
            onChoose={(song) => void chooseSong(song)}
            metaOf={(song) => `${secondsToTime(song.duration)}，${describeFile(song)}`}
          />
        </>
      )}

      {activeTab === "upload" && !isChoosing && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <div className={sheetStyles.row}>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.name}>整轨音频</b>
              <span className={sheetStyles.note}>
                FLAC、APE、WAV、WV、MP3、M4A、OGG、DSF 都可以
              </span>
            </div>
            <div className={`${sheetStyles.acts} items-center`}>
              {songs.length > 0 && (
                <Word disabled={isCutting} onClick={() => setIsChoosing(true)}>
                  从曲库里选
                </Word>
              )}
              <button
                type="button"
                className={sheetStyles.solid}
                disabled={isCutting}
                onClick={() => fileInputRef.current?.click()}
              >
                选音频
              </button>
            </div>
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
              首
              {totalCut + totalFailed > 0 &&
                `。一共切好过 ${totalCut} 首${totalFailed > 0 ? `，${totalFailed} 首没切成` : ""}`}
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
              const note = `${track.performer || "未知歌手"}，${describePiece(track)}`;
              const title = nameOf(track);
              const { text, state } = TRACK_STATUS[track.status];
              const output = track.outputBlob;
              const isListening = listening === track.trackNumber;
              const toggle = () => toggleTrackSelection(currentTask.id, track.trackNumber);
              return (
                <div
                  key={track.trackNumber}
                  data-pointed={(pointed ?? listening) === track.trackNumber ? "" : undefined}
                  className={state === "waiting" ? styles.pickable : undefined}
                  onPointerEnter={() => setPointed(track.trackNumber)}
                  onPointerLeave={() => setPointed(null)}
                  onFocus={() => setPointed(track.trackNumber)}
                  onBlur={() => setPointed(null)}
                >
                  {state === "waiting" ? (
                    <>
                      <PickRow
                        title={title}
                        note={note}
                        picked={track.selected}
                        disabled={isCutting}
                        onClick={toggle}
                      />
                      <Word
                        aria-label={isListening ? `停止试听 ${title}` : `试听 ${title}`}
                        aria-pressed={isListening}
                        disabled={isCutting}
                        onClick={() => void listen(track.trackNumber)}
                      >
                        {isListening ? "别放了" : "听一下"}
                      </Word>
                    </>
                  ) : (
                    <TaskRow
                      title={title}
                      note={note}
                      state={state}
                      status={text}
                      percent={track.progress || 0}
                      error={state === "failed" ? track.error : undefined}
                      isListening={isListening}
                      onListen={
                        output && !isCutting
                          ? () =>
                              isListening
                                ? preview.stop()
                                : void preview.play(String(track.trackNumber), output)
                          : undefined
                      }
                      onDownload={output && (() => saveBlob(output, cutName(track)))}
                      picked={track.selected}
                      onPick={isCutting ? undefined : toggle}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {currentTask.tracks.length > 0 && (
            <div className={sheetStyles.foot}>
              {finishedTracks.length > 0 && !isCutting ? (
                <Word
                  onClick={() =>
                    void saveBlobs(
                      finishedTracks.map((track) => ({
                        blob: track.outputBlob!,
                        name: cutName(track),
                      }))
                    )
                  }
                >
                  全部下载 {finishedTracks.length} 首
                </Word>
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
