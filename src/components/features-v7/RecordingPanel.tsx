"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AskFirst } from "@/components/paper/AskFirst";
import { SideSheet, sheetStyles } from "@/components/paper/SideSheet";
import {
  RECORD_FPS,
  RECORD_MB_PER_MINUTE,
  canRecord,
  recordStage,
  type StageRecording,
} from "@/lib/visualization/stageRecorder";
import { usePlayerStore } from "@/store/playerStore";
import { useRecordingStore } from "@/store/recordingStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useToastStore } from "@/store/toastStore";
import { formatTime } from "@/utils/formatTime";

interface RecordingPanelProps {
  isOpen: boolean;
  /** 可视化页是不是露着；离开后画面不再画，录像就停在那里 */
  isShown: boolean;
  /** 这种画面另有柔光或封面，不在画布上，录不进去 */
  hasExtras: boolean;
  /** 画布现在多大，写给人看 */
  frameSize: string;
  onClose: () => void;
  onOpen: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export function RecordingPanel({
  isOpen,
  isShown,
  hasExtras,
  frameSize,
  onClose,
  onOpen,
  canvasRef,
}: RecordingPanelProps) {
  const status = useRecordingStore((state) => state.status);
  const recordingTime = useRecordingStore((state) => state.recordingTime);
  const videoUrl = useRecordingStore((state) => state.videoUrl);
  const videoBlob = useRecordingStore((state) => state.videoBlob);
  const startRecording = useRecordingStore((state) => state.startRecording);
  const stopRecording = useRecordingStore((state) => state.stopRecording);
  const setRecordingTime = useRecordingStore((state) => state.setRecordingTime);
  const setVideoBlob = useRecordingStore((state) => state.setVideoBlob);
  const clearRecording = useRecordingStore((state) => state.clearRecording);
  const downloadRecording = useRecordingStore((state) => state.downloadRecording);
  const title = usePlayerStore((state) => state.currentSong?.title);
  const isSilent = usePlayerStore((state) => state.isMuted || state.volume === 0);
  const reportProToolsUsage = useStatsAchievementsStore((state) => state.reportProToolsUsage);
  const showToast = useToastStore((state) => state.showToast);

  const recording = useRef<StageRecording | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 录的是哪首歌，存文件时用 */
  const [name, setName] = useState("");
  const [isSaved, setSaved] = useState(false);

  useEffect(() => {
    if (status !== "recording") return;
    const startedAt = Date.now();
    const timer = setInterval(
      () => setRecordingTime(Math.floor((Date.now() - startedAt) / 1000)),
      500
    );
    return () => clearInterval(timer);
  }, [status, setRecordingTime]);

  const start = () => {
    if (!canvasRef.current) return;
    try {
      recording.current = recordStage(canvasRef.current, setVideoBlob);
      setError(null);
      setSaved(false);
      setName(`${title ?? "可视化"} ${new Date().toLocaleDateString("sv-SE")}`);
      startRecording();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没能开始录，再试一次");
    }
  };

  const stop = useCallback(() => {
    stopRecording();
    recording.current?.stop();
    recording.current = null;
    reportProToolsUsage("recording");
  }, [reportProToolsUsage, stopRecording]);

  useEffect(() => {
    if (isShown || !recording.current) return;
    stop();
    showToast("录像停在这里了，回到可视化页能存下来", "info");
  }, [isShown, showToast, stop]);

  // 整页关掉时别让录像器和接出去的声音留着
  useEffect(() => () => recording.current?.stop(), []);

  const sound = !title
    ? "还没放歌，录出来没有声音。"
    : isSilent
      ? "现在是静音，录出来没有声音。"
      : "声音就是你现在听到的，音量和音效都算在内。";

  return (
    <SideSheet
      isOpen={isOpen && isShown}
      onClose={onClose}
      title={status === "ready" ? "看录像" : "录下来"}
      width={500}
    >
      <div className={`${sheetStyles.body} mt-4 pb-6`}>
        {error && (
          <p role="alert" className={`${sheetStyles.notice} mb-4`}>
            {error}
          </p>
        )}

        {status === "idle" && (
          <>
            <p>
              录画面和正在放的歌，歌名和按钮不会录进去。{sound}
              {hasExtras && "这种画面中间的封面和外面的柔光也录不进去，会比看到的清楚一些。"}
            </p>
            <p className="mt-3 text-soft">
              {frameSize}，每秒 {RECORD_FPS} 张，一分钟最多约 {RECORD_MB_PER_MINUTE} MB。
            </p>
            <div className="mt-7">
              <button
                type="button"
                disabled={!canRecord()}
                onClick={start}
                className={sheetStyles.solid}
              >
                开始录
              </button>
            </div>
            {!canRecord() && (
              <p className="mt-3 text-soft">这个浏览器录不了视频，换 Chrome 或 Edge 再试。</p>
            )}
          </>
        )}

        {status === "recording" && (
          <>
            <p className="text-[92px] font-black leading-none tabular-nums tracking-tight">
              {formatTime(recordingTime)}
            </p>
            <p className="mt-3 text-soft">关掉这张纸也会接着录，离开可视化页就停。</p>
            <div className="mt-7">
              <button
                type="button"
                onClick={() => {
                  stop();
                  onOpen();
                }}
                className={sheetStyles.solid}
              >
                停下来
              </button>
            </div>
          </>
        )}

        {status === "processing" && <p role="status">正在整理录像</p>}

        {status === "ready" && videoUrl && (
          <>
            <video src={videoUrl} controls aria-label="刚录的视频" className="w-full bg-paper" />
            <p className="mt-3 text-soft">
              {name}，{formatTime(recordingTime)}
              {videoBlob && `，${(videoBlob.size / 1_000_000).toFixed(1)} MB`}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => {
                  downloadRecording(name);
                  setSaved(true);
                }}
                className={sheetStyles.solid}
              >
                {isSaved ? "再存一份" : "存成视频"}
              </button>
              {isSaved ? (
                <button type="button" onClick={clearRecording} className={sheetStyles.word}>
                  再录一段
                </button>
              ) : (
                <AskFirst
                  label="不要了"
                  question="这段录像还没存，丢掉就找不回来了。"
                  yes="丢掉"
                  onYes={clearRecording}
                />
              )}
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
}
