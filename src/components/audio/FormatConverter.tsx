"use client";

import React, { useMemo, useState } from "react";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { usePreviewPlayer } from "@/hooks/usePreviewPlayer";
import { useToolQueue } from "@/hooks/useToolQueue";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import {
  CONVERT_FORMATS,
  describeBytes,
  describeSizeChange,
  describeTimeLeft,
  estimateConvertedBytes,
  getConvertOutput,
  getUsableSettings,
} from "@/lib/audio/formatConversion";
import { runFormatConversionWorkerTask } from "@/lib/audio/formatConversionWorker";
import { canExportConvertedAudio, detect } from "@/lib/audio/processingCapabilities";
import { useFormatConversionStore, type ConversionTask } from "@/store/formatConversionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { Song } from "@/types/song";
import { SelectRow, TaskRow, saveBlob, saveBlobs } from "./AudioTool";
import { SongPicker } from "./SongPicker";
import { ToolStage } from "./ToolStage";
import styles from "./AudioTools.module.css";

const STATUS: Record<
  ConversionTask["status"],
  { text: string; state: "waiting" | "running" | "done" | "failed" }
> = {
  pending: { text: "等着转", state: "waiting" },
  converting: { text: "正在转", state: "running" },
  completed: { text: "转好了", state: "done" },
  "preview-only": { text: "转不了", state: "failed" },
  error: { text: "没转成", state: "failed" },
};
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
const LOSSY = new Set(["mp3", "aac", "m4a", "ogg", "opus", "wma"]);

const formatName = (format: string) => format.replace(/^\./, "").toUpperCase();
const fileName = (task: ConversionTask) =>
  `${task.songTitle}.${getConvertOutput(task.targetFormat).extension}`;

/** 几首歌原来是什么格式：一样就写格式，不一样就写几首 */
function describeSource(formats: readonly string[]): string {
  const names = new Set(formats.map(formatName));
  const [only] = names;
  return names.size === 1 && only ? only : `${formats.length} 首歌`;
}

interface FormatConverterProps {
  isOpen: boolean;
  onClose: () => void;
}

const FormatConverter: React.FC<FormatConverterProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const tasks = useFormatConversionStore((state) => state.tasks);
  const settings = useFormatConversionStore((state) => state.settings);
  const totalConverted = useFormatConversionStore((state) => state.totalConverted);
  const totalFailed = useFormatConversionStore((state) => state.totalFailed);
  const setSettings = useFormatConversionStore((state) => state.setSettings);
  const addConversionTasks = useFormatConversionStore((state) => state.addConversionTasks);
  const updateTaskProgress = useFormatConversionStore((state) => state.updateTaskProgress);
  const updateTaskStatus = useFormatConversionStore((state) => state.updateTaskStatus);
  const removeTask = useFormatConversionStore((state) => state.removeTask);
  const clearCompletedTasks = useFormatConversionStore((state) => state.clearCompletedTasks);
  const incrementConverted = useFormatConversionStore((state) => state.incrementConverted);
  const incrementFailed = useFormatConversionStore((state) => state.incrementFailed);

  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"select" | "queue" | "settings">("select");
  const preview = usePreviewPlayer(isOpen);
  const songById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);
  const exportAvailable = canExportConvertedAudio(detect());

  const { isRunning, secondsLeft, start, stop, stopAll } = useToolQueue<ConversionTask>({
    tasks,
    convert: async (task, pool, onProgress) => {
      const song = songById.get(task.songId);
      const source = await resolveAudioSourceBlob({
        id: task.songId,
        title: task.songTitle,
        audioUrl: task.sourcePath || song?.audioUrl,
        format: task.sourceFormat || song?.format,
      });
      return runFormatConversionWorkerTask({
        ...settings,
        pool,
        fileBuffer: await source.blob.arrayBuffer(),
        sourceFormat: source.inferredFormat,
        targetFormat: task.targetFormat,
        onProgress,
        onCoreSource: (source) => console.info("[format-conversion] ffmpeg core:", source),
      });
    },
    onStart: (task) => updateTaskStatus(task.id, "converting"),
    onProgress: (task, percent) => updateTaskProgress(task.id, percent),
    onDone: (task, output) => {
      updateTaskStatus(task.id, "completed", undefined, output);
      incrementConverted();
    },
    onFail: (task, reason) => {
      updateTaskStatus(task.id, "error", reason);
      incrementFailed();
    },
    onStop: (task) => {
      updateTaskStatus(task.id, "pending");
      updateTaskProgress(task.id, 0);
    },
  });
  usePanelBusy(isRunning);

  const target = getConvertOutput(settings.targetFormat);
  const usable = getUsableSettings(settings);
  const chosen = useMemo(() => songs.filter((song) => picked.has(song.id)), [songs, picked]);
  const waiting = tasks.filter((task) => task.status !== "completed");
  const finished = tasks.filter((task) => task.status === "completed" && task.outputBlob);
  const running = tasks.find((task) => task.status === "converting");

  const addToQueue = () => {
    addConversionTasks(
      chosen.map((song) => ({
        id: song.id,
        title: song.title,
        artist: song.artist,
        path: song.audioUrl || "",
        // 未知就留空，交给 resolveAudioSourceBlob 按文件名/MIME 判断；填 mp3 会误导转换。
        format: song.format || "",
      })),
      settings.targetFormat
    );
    setPicked(new Set());
    setActiveTab("queue");
  };

  const queued = tasks.flatMap((task) => songById.get(task.songId) ?? []);
  const shown = activeTab === "queue" ? queued : chosen;

  const stage = () => {
    if (activeTab === "queue" && running) {
      return {
        headline: running.songTitle,
        line: `正在转成 ${getConvertOutput(running.targetFormat).label}${
          secondsLeft === null ? "" : `，${describeTimeLeft(secondsLeft)}`
        }`,
        covers: [songById.get(running.songId)?.cover],
      };
    }
    if (activeTab === "queue" && tasks.length > 0) {
      const outputs = new Set(tasks.map((task) => getConvertOutput(task.targetFormat).label));
      return {
        headline: `${describeSource(tasks.map((task) => task.sourceFormat))} 变 ${[...outputs].join("、")}`,
        line:
          waiting.length > 0
            ? `还有 ${waiting.length} 首没转`
            : `转好 ${finished.length} 首，记得下载`,
        covers: queued.map((song) => song.cover),
      };
    }
    return {
      headline:
        chosen.length > 0
          ? `${describeSource(chosen.map((song) => song.format ?? ""))} 变 ${target.label}`
          : `变成 ${target.label}`,
      line: chosen.length > 0 ? describeChosen(chosen) : "在下面选几首歌",
      covers: chosen.map((song) => song.cover),
    };
  };

  /** 大小和时长都知道的歌才算得出变化，算不出就只说转完多大 */
  const describeChosen = (list: readonly Song[]) => {
    const to = list.reduce((sum, song) => sum + estimateConvertedBytes(settings, song.duration), 0);
    const from = list.reduce((sum, song) => sum + (song.fileSize ?? 0), 0);
    if (list.some((song) => !song.duration)) return `选了 ${list.length} 首`;
    if (list.some((song) => !song.fileSize)) return `转完约 ${describeBytes(to)}`;
    return `${describeSizeChange(from, to)}，${describeBytes(from)} 变约 ${describeBytes(to)}`;
  };

  const { headline, line, covers } = stage();
  const isPointless =
    activeTab !== "queue" &&
    target.lossless &&
    shown.some((song) => LOSSY.has((song.format ?? "").toLowerCase()));
  const tabs = [
    ["select", "选歌"],
    ["queue", waiting.length > 0 ? `转换列表 ${waiting.length}` : "转换列表"],
    ["settings", "音质"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="格式转换" width={720}>
      <p className={sheetStyles.sub}>在这台电脑上转换，不会上传。转好的是新文件，原来的歌不变。</p>

      <ToolStage
        covers={covers}
        headline={headline}
        line={line}
        percent={
          running && activeTab === "queue"
            ? running.progress
            : activeTab === "queue" && tasks.length > 0
              ? (finished.length / tasks.length) * 100
              : 0
        }
      >
        {activeTab !== "queue" && (
          <div role="group" aria-label="转成什么格式" className={styles.formats}>
            <span>转成</span>
            {CONVERT_FORMATS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.targetFormat === id}
                onClick={() => setSettings({ targetFormat: id })}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </ToolStage>

      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="格式转换" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {!exportAvailable && (
        <p role="alert" className={`${sheetStyles.notice} mb-3`}>
          这个浏览器不支持在本机转换，换成新版的 Chrome 或 Edge 再试。
        </p>
      )}
      {isPointless && (
        <p className={`${sheetStyles.notice} mb-3`}>
          里面有原来就压缩过的歌，转成 {target.label} 只会变大，声音不会更好。
        </p>
      )}

      {activeTab === "select" && (
        <>
          <SongPicker songs={songs} picked={picked} onPick={setPicked} />
          <div className={sheetStyles.foot}>
            <span className={`${styles.withKeys} text-soft`}>
              {songs.length > 0 && "按住 Shift 点另一首，中间的一起选"}
            </span>
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={chosen.length === 0 || !exportAvailable}
              onClick={addToQueue}
            >
              加入转换列表
            </button>
          </div>
        </>
      )}

      {activeTab === "queue" && (
        <>
          <div className={`${sheetStyles.sub} !mt-0 mb-2`}>
            <span>
              一共转好过 {totalConverted} 首{totalFailed > 0 && `，${totalFailed} 首没转成`}
            </span>
            <Word onClick={clearCompletedTasks} disabled={finished.length === 0}>
              清掉转好的
            </Word>
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar`}>
            {tasks.length === 0 && (
              <EmptyNote
                art="record"
                title="还没有要转的歌"
                hint="到「选歌」里挑几首，加进来就能开始。"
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
                  note={`${formatName(task.sourceFormat) || "格式未知"} 变 ${
                    getConvertOutput(task.targetFormat).label
                  }${output ? ` ${describeBytes(output.size)}` : ""}`}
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
                  onRemove={state === "running" ? undefined : () => removeTask(task.id)}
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
                  全部下载 {finished.length} 首
                </Word>
              ) : (
                <span className="text-soft">
                  {isRunning ? "转的时候可以继续听歌" : "转好的关掉网页就没了，记得下载"}
                </span>
              )}
              {isRunning ? (
                <button type="button" className={sheetStyles.solid} onClick={stopAll}>
                  全部停下
                </button>
              ) : (
                tasks.some((task) => task.status === "pending") && (
                  <button
                    type="button"
                    className={sheetStyles.solid}
                    disabled={!exportAvailable}
                    onClick={start}
                  >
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
            label="比特率"
            note={target.lossless ? `${target.label} 不压缩声音，用不上` : "越高音质越好，文件越大"}
            value={usable.bitrate}
            options={BITRATES.filter(
              ([rate]) => settings.channels === 2 || rate <= (target.maxMonoBitrate ?? Infinity)
            )}
            disabled={target.lossless}
            onChange={(bitrate) => setSettings({ bitrate })}
          />
          <SelectRow
            label="采样率"
            note={target.maxSampleRate ? `${target.label} 最高只能存 48,000 Hz` : undefined}
            value={usable.sampleRate}
            options={SAMPLE_RATES.filter(([rate]) => rate <= (target.maxSampleRate ?? Infinity))}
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
            note={
              target.cover
                ? "歌名、歌手、专辑和封面一起带过去"
                : `歌名、歌手和专辑一起带过去，${target.label} 存不了封面`
            }
            checked={settings.preserveMetadata}
            onChange={(preserveMetadata) => setSettings({ preserveMetadata })}
          />
        </div>
      )}
    </SideSheet>
  );
};

export default FormatConverter;
