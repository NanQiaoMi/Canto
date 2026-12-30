"use client";

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import { renderCrossfadePreview } from "@/lib/audio/crossfadeRenderer";
import { canRenderCrossfadePreview, detect } from "@/lib/audio/processingCapabilities";
import { isDetectedBPM, isLowConfidenceBPM, type BPMInfo } from "@/lib/audio/bpmInfo";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { useWantedTab } from "@/hooks/useWantedTab";
import {
  BarSlider,
  ProgressLine,
  SideSheet,
  SwitchRow,
  Word,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import { usePreviewPlayer } from "@/hooks/usePreviewPlayer";
import type { Song } from "@/types/song";
import { SelectRow, TaskRow, saveBlob } from "./AudioTool";
import { CrossfadeStage, MAX_OVERLAP } from "./CrossfadeStage";
import { SongPicker } from "./SongPicker";

interface CrossfadeMixerProps {
  isOpen: boolean;
  onClose: () => void;
}

const STATUS = {
  pending: { text: "等着做", state: "waiting" },
  processing: { text: "正在做", state: "running" },
  completed: { text: "做好了", state: "done" },
  error: { text: "没做成", state: "failed" },
  "preview-only": { text: "做不了", state: "failed" },
} as const;
const CURVES = [
  ["linear", "匀速"],
  ["exponential", "先慢后快"],
  ["s-curve", "两头慢、中间快"],
] as const;

const describeBPM = (info?: BPMInfo) =>
  info && info.bpm > 0
    ? `${info.bpm.toFixed(1)} 拍${isLowConfidenceBPM(info) ? "，可能不准" : ""}`
    : "没测过";

const CrossfadeMixer: React.FC<CrossfadeMixerProps> = ({ isOpen, onClose }) => {
  const settings = useCrossfadeStore((state) => state.settings);
  const bpmDatabase = useCrossfadeStore((state) => state.bpmDatabase);
  const queue = useCrossfadeStore((state) => state.queue);
  const totalProcessed = useCrossfadeStore((state) => state.totalProcessed);
  const presets = useCrossfadeStore((state) => state.presets);
  const setSettings = useCrossfadeStore((state) => state.setSettings);
  const getBPMInfo = useCrossfadeStore((state) => state.getBPMInfo);
  const analyzeSongBPM = useCrossfadeStore((state) => state.analyzeSongBPM);
  const addToQueue = useCrossfadeStore((state) => state.addToQueue);
  const updateQueueItemStatus = useCrossfadeStore((state) => state.updateQueueItemStatus);
  const incrementProcessed = useCrossfadeStore((state) => state.incrementProcessed);
  const removeFromQueue = useCrossfadeStore((state) => state.removeFromQueue);
  const clearQueue = useCrossfadeStore((state) => state.clearQueue);
  const applyPreset = useCrossfadeStore((state) => state.applyPreset);
  const findCompatiblePairs = useCrossfadeStore((state) => state.findCompatiblePairs);

  const songs = usePlaylistStore(selectSongs);
  const [activeTab, setActiveTab] = useState<"analyze" | "queue" | "settings">("analyze");
  useWantedTab<"analyze" | "queue" | "settings">("crossfadeMixer", setActiveTab);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const selectedSongs = useMemo(() => [...picked], [picked]);
  const [pair, setPair] = useState<{ from: string; to: string } | null>(null);
  const [isMixing, setIsMixing] = useState(false);
  const preview = usePreviewPlayer(isOpen);
  const songById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);
  const [previewBPM, setPreviewBPM] = useState<Record<string, BPMInfo>>({});
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  usePanelBusy(isAnalyzing || isMixing);
  const [analyzeProgress, setAnalyzeProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [analyzeFeedback, setAnalyzeFeedback] = useState<{
    kind: "info" | "error";
    message: string;
  } | null>(null);
  const mountedRef = useRef(true);
  const capabilities = detect();
  const crossfadePreviewAvailable = canRenderCrossfadePreview(capabilities);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const bpmMap: Record<string, BPMInfo> = {};
    songs.forEach((song) => {
      const info = getBPMInfo(song.id);
      if (isDetectedBPM(info)) {
        bpmMap[song.id] = info;
      }
    });
    queueMicrotask(() => {
      if (mountedRef.current) {
        setPreviewBPM(bpmMap);
      }
    });
  }, [songs, bpmDatabase, getBPMInfo]);

  const handleAnalyzeBPM = useCallback(async () => {
    if (isAnalyzing || selectedSongs.length === 0) return;
    if (!crossfadePreviewAvailable) {
      setAnalyzeFeedback({
        kind: "error",
        message: "这个浏览器不支持在本机处理音频，测不了节拍",
      });
      return;
    }

    const targets = selectedSongs.slice();
    setIsAnalyzing(true);
    setAnalyzeFeedback(null);
    setAnalyzeProgress({ completed: 0, total: targets.length });

    let succeeded = 0;
    let lowConfidenceCount = 0;
    let failed = 0;
    let firstError = "";

    for (let index = 0; index < targets.length; index += 1) {
      const songId = targets[index];
      const song = songs.find((item) => item.id === songId);
      if (!song) {
        failed += 1;
        if (!firstError) firstError = "曲库里找不到这首歌";
      } else {
        try {
          const source = await resolveAudioSourceBlob(song);
          const result = await analyzeSongBPM(song.id, source.blob);
          succeeded += 1;
          if (isLowConfidenceBPM(result)) {
            lowConfidenceCount += 1;
          }
        } catch (error) {
          failed += 1;
          if (!firstError) {
            firstError = error instanceof Error ? error.message : "音频解码失败";
          }
        }
      }

      if (mountedRef.current) {
        setAnalyzeProgress({ completed: index + 1, total: targets.length });
      }
    }

    if (!mountedRef.current) return;

    setIsAnalyzing(false);
    setAnalyzeProgress(null);

    if (failed === 0) {
      const suffix = lowConfidenceCount > 0 ? `，其中 ${lowConfidenceCount} 首可能不准` : "";
      setAnalyzeFeedback({
        kind: "info",
        message: `测好了 ${succeeded} 首${suffix}`,
      });
    } else if (succeeded > 0) {
      setAnalyzeFeedback({
        kind: "error",
        message: `测好了 ${succeeded} 首，${failed} 首没测成（${firstError}）`,
      });
    } else {
      setAnalyzeFeedback({
        kind: "error",
        message: `没测成（${firstError}）`,
      });
    }
  }, [isAnalyzing, selectedSongs, crossfadePreviewAvailable, songs, analyzeSongBPM]);

  const handleFindPairs = useCallback(() => {
    const songsWithBPM = songs
      .filter((song) => (previewBPM[song.id]?.bpm ?? 0) > 0)
      .map((song) => ({ id: song.id, bpm: previewBPM[song.id].bpm }));

    const pairs = findCompatiblePairs(songsWithBPM);

    setAnalyzeFeedback({
      kind: "info",
      message:
        pairs.length > 0
          ? `配好 ${pairs.length} 对，在「过渡片段」里，上面是最合拍的一对`
          : "没有节拍接近的两首，多测几首，或在设置里放宽一些",
    });

    pairs.forEach((pair) => {
      const fromBPM = previewBPM[pair.from]?.bpm || 0;
      const toBPM = previewBPM[pair.to]?.bpm || 0;
      addToQueue(pair.from, pair.to, fromBPM, toBPM);
    });
    if (pairs.length > 0) setPair({ from: pairs[0].from, to: pairs[0].to });
  }, [songs, previewBPM, findCompatiblePairs, addToQueue]);

  /** 自己挑的两首，先选的在前 */
  const joinPicked = () => {
    const [from, to] = selectedSongs;
    addToQueue(from, to, previewBPM[from]?.bpm ?? 0, previewBPM[to]?.bpm ?? 0);
    setPair({ from, to });
    setPicked(new Set());
    setAnalyzeFeedback(null);
    setActiveTab("queue");
  };

  const handleStartMixing = useCallback(async () => {
    const pendingTasks = queue.filter((task) => task.status === "pending");
    setIsMixing(true);

    for (const task of pendingTasks) {
      updateQueueItemStatus(task.id, "processing", 0);

      if (!crossfadePreviewAvailable) {
        updateQueueItemStatus(
          task.id,
          "preview-only",
          0,
          undefined,
          "这个浏览器不支持在本机处理音频"
        );
        incrementProcessed();
        continue;
      }

      const fromSong = songs.find((song) => song.id === task.fromSongId);
      const toSong = songs.find((song) => song.id === task.toSongId);

      if (!fromSong || !toSong) {
        updateQueueItemStatus(task.id, "error", 0, undefined, "曲库里找不到这两首歌了");
        continue;
      }

      try {
        const [fromSource, toSource] = await Promise.all([
          resolveAudioSourceBlob(fromSong),
          resolveAudioSourceBlob(toSong),
        ]);
        const outputBlob = await renderCrossfadePreview({
          fromBlob: fromSource.blob,
          toBlob: toSource.blob,
          durationSeconds: settings.duration,
          curveType: settings.curveType,
          onProgress: (progress) => updateQueueItemStatus(task.id, "processing", progress),
        });

        updateQueueItemStatus(task.id, "completed", 100, outputBlob);
        incrementProcessed();
      } catch (error) {
        updateQueueItemStatus(
          task.id,
          "error",
          0,
          undefined,
          error instanceof Error ? error.message : "没做成"
        );
      }
    }
    if (mountedRef.current) setIsMixing(false);
  }, [
    crossfadePreviewAvailable,
    settings.curveType,
    settings.duration,
    songs,
    queue,
    updateQueueItemStatus,
    incrementProcessed,
  ]);

  const measured = Object.keys(previewBPM).length;
  const tabs = [
    ["analyze", "选歌"],
    ["queue", queue.length > 0 ? `过渡片段 ${queue.length}` : "过渡片段"],
    ["settings", "怎么过渡"],
  ] as const;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="交叉淡入" width={720}>
      <p className={sheetStyles.sub}>
        把前一首的结尾和后一首的开头叠在一起，做成一段可以下载的过渡。
      </p>
      <CrossfadeStage
        from={crossfadePreviewAvailable && pair ? songById.get(pair.from) : undefined}
        to={crossfadePreviewAvailable && pair ? songById.get(pair.to) : undefined}
        duration={settings.duration}
        curveType={settings.curveType}
        active={isOpen}
        onDuration={(duration) => setSettings({ duration })}
      />
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="交叉淡入" value={activeTab} options={tabs} onChange={setActiveTab} />
      </div>

      {!crossfadePreviewAvailable && (
        <p role="alert" className={`${sheetStyles.notice} mb-3`}>
          这个浏览器不支持在本机处理音频，换成新版的 Chrome 或 Edge 再试。
        </p>
      )}

      {activeTab === "analyze" && (
        <>
          {isAnalyzing && analyzeProgress && (
            <ProgressLine
              label={`正在测，${analyzeProgress.completed} / ${analyzeProgress.total}`}
              percent={(analyzeProgress.completed / analyzeProgress.total) * 100}
            />
          )}
          {analyzeFeedback && (
            <p
              role="status"
              className={`${sheetStyles.notice} mb-3 break-words ${
                analyzeFeedback.kind === "error" ? "text-danger" : ""
              }`}
            >
              {analyzeFeedback.message}
            </p>
          )}
          <SongPicker
            songs={songs}
            picked={picked}
            onPick={setPicked}
            summary={`测过 ${measured} 首`}
            metaOf={(song: Song) => describeBPM(previewBPM[song.id])}
          />
          <div className={sheetStyles.foot}>
            {selectedSongs.length === 2 ? (
              <Word onClick={joinPicked}>接这两首，先选的在前</Word>
            ) : (
              <Word onClick={handleFindPairs} disabled={measured < 2}>
                把节拍接近的配成对
              </Word>
            )}
            <button
              type="button"
              className={sheetStyles.solid}
              onClick={handleAnalyzeBPM}
              disabled={isAnalyzing || selectedSongs.length === 0 || !crossfadePreviewAvailable}
            >
              {isAnalyzing ? "正在测" : "测节拍"}
            </button>
          </div>
        </>
      )}

      {activeTab === "queue" && (
        <>
          <div className={`${sheetStyles.sub} mb-3`}>
            <span>
              做好 {queue.filter((q) => q.status === "completed").length} 段，共 {queue.length} 段
              {totalProcessed > 0 && `；一共做过 ${totalProcessed} 段`}
            </span>
            <Word onClick={clearQueue} disabled={queue.length === 0 || isMixing}>
              清空
            </Word>
          </div>
          <div className={`${sheetStyles.body} custom-scrollbar`}>
            {queue.length === 0 && (
              <EmptyNote
                art="record"
                title="还没有过渡片段"
                hint="到「选歌」里挑两首接起来，或者测几首的节拍，让合拍的自己配成对。"
              />
            )}
            {queue.map((item) => {
              const titleOf = (id: string) => songById.get(id)?.title ?? "已不在曲库里的歌";
              const title = `${titleOf(item.fromSongId)}，接 ${titleOf(item.toSongId)}`;
              const { text, state } = STATUS[item.status];
              const output = item.outputBlob;
              const isListening = preview.playingKey === item.id;
              const isShown = pair?.from === item.fromSongId && pair.to === item.toSongId;
              return (
                <TaskRow
                  key={item.id}
                  title={title}
                  note={
                    item.fromBPM > 0 && item.toBPM > 0
                      ? `${item.fromBPM.toFixed(1)} 拍接 ${item.toBPM.toFixed(1)} 拍，合拍程度 ${item.bpmMatchScore}%`
                      : "没测过节拍"
                  }
                  state={state}
                  status={text}
                  percent={item.progress}
                  error={state === "failed" ? item.error : undefined}
                  isListening={isListening}
                  onListen={
                    output &&
                    (() => (isListening ? preview.stop() : void preview.play(item.id, output)))
                  }
                  onDownload={output && (() => saveBlob(output, `${title}.wav`))}
                  onRemove={state === "running" ? undefined : () => removeFromQueue(item.id)}
                >
                  <Word
                    aria-label={`看波形 ${title}`}
                    aria-pressed={isShown}
                    onClick={() => setPair({ from: item.fromSongId, to: item.toSongId })}
                  >
                    看波形
                  </Word>
                  {output && !isMixing && (
                    <Word
                      aria-label={`重做 ${title}`}
                      onClick={() => updateQueueItemStatus(item.id, "pending", 0)}
                    >
                      重做
                    </Word>
                  )}
                </TaskRow>
              );
            })}
          </div>
          {queue.some((q) => q.status === "pending") && (
            <div className={sheetStyles.foot}>
              <span className="text-soft">合拍程度 70% 以上，接起来比较自然</span>
              <button
                type="button"
                className={sheetStyles.solid}
                disabled={isMixing}
                onClick={handleStartMixing}
              >
                {isMixing ? "正在做" : "开始做"}
              </button>
            </div>
          )}
        </>
      )}

      {activeTab === "settings" && (
        <div className={`${sheetStyles.body} custom-scrollbar`}>
          <BarSlider
            label="重叠多久"
            min={1}
            max={MAX_OVERLAP}
            value={settings.duration}
            display={`${settings.duration} 秒`}
            onChange={(duration) => setSettings({ duration })}
          />
          <BarSlider
            label="节拍可以差"
            max={30}
            value={settings.minBPMDiff}
            display={`${settings.minBPMDiff}%`}
            onChange={(minBPMDiff) => setSettings({ minBPMDiff })}
          />
          <SelectRow
            label="声音怎么变"
            value={settings.curveType}
            options={CURVES}
            onChange={(curveType) => setSettings({ curveType })}
          />

          <h3 className={sheetStyles.group}>配好的几种</h3>
          {presets.map((preset) => (
            <div key={preset.id} className={sheetStyles.row}>
              <div className={sheetStyles.text}>
                <b className={sheetStyles.name}>{preset.name}</b>
                <span className={sheetStyles.note}>
                  重叠 {preset.duration} 秒，
                  {CURVES.find(([id]) => id === preset.curveType)?.[1]}
                </span>
              </div>
              <Word aria-label={`用${preset.name}`} onClick={() => applyPreset(preset.id)}>
                用这个
              </Word>
            </div>
          ))}

          <h3 className={sheetStyles.group}>还没接到播放上</h3>
          <SwitchRow
            label="切歌时交叉淡入"
            note="现在只会记住开关，平时听歌还不会淡入"
            checked={settings.enabled}
            onChange={(enabled) => setSettings({ enabled })}
          />
          <SwitchRow
            label="音量补偿"
            note="现在只会记住开关，做片段时还没用上"
            checked={settings.volumeCompensation}
            onChange={(volumeCompensation) => setSettings({ volumeCompensation })}
          />
        </div>
      )}
    </SideSheet>
  );
};

export default CrossfadeMixer;
